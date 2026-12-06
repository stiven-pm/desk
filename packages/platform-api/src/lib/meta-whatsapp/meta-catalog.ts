import type { Env } from "../../types";
import { metaGraphFetch } from "./graph-client";
import {
  decryptAccountToken,
  getOrgWhatsAppAccount,
  type OrgWhatsAppAccountRow,
} from "./org-whatsapp-store";

export async function linkMetaCatalogToWaba(
  env: Env,
  orgId: string,
  account: OrgWhatsAppAccountRow,
  catalogId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const id = catalogId.replace(/\D/g, "");
  if (!id) return { ok: false, error: "invalid_catalog_id" };

  const token = await decryptAccountToken(env, account);
  if (!token) return { ok: false, error: "token_decrypt_failed" };

  const res = await metaGraphFetch(env, {
    accessToken: token,
    method: "POST",
    path: `${account.waba_id}/product_catalogs`,
    body: { catalog_id: id },
  });
  if (!res.ok) return { ok: false, error: res.error };

  await env.DB.prepare(
    `UPDATE org_whatsapp_accounts SET meta_catalog_id = ?, updated_at = ? WHERE org_id = ?`,
  )
    .bind(id, new Date().toISOString(), orgId)
    .run()
    .catch(() => undefined);

  return { ok: true };
}

export async function getLinkedMetaCatalogs(
  env: Env,
  account: OrgWhatsAppAccountRow,
): Promise<
  | { ok: true; catalogs: Array<Record<string, unknown>>; storedCatalogId: string | null }
  | { ok: false; error: string }
> {
  const token = await decryptAccountToken(env, account);
  if (!token) return { ok: false, error: "token_decrypt_failed" };

  const res = await metaGraphFetch<{ data?: Array<Record<string, unknown>> }>(env, {
    accessToken: token,
    path: `${account.waba_id}/product_catalogs`,
    method: "GET",
  });
  if (!res.ok) return { ok: false, error: res.error };

  const stored = account.meta_catalog_id?.trim() || null;
  return {
    ok: true,
    catalogs: res.data.data ?? [],
    storedCatalogId: stored,
  };
}

export async function getOrgMetaCatalogId(
  env: Env,
  orgId: string,
): Promise<string | null> {
  const account = await getOrgWhatsAppAccount(env, orgId);
  return account?.meta_catalog_id?.trim() || null;
}