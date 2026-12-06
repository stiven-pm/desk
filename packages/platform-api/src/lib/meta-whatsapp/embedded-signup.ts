import type { Env } from "../../types";
import { metaGraphBaseUrl, metaGraphFetch } from "./graph-client";
import {
  getOrgWhatsAppAccount,
  publicWhatsAppStatus,
  upsertWhatsAppCredentials,
  patchWhatsAppAccount,
  type OrgWhatsAppAccountRow,
} from "./org-whatsapp-store";
import { metaSubscribeWebhook } from "./phone-onboarding";

type TokenExchangeBody = {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
};

export async function exchangeMetaEmbeddedSignupCode(
  env: Env,
  code: string,
): Promise<
  | { ok: true; accessToken: string; expiresIn?: number }
  | { ok: false; error: string }
> {
  const appId = env.META_APP_ID?.trim();
  const secret = env.META_APP_SECRET?.trim();
  if (!appId || !secret) return { ok: false, error: "meta_app_not_configured" };

  const url = `${metaGraphBaseUrl(env)}/oauth/access_token`;
  const body = new URLSearchParams({
    client_id: appId,
    client_secret: secret,
    code: code.trim(),
  });

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "network_error";
    return { ok: false, error: msg };
  }

  const raw = await res.text();
  let parsed: TokenExchangeBody = {};
  try {
    parsed = JSON.parse(raw) as TokenExchangeBody;
  } catch {
    return { ok: false, error: "token_exchange_invalid_response" };
  }

  if (!res.ok) {
    const err = parsed as { error?: { message?: string } };
    return {
      ok: false,
      error: err.error?.message?.trim() || `token_exchange_http_${res.status}`,
    };
  }

  const accessToken = parsed.access_token?.trim();
  if (!accessToken) return { ok: false, error: "missing_access_token" };
  return { ok: true, accessToken, expiresIn: parsed.expires_in };
}

export function whatsAppConnectEnabled(env: Env): boolean {
  return (env.WHATSAPP_CONNECT_ENABLED ?? "").trim() === "1";
}

export async function completeEmbeddedSignup(
  env: Env,
  orgId: string,
  args: { code: string; wabaId: string; phoneNumberId: string },
): Promise<
  | { ok: true; whatsapp: ReturnType<typeof publicWhatsAppStatus> }
  | { ok: false; error: string }
> {
  const wabaId = args.wabaId.trim();
  const phoneNumberId = args.phoneNumberId.trim();
  if (!wabaId || !phoneNumberId) {
    return { ok: false, error: "waba_and_phone_required" };
  }

  const exchange = await exchangeMetaEmbeddedSignupCode(env, args.code);
  if (!exchange.ok) return exchange;

  const saved = await upsertWhatsAppCredentials(env, orgId, {
    wabaId,
    accessToken: exchange.accessToken,
    tokenType: "system_user",
    tokenExpiresAt: null,
  });
  if (!saved.ok) return saved;

  await patchWhatsAppAccount(env, orgId, {
    phoneNumberId,
    status: "pending",
    onboardingStep: "subscribe_webhook",
    lastError: null,
  });

  const phoneRes = await metaGraphFetch<{
    display_phone_number?: string;
    verified_name?: string;
  }>(env, {
    accessToken: exchange.accessToken,
    path: `${phoneNumberId}?fields=display_phone_number,verified_name`,
  });
  if (phoneRes.ok) {
    await patchWhatsAppAccount(env, orgId, {
      displayPhoneNumber: phoneRes.data.display_phone_number?.trim() ?? null,
      verifiedName: phoneRes.data.verified_name?.trim() ?? null,
    });
  }

  const sub = await metaSubscribeWebhook(env, orgId);
  if (!sub.ok) return sub;

  const account = await getOrgWhatsAppAccount(env, orgId);
  if (!account) return { ok: false, error: "persist_failed" };
  return { ok: true, whatsapp: publicWhatsAppStatus(account) };
}

export function embeddedSignupPublicConfig(env: Env): {
  enabled: boolean;
  metaAppId: string | null;
  embeddedConfigId: string | null;
  graphVersion: string;
} | null {
  if (!whatsAppConnectEnabled(env)) return null;
  return {
    enabled: true,
    metaAppId: env.META_APP_ID?.trim() || null,
    embeddedConfigId: env.WHATSAPP_EMBEDDED_CONFIG_ID?.trim() || null,
    graphVersion: (env.META_GRAPH_VERSION ?? "v26.0").trim() || "v26.0",
  };
}