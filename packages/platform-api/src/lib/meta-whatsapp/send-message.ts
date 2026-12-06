import type { Env } from "../../types";
import { metaGraphFetch } from "./graph-client";
import type { OrgWhatsAppAccountRow } from "./org-whatsapp-store";
import { decryptAccountToken } from "./org-whatsapp-store";

export async function metaSendWhatsAppText(
  env: Env,
  account: OrgWhatsAppAccountRow,
  toWaId: string,
  body: string,
): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  const phoneNumberId = account.phone_number_id?.trim();
  if (!phoneNumberId) return { ok: false, error: "phone_number_id_missing" };
  const accessToken = await decryptAccountToken(env, account);
  if (!accessToken) return { ok: false, error: "token_decrypt_failed" };

  const to = toWaId.replace(/\D/g, "");
  if (!to) return { ok: false, error: "invalid_recipient" };

  const text = body.trim().slice(0, 4096);
  if (!text) return { ok: false, error: "empty_body" };

  const res = await metaGraphFetch<{ messages?: Array<{ id?: string }> }>(env, {
    accessToken,
    path: `${phoneNumberId}/messages`,
    method: "POST",
    body: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body: text },
    },
  });
  if (!res.ok) return { ok: false, error: res.error };
  const messageId = res.data.messages?.[0]?.id;
  return { ok: true, messageId };
}

export async function metaSendWhatsAppImage(
  env: Env,
  account: OrgWhatsAppAccountRow,
  toWaId: string,
  imageUrl: string,
  caption?: string,
): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  const phoneNumberId = account.phone_number_id?.trim();
  if (!phoneNumberId) return { ok: false, error: "phone_number_id_missing" };
  const accessToken = await decryptAccountToken(env, account);
  if (!accessToken) return { ok: false, error: "token_decrypt_failed" };

  const to = toWaId.replace(/\D/g, "");
  if (!to) return { ok: false, error: "invalid_recipient" };
  let url: URL;
  try {
    url = new URL(imageUrl);
  } catch {
    return { ok: false, error: "invalid_image_url" };
  }
  if (url.protocol !== "https:") {
    return { ok: false, error: "invalid_image_url" };
  }

  const res = await metaGraphFetch<{ messages?: Array<{ id?: string }> }>(env, {
    accessToken,
    path: `${phoneNumberId}/messages`,
    method: "POST",
    body: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "image",
      image: {
        link: url.toString(),
        ...(caption?.trim() ? { caption: caption.trim().slice(0, 1024) } : {}),
      },
    },
  });
  if (!res.ok) return { ok: false, error: res.error };
  const messageId = res.data.messages?.[0]?.id;
  return { ok: true, messageId };
}
