import { isDeskActionToken, planFromSlug } from "@chatbot/domain";
import type { Env } from "../../types";
import {
  closeExpiredVisitorConversations,
  ensurePublicConversationDo,
  findResumableConversation,
  touchConversationActivity,
} from "../public-conversation";
import type { BotPublicConfig } from "../tenant-cache";
import { assertWithinUsage, recordUsage } from "../usage";
import { randomId } from "../http";
import {
  logWhatsAppDelivery,
  type OrgWhatsAppAccountRow,
} from "./org-whatsapp-store";
import { metaSendWhatsAppImage, metaSendWhatsAppText } from "./send-message";
import { metaSendWhatsAppInteractive } from "./send-interactive";
import {
  extractChoiceMessagesForWa,
  planWhatsAppOutbound,
} from "./wa-outbound-mapper";
import { storeWaChoiceMessages } from "./wa-choice-reply-cache";
import { assertWhatsAppOutboundAllowed } from "./whatsapp-limits";
import { orgServiceActive } from "@chatbot/domain";
import { notifyOperatorsWhatsAppHandoff } from "./wa-handoff-notify";
import { recordOpsSignal } from "@chatbot/runtime/ops-telemetry";
import { parseAssistantUi } from "@chatbot/chat-ui/parse";

export async function processVisitorWhatsAppMessage(args: {
  env: Env;
  account: OrgWhatsAppAccountRow;
  bot: BotPublicConfig;
  phoneNumberId: string;
  from: string;
  messageId?: string;
  text: string;
}): Promise<"processed" | "skipped"> {
  const { env, account, bot, phoneNumberId, from, messageId, text } = args;

  const visitorId = `wa:${from}`;
  await closeExpiredVisitorConversations(env, bot.orgId, bot.botId, visitorId);
  let conversation =
    (await findResumableConversation(env.DB, bot.orgId, bot.botId, visitorId)) ??
    null;
  const phaseBefore = conversation?.phase ?? "automated";

  if (!conversation) {
    const conversationId = randomId();
    await env.DB.prepare(
      `INSERT OR IGNORE INTO conversations (id, org_id, bot_id, visitor_id, phase)
       VALUES (?, ?, ?, ?, 'automated')`,
    )
      .bind(conversationId, bot.orgId, bot.botId, visitorId)
      .run();
    conversation =
      (await findResumableConversation(env.DB, bot.orgId, bot.botId, visitorId)) ??
      null;
    if (!conversation) throw new Error("visitor_conversation_create_failed");
  }

  await ensurePublicConversationDo(env, bot, conversation.id, "whatsapp");

  const usageGate = await assertWithinUsage(env, bot.orgId, planFromSlug(bot.planSlug), {
    messages: 0,
  });
  if (!usageGate.ok) {
    await logWhatsAppDelivery(env, {
      orgId: bot.orgId,
      direction: "inbound",
      phoneNumberId,
      waMessageId: messageId,
      severity: "warning",
      code: usageGate.code,
      summary: `Mensaje no atendido: ${usageGate.code}`,
    });
    return "skipped";
  }

  const stub = env.CONVERSATION.getByName(`${bot.orgId}:${conversation.id}`);
  const deskAction = isDeskActionToken(text) ? text : undefined;
  const doRes = await stub.fetch(
    new Request("http://do/message", {
      method: "POST",
      body: JSON.stringify({
        text,
        stream: false,
        ...(deskAction ? { deskAction } : {}),
      }),
    }),
  );

  const data = (await doRes.json().catch(() => ({}))) as {
    assistantText?: string;
    text?: string;
    error?: string;
    creditsEstimate?: number;
    phase?: string;
  };

  if (!doRes.ok) {
    await logWhatsAppDelivery(env, {
      orgId: bot.orgId,
      direction: "inbound",
      phoneNumberId,
      waMessageId: messageId,
      severity: "error",
      code: "do_message_failed",
      summary: "Fallo al generar respuesta IA",
    });
    await sendVisitorFallbackReply(
      env,
      account,
      bot,
      phoneNumberId,
      from,
      "Tuve un problema al responder. Intenta de nuevo en un momento.",
    );
    return "skipped";
  }

  let assistantText = (data.assistantText ?? data.text ?? "").trim();
  if (isMediaSimilarityRequest(text)) {
    const parsed = parseAssistantUi(assistantText);
    const usableProse = parsed.prose.replace(/^\s*desk-ui\s*$/gim, "").trim();
    if (!usableProse) {
      assistantText = "Puedo ayudarte a buscar algo parecido. ¿Quieres que te muestre las opciones disponibles?";
    }
  }
  const phaseAfter = data.phase ?? phaseBefore;
  if (
    phaseAfter === "needs_human" &&
    phaseBefore !== "needs_human" &&
    phaseBefore !== "human_active"
  ) {
    void notifyOperatorsWhatsAppHandoff(env, bot.orgId, {
      visitorId,
      summary: text,
    });
  }
  await touchConversationActivity(env.DB, conversation.id, bot.orgId);

  await recordUsage(env, bot.orgId, planFromSlug(bot.planSlug), {
    messages: 0,
    credits: data.creditsEstimate ?? 0,
  });

  await logWhatsAppDelivery(env, {
    orgId: bot.orgId,
    direction: "inbound",
    phoneNumberId,
    waMessageId: messageId,
    severity: "info",
    code: "visitor_turn",
    summary: `Mensaje de ${from}`,
  });

  if (!assistantText) {
    await recordOpsSignal(env.DB, {
      severity: "error",
      category: "llm",
      code: "wa_empty_assistant_response",
      orgId: bot.orgId,
      botId: bot.botId,
      conversationId: conversation.id,
      summary: "El turno terminó sin texto para responder por WhatsApp.",
    }).catch(() => undefined);
    await sendVisitorFallbackReply(
      env,
      account,
      bot,
      phoneNumberId,
      from,
      /\[Imagen\]|imagen que no pudimos analizar/i.test(text)
        ? "No logré analizar esa imagen esta vez. ¿Puedes reenviarla o contarme qué producto quieres comparar?"
        : "No pude preparar una respuesta esta vez. Intenta de nuevo en un momento.",
    );
    return "processed";
  }

  const outboundGate = await assertWhatsAppOutboundAllowed(
    env,
    bot.orgId,
    planFromSlug(bot.planSlug),
  );
  if (!outboundGate.ok) {
    await logWhatsAppDelivery(env, {
      orgId: bot.orgId,
      direction: "outbound",
      phoneNumberId,
      severity: "warning",
      code: outboundGate.code,
      summary: "Respuesta IA sin enviar: límite saliente",
    });
    return "processed";
  }

  const choiceMessages = extractChoiceMessagesForWa(assistantText);
  if (choiceMessages.length) {
    await storeWaChoiceMessages(env, bot.orgId, from, choiceMessages);
  }

  const steps = planWhatsAppOutbound(assistantText);
  let outboundCount = 0;

  for (const step of steps) {
    let sent:
      | { ok: true; messageId?: string }
      | { ok: false; error: string };
    if (step.kind === "interactive") {
      sent = await metaSendWhatsAppInteractive(
        env,
        account,
        from,
        step.interactive,
      );
    } else if (step.kind === "image") {
      sent = await metaSendWhatsAppImage(
        env,
        account,
        from,
        step.url,
        step.caption,
      );
    } else {
      sent = await metaSendWhatsAppText(env, account, from, step.body);
    }

    if (!sent.ok && step.kind === "image" && step.caption) {
      sent = await metaSendWhatsAppText(env, account, from, step.caption);
    }

    if (!sent.ok) {
      await logWhatsAppDelivery(env, {
        orgId: bot.orgId,
        direction: "outbound",
        phoneNumberId,
        severity: "error",
        code: "graph_send_failed",
        summary: sent.error,
      });
      break;
    }
    outboundCount += 1;
    await logWhatsAppDelivery(env, {
      orgId: bot.orgId,
      direction: "outbound",
      phoneNumberId,
      waMessageId: sent.messageId,
      severity: "info",
      code:
        step.kind === "interactive"
          ? "outbound_interactive"
          : step.kind === "image"
            ? "outbound_image"
            : "outbound_text",
      summary: "Respuesta enviada por WhatsApp.",
    });
  }

  if (outboundCount > 0) {
    await recordUsage(env, bot.orgId, planFromSlug(bot.planSlug), {
      messages: Math.min(outboundCount, 3),
    });
  }

  return "processed";
}

function isMediaSimilarityRequest(text: string): boolean {
  return /\[(?:imagen|audio)\]/i.test(text) &&
    /\b(similar|parecid[oa]s?|semejantes?|como\s+(?:este|esta|esto)|igual(?:es)?\s+a)\b/i.test(text);
}

export function visitorBotActive(bot: BotPublicConfig): boolean {
  return orgServiceActive(bot.orgStatus, bot.trialEndsAt);
}

export async function sendVisitorFallbackReply(
  env: Env,
  account: OrgWhatsAppAccountRow,
  bot: BotPublicConfig,
  phoneNumberId: string,
  to: string,
  body: string,
): Promise<void> {
  const gate = await assertWhatsAppOutboundAllowed(
    env,
    bot.orgId,
    planFromSlug(bot.planSlug),
  );
  if (!gate.ok) return;
  const sent = await metaSendWhatsAppText(env, account, to, body.slice(0, 1000));
  if (sent.ok) {
    await recordUsage(env, bot.orgId, planFromSlug(bot.planSlug), { messages: 1 });
    await logWhatsAppDelivery(env, {
      orgId: bot.orgId,
      direction: "outbound",
      phoneNumberId,
      waMessageId: sent.messageId,
      severity: "info",
      code: "visitor_fallback_text",
      summary: "Aviso de recuperación enviado por WhatsApp.",
    });
  }
}
