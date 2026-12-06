import type { Env } from "../../types";
import {
  deleteOrgWhatsAppAccount,
  getOrgWhatsAppAccount,
  logWhatsAppDelivery,
} from "./org-whatsapp-store";
import { metaUnsubscribeWebhook } from "./phone-onboarding";

export async function disconnectOrgWhatsApp(
  env: Env,
  orgId: string,
): Promise<
  | { ok: true; metaUnsubscribed: boolean }
  | { ok: false; error: string }
> {
  const account = await getOrgWhatsAppAccount(env, orgId);
  if (!account) return { ok: false, error: "not_configured" };

  let metaUnsubscribed = false;
  if (account.webhook_subscribed === 1) {
    const unsub = await metaUnsubscribeWebhook(env, orgId);
    metaUnsubscribed = unsub.ok;
    if (!unsub.ok) {
      await logWhatsAppDelivery(env, {
        orgId,
        direction: "outbound",
        phoneNumberId: account.phone_number_id ?? undefined,
        severity: "warning",
        code: "unsubscribe_webhook",
        summary: unsub.error,
      });
    }
  }

  const removed = await deleteOrgWhatsAppAccount(env, orgId);
  if (!removed) return { ok: false, error: "not_configured" };
  return { ok: true, metaUnsubscribed };
}