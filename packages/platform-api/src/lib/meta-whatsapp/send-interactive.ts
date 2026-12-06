import type { Env } from "../../types";
import { metaGraphFetch } from "./graph-client";
import type { OrgWhatsAppAccountRow } from "./org-whatsapp-store";
import { decryptAccountToken } from "./org-whatsapp-store";

export async function metaSendWhatsAppInteractive(
  env: Env,
  account: OrgWhatsAppAccountRow,
  toWaId: string,
  interactive: Record<string, unknown>,
): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  const phoneNumberId = account.phone_number_id?.trim();
  if (!phoneNumberId) return { ok: false, error: "phone_number_id_missing" };
  const accessToken = await decryptAccountToken(env, account);
  if (!accessToken) return { ok: false, error: "token_decrypt_failed" };

  const to = toWaId.replace(/\D/g, "");
  if (!to) return { ok: false, error: "invalid_recipient" };

  const res = await metaGraphFetch<{ messages?: Array<{ id?: string }> }>(env, {
    accessToken,
    path: `${phoneNumberId}/messages`,
    method: "POST",
    body: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "interactive",
      interactive,
    },
  });
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, messageId: res.data.messages?.[0]?.id };
}