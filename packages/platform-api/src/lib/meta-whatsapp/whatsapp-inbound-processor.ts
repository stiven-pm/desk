import type { Env } from "../../types";
import { getBotConfig } from "../tenant-cache";
import {
  getOrgByPhoneNumberId,
  getOrgWhatsAppAccount,
} from "./org-whatsapp-store";
import { whatsAppOperatorModeEnabled } from "./operator-mode";
import { resolveWhatsAppOperatorAccess } from "./wa-operator-store";
import { processOperatorWhatsAppMessage } from "./wa-operator-inbound";
import {
  processVisitorWhatsAppMessage,
  sendVisitorFallbackReply,
  visitorBotActive,
} from "./whatsapp-visitor-inbound";
import { enrichInboundMediaText } from "./wa-media-inbound";
import {
  enqueueDebouncedVisitorMessage,
  flushDebouncedVisitorMessage,
  stageDebouncedVisitorMessage,
  whatsAppDebounceDelayMs,
  whatsAppDebounceEnabled,
  type DebouncedVisitorState,
  type DebouncedVisitorInput,
} from "./wa-visitor-debounce";
import { resolveWaChoiceMessage } from "./wa-choice-reply-cache";
import { recordOpsSignal } from "@chatbot/runtime/ops-telemetry";

type WaInboundMessage = {
  from?: string;
  to?: string;
  id?: string;
  type?: string;
  text?: { body?: string };
  interactive?: {
    type?: string;
    button_reply?: { id?: string; title?: string };
    list_reply?: { id?: string; title?: string; description?: string };
  };
  image?: { id?: string; caption?: string };
  audio?: { id?: string };
  voice?: { id?: string };
  video?: { id?: string };
  document?: { id?: string; filename?: string };
};

const INBOUND_FIELDS = new Set(["messages", "smb_message_echoes"]);

/** Sin turno de chat: evita ráfagas (edición, sistema, reacciones). */
const SKIP_MESSAGE_TYPES = new Set([
  "unsupported",
  "reaction",
  "system",
  "ephemeral",
  "request_welcome",
  "unknown",
]);

export async function processMetaWhatsAppWebhook(
  env: Env,
  raw: string,
  options: { queueStaging?: boolean } = {},
): Promise<{ processed: number; skipped: number }> {
  let body: {
    object?: string;
    entry?: Array<{
      changes?: Array<{
        field?: string;
        value?: {
          metadata?: { phone_number_id?: string };
          messages?: WaInboundMessage[];
          message_echoes?: WaInboundMessage[];
        };
      }>;
    }>;
  };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return { processed: 0, skipped: 0 };
  }
  if (body.object !== "whatsapp_business_account") {
    return { processed: 0, skipped: 0 };
  }

  let processed = 0;
  let skipped = 0;
  const operatorMode = whatsAppOperatorModeEnabled(env);
  const debounceVisitors = whatsAppDebounceEnabled(env);

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const field = change.field ?? "";
      if (!INBOUND_FIELDS.has(field)) continue;

      const phoneNumberId = change.value?.metadata?.phone_number_id?.trim();
      if (!phoneNumberId) {
        skipped += 1;
        continue;
      }

      const isEcho = field === "smb_message_echoes";
      const batch = isEcho
        ? (change.value?.message_echoes ?? [])
        : (change.value?.messages ?? []);
      const deferredVisitorEnqueues = new Map<
        string,
        { inputs: DebouncedVisitorInput[]; enqueue: () => Promise<void>; state: DebouncedVisitorState }
      >();

      for (const msg of batch) {
        const msgType = (msg.type ?? "text").toLowerCase();
        if (SKIP_MESSAGE_TYPES.has(msgType)) {
          skipped += 1;
          continue;
        }

        const messageId = msg.id?.trim();
        let duplicateMessage = false;
        if (messageId) {
          const dedup = await env.DB.prepare(
            `INSERT OR IGNORE INTO wa_inbound_dedup (message_id) VALUES (?)`,
          )
            .bind(messageId)
            .run();
          if ((dedup.meta?.changes ?? 0) === 0 && !options.queueStaging) {
            skipped += 1;
            continue;
          }
          duplicateMessage = (dedup.meta?.changes ?? 0) === 0;
        }

        const orgRef = await getOrgByPhoneNumberId(env, phoneNumberId);
        if (!orgRef) {
          skipped += 1;
          continue;
        }

        const account = await getOrgWhatsAppAccount(env, orgRef.orgId);
        if (!account || account.status !== "connected") {
          skipped += 1;
          continue;
        }

        const botId = orgRef.botId ?? account.bot_id;
        if (!botId) {
          skipped += 1;
          continue;
        }

        const bot = await getBotConfig(env, botId);
        if (!bot || !visitorBotActive(bot)) {
          skipped += 1;
          continue;
        }

        const from = (msg.from ?? msg.to)?.trim();
        if (!from) {
          skipped += 1;
          continue;
        }

        let operator = false;
        if (operatorMode) {
          const access = await resolveWhatsAppOperatorAccess(
            env,
            bot.orgId,
            from,
            account.display_phone_number,
            { forceOperator: isEcho },
          );
          operator = access.operator;
        }

        if (operator) {
          if (duplicateMessage) {
            skipped += 1;
            continue;
          }
          const text = await resolveVisitorInputText(env, account, msg, bot.orgId, from, phoneNumberId, messageId);
          if (!text) {
            skipped += 1;
            continue;
          }
          const outcome = await processOperatorWhatsAppMessage({
            env,
            account,
            bot,
            phoneNumberId,
            from,
            messageId,
            text,
          });
          if (outcome === "processed") processed += 1;
          else skipped += 1;
          continue;
        }

        const runVisitor = async (combined: {
          text: string;
          orgId: string;
          botId: string;
          phoneNumberId: string;
          from: string;
        }, flushMessageId = messageId) => {
          try {
            const b = await getBotConfig(env, combined.botId);
            const acc = await getOrgWhatsAppAccount(env, combined.orgId);
            if (!b || !acc) {
              await recordOpsSignal(env.DB, {
                severity: "error",
                category: "integration",
                code: "wa_visitor_config_unavailable",
                orgId: combined.orgId,
                botId: combined.botId,
                summary: "No se pudo cargar la configuración del turno de WhatsApp.",
              });
              await sendVisitorFallbackReply(
                env,
                account,
                bot,
                combined.phoneNumberId,
                combined.from,
                "Tuve un problema técnico al responder. Intenta de nuevo en un momento.",
              );
              return;
            }
            await processVisitorWhatsAppMessage({
              env,
              account: acc,
              bot: b,
              phoneNumberId: combined.phoneNumberId,
              from: combined.from,
              messageId: flushMessageId,
              text: combined.text,
            });
          } catch {
            await recordOpsSignal(env.DB, {
              severity: "error",
              category: "integration",
              code: "wa_visitor_turn_failed",
              orgId: combined.orgId,
              botId: combined.botId,
              summary: "Falló el procesamiento de un turno entrante de WhatsApp.",
            }).catch(() => undefined);
            await sendVisitorFallbackReply(
              env,
              account,
              bot,
              combined.phoneNumberId,
              combined.from,
              "Tuve un problema técnico al responder. Intenta de nuevo en un momento.",
            ).catch(() => undefined);
          }
        };

        if (debounceVisitors) {
          const mediaType = mediaTypeForMessage(msg);
          let input: DebouncedVisitorInput;
          if (mediaType) {
            input = { media: { type: mediaType, message: msg }, messageId };
          } else {
            const text = await resolveVisitorInputText(env, account, msg, bot.orgId, from, phoneNumberId, messageId);
            if (!text) {
              skipped += 1;
              continue;
            }
            input = { text, messageId };
          }
          const debounceGroupKey = `${bot.orgId}:${from.replace(/\D/g, "")}`;
          let deferred = deferredVisitorEnqueues.get(debounceGroupKey);
          if (!deferred) {
            const inputs = [input];
            const enqueue = async () => {
              await enqueueDebouncedVisitorMessage(
                env,
                { orgId: bot.orgId, botId: bot.botId, phoneNumberId, from, inputs },
                async (combined) => {
                  const acc = await getOrgWhatsAppAccount(env, combined.orgId);
                  const resolved = await Promise.all(combined.inputs.map(async (item) => {
                    if ("text" in item) return item.text;
                    if (!acc) return null;
                    const mediaMessage = item.media.message as WaInboundMessage;
                    return await enrichInboundMediaText(env, acc, item.media.type, mediaMessage, {
                      orgId: combined.orgId,
                      phoneNumberId: combined.phoneNumberId,
                      waMessageId: item.messageId,
                    });
                  }));
                  const text = resolved.filter((part): part is string => Boolean(part?.trim())).join("\n").trim();
                  const lastMessageId = [...combined.inputs].reverse().find((item) => item.messageId)?.messageId;
                  if (text) await runVisitor({ ...combined, text }, lastMessageId);
                },
              );
            };
            deferred = {
              inputs,
              enqueue,
              state: { orgId: bot.orgId, botId: bot.botId, phoneNumberId, from },
            };
            deferredVisitorEnqueues.set(debounceGroupKey, deferred);
          } else {
            deferred.inputs.push(input);
          }
          processed += 1;
        } else {
          if (duplicateMessage) {
            skipped += 1;
            continue;
          }
          const text = await resolveVisitorInputText(env, account, msg, bot.orgId, from, phoneNumberId, messageId);
          if (!text) {
            skipped += 1;
            continue;
          }
          const outcome = await processVisitorWhatsAppMessage({
            env,
            account,
            bot,
            phoneNumberId,
            from,
            messageId,
            text,
          });
          if (outcome === "processed") processed += 1;
          else skipped += 1;
        }
      }
      await Promise.all(
        [...deferredVisitorEnqueues.values()].map(async (deferred) => {
          if (!options.queueStaging) return deferred.enqueue();
          // Queue work only persists the inbound batch. A delayed queue message
          // flushes it after the sender's quiet window, without holding this
          // webhook consumer open while waiting or calling the model.
          await stageDebouncedVisitorMessage(env, {
            ...deferred.state,
            inputs: deferred.inputs,
          });
          const delaySeconds = Math.ceil((whatsAppDebounceDelayMs(env) + 1000) / 1000);
          await (env.WA_FLUSH_QUEUE ?? env.WA_INBOUND_QUEUE)?.send(
            { kind: "wa_debounce_flush", state: deferred.state },
            { delaySeconds },
          );
        }),
      );
    }
  }

  return { processed, skipped };
}

/** Process a delayed queue wake-up after the sender's debounce window. */
export async function flushQueuedVisitorMessage(
  env: Env,
  state: DebouncedVisitorState,
): Promise<void> {
  const inputs = await flushDebouncedVisitorMessage(env, state);
  if (!inputs.length) return;

  const bot = await getBotConfig(env, state.botId);
  const account = await getOrgWhatsAppAccount(env, state.orgId);
  if (!bot || !account || account.status !== "connected") return;

  const resolved = await Promise.all(inputs.map(async (item) => {
    if ("text" in item) return item.text;
    const mediaMessage = item.media.message as WaInboundMessage;
    return await enrichInboundMediaText(env, account, item.media.type, mediaMessage, {
      orgId: state.orgId,
      phoneNumberId: state.phoneNumberId,
      waMessageId: item.messageId,
    });
  }));
  const text = resolved.filter((part): part is string => Boolean(part?.trim())).join("\n").trim();
  if (!text) return;

  const messageId = [...inputs].reverse().find((item) => item.messageId)?.messageId;
  try {
    await processVisitorWhatsAppMessage({
      env,
      account,
      bot,
      phoneNumberId: state.phoneNumberId,
      from: state.from,
      messageId,
      text,
    });
  } catch {
    await recordOpsSignal(env.DB, {
      severity: "error",
      category: "integration",
      code: "wa_visitor_turn_failed",
      orgId: state.orgId,
      botId: state.botId,
      summary: "Falló el procesamiento de un turno entrante de WhatsApp.",
    }).catch(() => undefined);
    await sendVisitorFallbackReply(
      env,
      account,
      bot,
      state.phoneNumberId,
      state.from,
      "Tuve un problema técnico al responder. Intenta de nuevo en un momento.",
    ).catch(() => undefined);
  }
}

async function resolveInboundText(
  env: Env,
  account: Awaited<ReturnType<typeof getOrgWhatsAppAccount>>,
  msg: WaInboundMessage,
  orgId: string,
  fromWaId: string,
  waMeta?: { phoneNumberId?: string; messageId?: string },
): Promise<string | null> {
  if (!account) return null;
  const t = msg.type ?? "text";
  if (t === "text") {
    const body = msg.text?.body?.trim();
    return body || null;
  }
  if (t === "interactive") {
    const replyId =
      msg.interactive?.button_reply?.id?.trim() ||
      msg.interactive?.list_reply?.id?.trim();
    const fromSigned = await resolveWaChoiceMessage(env, orgId, fromWaId, replyId);
    if (fromSigned) return fromSigned;
    const title =
      msg.interactive?.button_reply?.title?.trim() ||
      msg.interactive?.list_reply?.title?.trim() ||
      msg.interactive?.list_reply?.description?.trim();
    return title || null;
  }
  if (t === "image" || t === "audio" || t === "voice" || t === "video" || t === "document") {
    return enrichInboundMediaText(env, account, t, msg, {
      orgId,
      phoneNumberId: waMeta?.phoneNumberId,
      waMessageId: waMeta?.messageId,
    });
  }
  if (t === "sticker") return "[Sticker]";
  return `[Mensaje tipo ${t}]`;
}

function mediaTypeForMessage(msg: WaInboundMessage): string | null {
  const type = (msg.type ?? "").toLowerCase();
  return ["image", "audio", "voice", "video", "document"].includes(type) ? type : null;
}

async function resolveVisitorInputText(
  env: Env,
  account: Awaited<ReturnType<typeof getOrgWhatsAppAccount>>,
  msg: WaInboundMessage,
  orgId: string,
  from: string,
  phoneNumberId: string,
  messageId?: string,
): Promise<string | null> {
  try {
    return await resolveInboundText(env, account, msg, orgId, from, { phoneNumberId, messageId });
  } catch {
    return extractMessageText(msg);
  }
}

export function extractMessageText(msg: WaInboundMessage): string | null {
  const t = msg.type ?? "text";
  if (t === "text") {
    const body = msg.text?.body?.trim();
    return body || null;
  }
  if (t === "interactive") {
    return (
      msg.interactive?.button_reply?.title?.trim() ||
      msg.interactive?.list_reply?.title?.trim() ||
      null
    );
  }
  if (t === "image") return "[Imagen]: no se pudo procesar la imagen.";
  if (t === "audio" || t === "voice") return "[Audio]: no se pudo procesar el audio.";
  if (t === "document") return "[Documento recibido]";
  if (t === "video") return "[Video recibido]";
  if (t === "sticker") return "[Sticker]";
  return `[Mensaje tipo ${t}]`;
}
