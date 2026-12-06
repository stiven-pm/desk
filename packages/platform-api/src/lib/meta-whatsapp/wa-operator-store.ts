import type { Env } from "../../types";
import { normalizeWaDigits, phonesMatch, toStoredE164 } from "./wa-phone";

const MAX_OPERATORS = 10;

export async function ensureLegacyAdminPhoneMigrated(
  env: Env,
  orgId: string,
): Promise<void> {
  try {
    const row = await env.DB.prepare(
      `SELECT admin_phone_e164 FROM orgs WHERE id = ? LIMIT 1`,
    )
      .bind(orgId)
      .first<{ admin_phone_e164: string | null }>();
    const legacy = row?.admin_phone_e164?.trim();
    if (!legacy) return;
    const e164 = toStoredE164(legacy);
    if (!e164) return;
    await env.DB.prepare(
      `INSERT OR IGNORE INTO org_whatsapp_operators (org_id, phone_e164, verified_at)
       VALUES (?, ?, datetime('now'))`,
    )
      .bind(orgId, e164)
      .run();
  } catch {
    /* columna o tabla aún sin migrar */
  }
}

export async function listOperatorPhones(env: Env, orgId: string): Promise<string[]> {
  await ensureLegacyAdminPhoneMigrated(env, orgId);
  const rows = await env.DB.prepare(
    `SELECT phone_e164 FROM org_whatsapp_operators WHERE org_id = ? ORDER BY created_at ASC`,
  )
    .bind(orgId)
    .all<{ phone_e164: string }>();
  return (rows.results ?? []).map((r) => r.phone_e164);
}

export async function addOperatorPhone(
  env: Env,
  orgId: string,
  rawPhone: string,
): Promise<{ ok: true; phones: string[] } | { ok: false; error: string }> {
  const e164 = toStoredE164(rawPhone);
  if (!e164) return { ok: false, error: "invalid_phone" };
  const phones = await listOperatorPhones(env, orgId);
  if (phones.some((p) => phonesMatch(p, e164))) {
    return { ok: true, phones };
  }
  if (phones.length >= MAX_OPERATORS) {
    return { ok: false, error: "too_many_operators" };
  }
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO org_whatsapp_operators (org_id, phone_e164, verified_at, created_at)
     VALUES (?, ?, ?, ?)`,
  )
    .bind(orgId, e164, now, now)
    .run();
  if (phones.length === 0) {
    await env.DB.prepare(`UPDATE orgs SET admin_phone_e164 = ? WHERE id = ?`)
      .bind(e164, orgId)
      .run()
      .catch(() => undefined);
  }
  return { ok: true, phones: [...phones, e164] };
}

export async function removeOperatorPhone(
  env: Env,
  orgId: string,
  rawPhone: string,
): Promise<{ ok: true; phones: string[] } | { ok: false; error: string }> {
  const e164 = toStoredE164(rawPhone);
  if (!e164) return { ok: false, error: "invalid_phone" };
  await env.DB.prepare(
    `DELETE FROM org_whatsapp_operators WHERE org_id = ? AND phone_e164 = ?`,
  )
    .bind(orgId, e164)
    .run();
  const phones = await listOperatorPhones(env, orgId);
  const primary = phones[0] ?? null;
  if (primary) {
    await env.DB.prepare(`UPDATE orgs SET admin_phone_e164 = ? WHERE id = ?`)
      .bind(primary, orgId)
      .run()
      .catch(() => undefined);
  }
  return { ok: true, phones };
}

export async function setOperatorPhones(
  env: Env,
  orgId: string,
  rawPhones: string[],
): Promise<{ ok: true; phones: string[] } | { ok: false; error: string }> {
  const unique: string[] = [];
  for (const raw of rawPhones) {
    const e164 = toStoredE164(raw.trim());
    if (!e164) return { ok: false, error: "invalid_phone" };
    if (!unique.some((p) => phonesMatch(p, e164))) unique.push(e164);
  }
  if (unique.length > MAX_OPERATORS) return { ok: false, error: "too_many_operators" };

  await env.DB.prepare(`DELETE FROM org_whatsapp_operators WHERE org_id = ?`)
    .bind(orgId)
    .run();

  const now = new Date().toISOString();
  for (const phone of unique) {
    await env.DB.prepare(
      `INSERT INTO org_whatsapp_operators (org_id, phone_e164, verified_at, created_at)
       VALUES (?, ?, ?, ?)`,
    )
      .bind(orgId, phone, now, now)
      .run();
  }

  const primary = unique[0] ?? null;
  if (primary) {
    await env.DB.prepare(`UPDATE orgs SET admin_phone_e164 = ? WHERE id = ?`)
      .bind(primary, orgId)
      .run()
      .catch(() => undefined);
  }

  return { ok: true, phones: unique };
}

export function matchesBusinessDisplayPhone(
  fromWaId: string,
  displayPhoneNumber: string | null | undefined,
): boolean {
  const display = displayPhoneNumber?.trim();
  if (!display) return false;
  return phonesMatch(fromWaId, display);
}

/** Operador: lista explícita, línea del negocio, o eco smb desde la app Business. */
export async function resolveWhatsAppOperatorAccess(
  env: Env,
  orgId: string,
  fromWaId: string,
  displayPhoneNumber: string | null | undefined,
  opts?: { forceOperator?: boolean },
): Promise<{ operator: boolean; bootstrapped?: boolean }> {
  if (opts?.forceOperator) {
    await addOperatorPhone(env, orgId, fromWaId).catch(() => undefined);
    return { operator: true };
  }

  await ensureLegacyAdminPhoneMigrated(env, orgId);
  const phones = await listOperatorPhones(env, orgId);
  const digits = normalizeWaDigits(fromWaId);
  if (!digits) return { operator: false };

  if (phones.some((p) => phonesMatch(p, digits))) {
    return { operator: true };
  }

  return { operator: false };
}

export async function isWhatsAppOperator(
  env: Env,
  orgId: string,
  fromWaId: string,
  displayPhoneNumber?: string | null,
): Promise<boolean> {
  const r = await resolveWhatsAppOperatorAccess(
    env,
    orgId,
    fromWaId,
    displayPhoneNumber ?? null,
  );
  return r.operator;
}

type SessionTurn = { role: "user" | "assistant"; content: string };

export async function loadWaAdminSession(
  env: Env,
  orgId: string,
  operatorPhone: string,
): Promise<SessionTurn[]> {
  const row = await env.DB.prepare(
    `SELECT messages_json FROM wa_admin_sessions WHERE org_id = ? AND operator_phone = ?`,
  )
    .bind(orgId, operatorPhone)
    .first<{ messages_json: string }>();
  if (!row?.messages_json) return [];
  try {
    const parsed = JSON.parse(row.messages_json) as SessionTurn[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t) =>
        t &&
        (t.role === "user" || t.role === "assistant") &&
        typeof t.content === "string",
    );
  } catch {
    return [];
  }
}

export async function saveWaAdminSession(
  env: Env,
  orgId: string,
  operatorPhone: string,
  turns: SessionTurn[],
): Promise<void> {
  const trimmed = turns.slice(-12);
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO wa_admin_sessions (org_id, operator_phone, messages_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(org_id, operator_phone) DO UPDATE SET
       messages_json = excluded.messages_json,
       updated_at = excluded.updated_at`,
  )
    .bind(orgId, operatorPhone, JSON.stringify(trimmed), now)
    .run();
}