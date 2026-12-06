import type { Env } from "../../types";
import { metaGraphFetch } from "./graph-client";
import type { OrgWhatsAppAccountRow } from "./org-whatsapp-store";
import { decryptAccountToken } from "./org-whatsapp-store";

export async function metaSendWhatsAppTemplate(
  env: Env,
  account: OrgWhatsAppAccountRow,
  toWaId: string,
  args: {
    name: string;
    language: string;
    bodyParameters?: string[];
  },
): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  const phoneNumberId = account.phone_number_id?.trim();
  if (!phoneNumberId) return { ok: false, error: "phone_number_id_missing" };
  const accessToken = await decryptAccountToken(env, account);
  if (!accessToken) return { ok: false, error: "token_decrypt_failed" };

  const to = toWaId.replace(/\D/g, "");
  if (!to) return { ok: false, error: "invalid_recipient" };

  const name = args.name.trim().toLowerCase();
  const language = args.language.trim();
  if (!name || !language) return { ok: false, error: "template_name_language_required" };

  const template: Record<string, unknown> = {
    name,
    language: { code: language },
  };

  const bodyParams = args.bodyParameters?.filter((p) => p.trim());
  if (bodyParams?.length) {
    template.components = [
      {
        type: "body",
        parameters: bodyParams.map((text) => ({
          type: "text",
          text: text.slice(0, 1000),
        })),
      },
    ];
  }

  const res = await metaGraphFetch<{ messages?: Array<{ id?: string }> }>(env, {
    accessToken,
    path: `${phoneNumberId}/messages`,
    method: "POST",
    body: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "template",
      template,
    },
  });
  if (!res.ok) return { ok: false, error: res.error };
  const messageId = res.data.messages?.[0]?.id;
  return { ok: true, messageId };
}