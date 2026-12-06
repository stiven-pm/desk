import type { Env } from "../../types";
import { getOrgWhatsAppAccount, logWhatsAppDelivery } from "./org-whatsapp-store";
import { listOperatorPhones } from "./wa-operator-store";
import { metaSendWhatsAppText } from "./send-message";

/** Avisa a operadores por WA cuando un visitante escaló desde WhatsApp. */
export async function notifyOperatorsWhatsAppHandoff(
  env: Env,
  orgId: string,
  args: { visitorId: string; summary?: string | null },
): Promise<void> {
  if (!args.visitorId.startsWith("wa:")) return;

  const account = await getOrgWhatsAppAccount(env, orgId);
  if (!account || account.status !== "connected") return;

  const phones = await listOperatorPhones(env, orgId);
  if (!phones.length) return;

  const customer = args.visitorId.replace(/^wa:/, "");
  const snippet = (args.summary ?? "").trim().slice(0, 280);
  const body = [
    "Escalamiento: cliente en WhatsApp pide humano.",
    `Cliente: ${customer}`,
    snippet ? `Contexto: ${snippet}` : "",
    "Atiende en el panel (Inbox humano).",
  ]
    .filter(Boolean)
    .join("\n");

  for (const phone of phones) {
    const to = phone.replace(/\D/g, "");
    if (!to) continue;
    const sent = await metaSendWhatsAppText(env, account, to, body);
    await logWhatsAppDelivery(env, {
      orgId,
      direction: "outbound",
      phoneNumberId: account.phone_number_id ?? undefined,
      waMessageId: sent.ok ? sent.messageId : undefined,
      severity: sent.ok ? "info" : "warning",
      code: sent.ok ? "handoff_operator_alert" : "graph_send_failed",
      summary: sent.ok
        ? `Aviso escalamiento → operador ${to}`
        : `Fallo aviso escalamiento: ${sent.error}`,
    });
  }
}