import type { Env } from "../types";
import { randomId } from "./http";

const TTL_MS = 60 * 60 * 1000;

export async function issueMagicCatalogLink(
  env: Env,
  orgId: string,
  createdByPhone: string | null,
): Promise<{ ok: true; url: string; expiresAt: string } | { ok: false; error: string }> {
  const base = env.APP_URL?.trim();
  if (!base) return { ok: false, error: "app_url_not_configured" };

  const token = `${randomId()}${randomId()}`.replace(/-/g, "");
  const expiresAt = new Date(Date.now() + TTL_MS).toISOString();

  await env.DB.prepare(
    `DELETE FROM magic_catalog_tokens WHERE org_id = ? AND expires_at < datetime('now')`,
  )
    .bind(orgId)
    .run();

  await env.DB.prepare(
    `INSERT INTO magic_catalog_tokens (token, org_id, expires_at, created_by_phone, created_at)
     VALUES (?, ?, ?, ?, datetime('now'))`,
  )
    .bind(token, orgId, expiresAt, createdByPhone ?? null)
    .run();

  const url = `${base.replace(/\/$/, "")}/dashboard/products?catalog_token=${encodeURIComponent(token)}`;
  return { ok: true, url, expiresAt };
}

export async function validateMagicCatalogToken(
  env: Env,
  token: string,
  orgId: string,
): Promise<boolean> {
  const row = await env.DB.prepare(
    `SELECT org_id FROM magic_catalog_tokens
     WHERE token = ? AND org_id = ? AND expires_at > datetime('now')`,
  )
    .bind(token.trim(), orgId)
    .first<{ org_id: string }>();
  return !!row;
}