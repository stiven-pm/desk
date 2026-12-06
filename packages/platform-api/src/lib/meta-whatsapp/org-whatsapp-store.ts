import type { Env } from "../../types";
import { decryptSecret, encryptSecret } from "../crypto";
import { randomId } from "../http";

export type OrgWhatsAppAccountRow = {
  id: string;
  org_id: string;
  bot_id: string | null;
  waba_id: string;
  phone_number_id: string | null;
  display_phone_number: string | null;
  verified_name: string | null;
  access_token_enc: string;
  token_type: "temporary" | "system_user";
  token_expires_at: string | null;
  status: string;
  onboarding_step: string;
  last_error: string | null;
  webhook_subscribed: number;
  meta_catalog_id?: string | null;
  created_at: string;
  updated_at: string;
};

export type TokenType = "temporary" | "system_user";

function encKey(env: Env): string | null {
  const k = env.ENCRYPTION_KEY?.trim();
  return k || null;
}

export async function defaultBotIdForOrg(
  env: Env,
  orgId: string,
): Promise<string | null> {
  const row = await env.DB.prepare(
    `SELECT id FROM bots WHERE org_id = ? ORDER BY created_at ASC LIMIT 1`,
  )
    .bind(orgId)
    .first<{ id: string }>();
  return row?.id ?? null;
}

export async function getOrgWhatsAppAccount(
  env: Env,
  orgId: string,
): Promise<OrgWhatsAppAccountRow | null> {
  return env.DB.prepare(
    `SELECT * FROM org_whatsapp_accounts WHERE org_id = ? LIMIT 1`,
  )
    .bind(orgId)
    .first<OrgWhatsAppAccountRow>();
}

export async function deleteOrgWhatsAppAccount(
  env: Env,
  orgId: string,
): Promise<boolean> {
  const result = await env.DB.prepare(
    `DELETE FROM org_whatsapp_accounts WHERE org_id = ?`,
  )
    .bind(orgId)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

export async function getOrgByPhoneNumberId(
  env: Env,
  phoneNumberId: string,
): Promise<{ orgId: string; botId: string | null } | null> {
  const row = await env.DB.prepare(
    `SELECT org_id, bot_id FROM org_whatsapp_accounts
     WHERE phone_number_id = ? AND status = 'connected' LIMIT 1`,
  )
    .bind(phoneNumberId)
    .first<{ org_id: string; bot_id: string | null }>();
  if (!row) return null;
  return { orgId: row.org_id, botId: row.bot_id };
}

export async function upsertWhatsAppCredentials(
  env: Env,
  orgId: string,
  args: {
    wabaId: string;
    accessToken: string;
    tokenType: TokenType;
    tokenExpiresAt?: string | null;
  },
): Promise<{ ok: true; account: OrgWhatsAppAccountRow } | { ok: false; error: string }> {
  const key = encKey(env);
  if (!key) return { ok: false, error: "encryption_not_configured" };
  const accessTokenEnc = await encryptSecret(args.accessToken.trim(), key);
  const botId = await defaultBotIdForOrg(env, orgId);
  const existing = await getOrgWhatsAppAccount(env, orgId);
  const now = new Date().toISOString();
  if (existing) {
    await env.DB.prepare(
      `UPDATE org_whatsapp_accounts
       SET waba_id = ?, access_token_enc = ?, token_type = ?, token_expires_at = ?,
           bot_id = COALESCE(bot_id, ?), onboarding_step = 'credentials',
           last_error = NULL, updated_at = ?
       WHERE org_id = ?`,
    )
      .bind(
        args.wabaId.trim(),
        accessTokenEnc,
        args.tokenType,
        args.tokenExpiresAt ?? null,
        botId,
        now,
        orgId,
      )
      .run();
  } else {
    await env.DB.prepare(
      `INSERT INTO org_whatsapp_accounts (
        id, org_id, bot_id, waba_id, access_token_enc, token_type, token_expires_at,
        status, onboarding_step, webhook_subscribed, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 'credentials', 0, ?, ?)`,
    )
      .bind(
        randomId(),
        orgId,
        botId,
        args.wabaId.trim(),
        accessTokenEnc,
        args.tokenType,
        args.tokenExpiresAt ?? null,
        now,
        now,
      )
      .run();
  }
  const account = await getOrgWhatsAppAccount(env, orgId);
  if (!account) return { ok: false, error: "persist_failed" };
  return { ok: true, account };
}

export async function decryptAccountToken(
  env: Env,
  account: OrgWhatsAppAccountRow,
): Promise<string | null> {
  const key = encKey(env);
  if (!key) return null;
  return decryptSecret(account.access_token_enc, key);
}

export async function patchWhatsAppAccount(
  env: Env,
  orgId: string,
  patch: {
    phoneNumberId?: string | null;
    displayPhoneNumber?: string | null;
    verifiedName?: string | null;
    status?: string;
    onboardingStep?: string;
    lastError?: string | null;
    webhookSubscribed?: boolean;
  },
): Promise<void> {
  const sets: string[] = ["updated_at = ?"];
  const binds: unknown[] = [new Date().toISOString()];
  if (patch.phoneNumberId !== undefined) {
    sets.push("phone_number_id = ?");
    binds.push(patch.phoneNumberId);
  }
  if (patch.displayPhoneNumber !== undefined) {
    sets.push("display_phone_number = ?");
    binds.push(patch.displayPhoneNumber);
  }
  if (patch.verifiedName !== undefined) {
    sets.push("verified_name = ?");
    binds.push(patch.verifiedName);
  }
  if (patch.status !== undefined) {
    sets.push("status = ?");
    binds.push(patch.status);
  }
  if (patch.onboardingStep !== undefined) {
    sets.push("onboarding_step = ?");
    binds.push(patch.onboardingStep);
  }
  if (patch.lastError !== undefined) {
    sets.push("last_error = ?");
    binds.push(patch.lastError);
  }
  if (patch.webhookSubscribed !== undefined) {
    sets.push("webhook_subscribed = ?");
    binds.push(patch.webhookSubscribed ? 1 : 0);
  }
  binds.push(orgId);
  await env.DB.prepare(
    `UPDATE org_whatsapp_accounts SET ${sets.join(", ")} WHERE org_id = ?`,
  )
    .bind(...binds)
    .run();
}

export async function logWhatsAppDelivery(
  env: Env,
  args: {
    orgId: string;
    direction: "inbound" | "outbound";
    phoneNumberId?: string;
    waMessageId?: string;
    severity: "info" | "warning" | "error";
    code?: string;
    summary: string;
    payload?: unknown;
  },
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO whatsapp_delivery_log (
      id, org_id, direction, phone_number_id, wa_message_id,
      severity, code, summary, payload_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
  )
    .bind(
      randomId(),
      args.orgId,
      args.direction,
      args.phoneNumberId ?? null,
      args.waMessageId ?? null,
      args.severity,
      args.code ?? null,
      args.summary,
      args.payload ? JSON.stringify(args.payload).slice(0, 8000) : null,
    )
    .run();
}

export function tokenExpiryWarning(
  account: OrgWhatsAppAccountRow,
): { level: "none" | "soon" | "expired"; message?: string } {
  if (account.token_type !== "temporary" || !account.token_expires_at) {
    return { level: "none" };
  }
  const exp = Date.parse(account.token_expires_at);
  if (!Number.isFinite(exp)) return { level: "none" };
  const now = Date.now();
  if (exp <= now) {
    return { level: "expired", message: "Token temporal vencido" };
  }
  const hours = (exp - now) / (1000 * 60 * 60);
  if (hours <= 48) {
    return {
      level: "soon",
      message: `Token temporal vence en ${Math.ceil(hours)} h`,
    };
  }
  return { level: "none" };
}

export function publicWhatsAppStatus(account: OrgWhatsAppAccountRow) {
  const warn = tokenExpiryWarning(account);
  return {
    wabaId: account.waba_id,
    phoneNumberId: account.phone_number_id,
    displayPhoneNumber: account.display_phone_number,
    verifiedName: account.verified_name,
    status: account.status,
    onboardingStep: account.onboarding_step,
    tokenType: account.token_type,
    tokenExpiresAt: account.token_expires_at,
    tokenExpiryWarning: warn,
    webhookSubscribed: account.webhook_subscribed === 1,
    lastError: account.last_error,
    updatedAt: account.updated_at,
  };
}