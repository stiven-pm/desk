import type { Env } from "../../types";
import { metaGraphFetch } from "./graph-client";
import {
  decryptAccountToken,
  getOrgWhatsAppAccount,
  logWhatsAppDelivery,
  patchWhatsAppAccount,
  type OrgWhatsAppAccountRow,
} from "./org-whatsapp-store";

async function withToken(
  env: Env,
  orgId: string,
): Promise<
  | { ok: true; account: OrgWhatsAppAccountRow; accessToken: string }
  | { ok: false; error: string }
> {
  const account = await getOrgWhatsAppAccount(env, orgId);
  if (!account) return { ok: false, error: "whatsapp_not_configured" };
  const accessToken = await decryptAccountToken(env, account);
  if (!accessToken) return { ok: false, error: "token_decrypt_failed" };
  return { ok: true, account, accessToken };
}

async function failStep(
  env: Env,
  orgId: string,
  step: string,
  error: string,
  account?: OrgWhatsAppAccountRow,
): Promise<{ ok: false; error: string }> {
  await patchWhatsAppAccount(env, orgId, {
    status: "error",
    onboardingStep: step,
    lastError: error.slice(0, 500),
  });
  if (account) {
    await logWhatsAppDelivery(env, {
      orgId,
      direction: "outbound",
      phoneNumberId: account.phone_number_id ?? undefined,
      severity: "error",
      code: step,
      summary: error,
    });
  }
  return { ok: false, error };
}

export async function metaCreatePhoneNumber(
  env: Env,
  orgId: string,
  args: { cc: string; phoneNumber: string; verifiedName: string },
): Promise<
  | { ok: true; phoneNumberId: string }
  | { ok: false; error: string }
> {
  const ctx = await withToken(env, orgId);
  if (!ctx.ok) return ctx;
  const { account, accessToken } = ctx;
  const res = await metaGraphFetch<{ id?: string }>(env, {
    accessToken,
    path: `${account.waba_id}/phone_numbers`,
    method: "POST",
    body: {
      cc: args.cc.replace(/\D/g, ""),
      phone_number: args.phoneNumber.replace(/\D/g, ""),
      verified_name: args.verifiedName.trim(),
    },
  });
  if (!res.ok) {
    return failStep(env, orgId, "create_phone_number", res.error, account);
  }
  const phoneNumberId = res.data.id?.trim();
  if (!phoneNumberId) {
    return failStep(
      env,
      orgId,
      "create_phone_number",
      "missing_phone_number_id",
      account,
    );
  }
  await patchWhatsAppAccount(env, orgId, {
    phoneNumberId,
    verifiedName: args.verifiedName.trim(),
    displayPhoneNumber: `+${args.cc.replace(/\D/g, "")}${args.phoneNumber.replace(/\D/g, "")}`,
    status: "awaiting_otp",
    onboardingStep: "request_code",
    lastError: null,
  });
  return { ok: true, phoneNumberId };
}

export async function metaLinkExistingPhoneNumber(
  env: Env,
  orgId: string,
  args: { phoneNumberId: string; displayPhoneNumber?: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await withToken(env, orgId);
  if (!ctx.ok) return ctx;
  await patchWhatsAppAccount(env, orgId, {
    phoneNumberId: args.phoneNumberId.trim(),
    displayPhoneNumber: args.displayPhoneNumber?.trim() ?? null,
    status: "awaiting_otp",
    onboardingStep: "request_code",
    lastError: null,
  });
  return { ok: true };
}

export async function metaRequestVerificationCode(
  env: Env,
  orgId: string,
  args: { codeMethod?: "SMS" | "VOICE"; language?: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await withToken(env, orgId);
  if (!ctx.ok) return ctx;
  const { account, accessToken } = ctx;
  const phoneNumberId = account.phone_number_id?.trim();
  if (!phoneNumberId) {
    return { ok: false, error: "phone_number_id_required" };
  }
  const res = await metaGraphFetch<{ success?: boolean }>(env, {
    accessToken,
    path: `${phoneNumberId}/request_code`,
    method: "POST",
    body: {
      code_method: args.codeMethod ?? "SMS",
      language: args.language ?? "es",
    },
  });
  if (!res.ok) {
    return failStep(env, orgId, "request_code", res.error, account);
  }
  await patchWhatsAppAccount(env, orgId, {
    status: "awaiting_otp",
    onboardingStep: "verify_code",
    lastError: null,
  });
  return { ok: true };
}

export async function metaVerifyCode(
  env: Env,
  orgId: string,
  code: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await withToken(env, orgId);
  if (!ctx.ok) return ctx;
  const { account, accessToken } = ctx;
  const phoneNumberId = account.phone_number_id?.trim();
  if (!phoneNumberId) {
    return { ok: false, error: "phone_number_id_required" };
  }
  const res = await metaGraphFetch<{ success?: boolean }>(env, {
    accessToken,
    path: `${phoneNumberId}/verify_code`,
    method: "POST",
    body: { code: code.replace(/\D/g, "").slice(0, 6) },
  });
  if (!res.ok) {
    return failStep(env, orgId, "verify_code", res.error, account);
  }
  await patchWhatsAppAccount(env, orgId, {
    status: "awaiting_register",
    onboardingStep: "register",
    lastError: null,
  });
  return { ok: true };
}

export async function metaRegisterPhone(
  env: Env,
  orgId: string,
  pin: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await withToken(env, orgId);
  if (!ctx.ok) return ctx;
  const { account, accessToken } = ctx;
  const phoneNumberId = account.phone_number_id?.trim();
  if (!phoneNumberId) {
    return { ok: false, error: "phone_number_id_required" };
  }
  const res = await metaGraphFetch<{ success?: boolean }>(env, {
    accessToken,
    path: `${phoneNumberId}/register`,
    method: "POST",
    body: {
      messaging_product: "whatsapp",
      pin: pin.replace(/\D/g, "").slice(0, 6),
    },
  });
  if (!res.ok) {
    return failStep(env, orgId, "register", res.error, account);
  }
  await patchWhatsAppAccount(env, orgId, {
    status: "pending",
    onboardingStep: "subscribe_webhook",
    lastError: null,
  });
  return { ok: true };
}

export async function metaSubscribeWebhook(
  env: Env,
  orgId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await withToken(env, orgId);
  if (!ctx.ok) return ctx;
  const { account, accessToken } = ctx;
  const res = await metaGraphFetch<{ success?: boolean }>(env, {
    accessToken,
    path: `${account.waba_id}/subscribed_apps`,
    method: "POST",
    body: {},
  });
  if (!res.ok) {
    return failStep(env, orgId, "subscribe_webhook", res.error, account);
  }
  await patchWhatsAppAccount(env, orgId, {
    status: "connected",
    onboardingStep: "connected",
    webhookSubscribed: true,
    lastError: null,
  });
  await logWhatsAppDelivery(env, {
    orgId,
    direction: "outbound",
    phoneNumberId: account.phone_number_id ?? undefined,
    severity: "info",
    code: "subscribed_apps",
    summary: "Webhook Desk suscrito a la WABA del cliente",
  });
  return { ok: true };
}

export async function metaUnsubscribeWebhook(
  env: Env,
  orgId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await withToken(env, orgId);
  if (!ctx.ok) return ctx;
  const { account, accessToken } = ctx;
  const res = await metaGraphFetch<{ success?: boolean }>(env, {
    accessToken,
    path: `${account.waba_id}/subscribed_apps`,
    method: "DELETE",
  });
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return { ok: true };
}