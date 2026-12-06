import { planFromSlug } from "@chatbot/domain";
import {
  buildWaAdminAgentSystemPrompt,
  runWaAdminAgent,
} from "@chatbot/runtime/wa-admin/run-wa-admin-agent";
import type { Env } from "../../types";
import type { BotPublicConfig } from "../tenant-cache";
import { assertWithinUsage, recordUsage } from "../usage";
import { executeWaAdminMetaTool } from "../wa-admin/executor";
import type { OrgWhatsAppAccountRow } from "./org-whatsapp-store";
import { logWhatsAppDelivery } from "./org-whatsapp-store";
import { metaSendWhatsAppText } from "./send-message";
import { assertWhatsAppOutboundAllowed } from "./whatsapp-limits";
import { loadWaAdminSession, saveWaAdminSession } from "./wa-operator-store";
import { normalizeWaDigits } from "./wa-phone";

function formatHistoryBlock(
  turns: Array<{ role: "user" | "assistant"; content: string }>,
): string {
  if (!turns.length) return "";
  return turns
    .map((t) => `${t.role === "user" ? "Operador" : "Asistente"}: ${t.content}`)
    .join("\n");
}

export async function processOperatorWhatsAppMessage(args: {
  env: Env;
  account: OrgWhatsAppAccountRow;
  bot: BotPublicConfig;
  phoneNumberId: string;
  from: string;
  messageId?: string;
  text: string;
}): Promise<"processed" | "skipped"> {
  const { env, account, bot, phoneNumberId, from, messageId, text } = args;
  const operatorKey = normalizeWaDigits(from);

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
      summary: `Operador no atendido: ${usageGate.code}`,
    });
    return "skipped";
  }

  const prior = await loadWaAdminSession(env, bot.orgId, operatorKey);
  const historyBlock = formatHistoryBlock(prior.slice(-8));
  const userPrompt = [
    historyBlock ? `Historial reciente:\n${historyBlock}\n` : "",
    `Mensaje actual:\n${text}`,
  ]
    .filter(Boolean)
    .join("\n");

  const system = buildWaAdminAgentSystemPrompt({ botName: bot.name });
  const agent = await runWaAdminAgent(env, {
    system,
    user: userPrompt,
    executeMetaTool: (name, toolArgs) =>
      executeWaAdminMetaTool(
        {
          env,
          orgId: bot.orgId,
          botId: bot.botId,
          account,
          operatorWaId: from,
        },
        name,
        toolArgs,
      ),
  });

  const assistantText = agent.text.trim() || "Listo. ¿Qué necesitas del panel o del chat?";

  await saveWaAdminSession(env, bot.orgId, operatorKey, [
    ...prior,
    { role: "user", content: text },
    { role: "assistant", content: assistantText },
  ]);

  await recordUsage(env, bot.orgId, planFromSlug(bot.planSlug), {
    messages: 0,
    credits: agent.creditsEstimate,
  });

  await logWhatsAppDelivery(env, {
    orgId: bot.orgId,
    direction: "inbound",
    phoneNumberId,
    waMessageId: messageId,
    severity: "info",
    code: "operator_turn",
    summary: `Operador ${from}`,
    payload: { toolCalls: agent.toolCallsUsed },
  });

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
      summary: "Respuesta operador sin enviar: límite saliente",
    });
    return "processed";
  }

  const sent = await metaSendWhatsAppText(env, account, from, assistantText);
  if (!sent.ok) {
    await logWhatsAppDelivery(env, {
      orgId: bot.orgId,
      direction: "outbound",
      phoneNumberId,
      severity: "error",
      code: "graph_send_failed",
      summary: sent.error,
    });
  } else {
    await recordUsage(env, bot.orgId, planFromSlug(bot.planSlug), {
      messages: 1,
    });
    await logWhatsAppDelivery(env, {
      orgId: bot.orgId,
      direction: "outbound",
      phoneNumberId,
      waMessageId: sent.messageId,
      severity: "info",
      code: "operator_outbound_text",
      summary: `Respuesta operador → ${from}`,
    });
  }

  return "processed";
}