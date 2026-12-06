import type { Env } from "../../types";
import { hostedStorefrontUrl } from "../bot-web-config";
import { metaGraphFetch } from "./graph-client";
import {
  decryptAccountToken,
  type OrgWhatsAppAccountRow,
} from "./org-whatsapp-store";

type ProductRow = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  currency: string;
  image_url: string | null;
  stock_qty: number | null;
  status: string;
  meta_sync_status: string | null;
  meta_retailer_id: string | null;
};

async function orgSlug(env: Env, orgId: string): Promise<string | null> {
  const row = await env.DB.prepare(`SELECT slug FROM orgs WHERE id = ?`)
    .bind(orgId)
    .first<{ slug: string }>();
  return row?.slug?.trim() || null;
}

function formatPrice(cents: number, currency: string): string {
  const amount = (cents / 100).toFixed(2);
  return `${amount} ${currency.trim().toUpperCase() || "COP"}`;
}

function availability(stock: number | null): string {
  if (stock == null) return "in stock";
  return stock > 0 ? "in stock" : "out of stock";
}

export async function listDeskProductsForWaAdmin(
  env: Env,
  orgId: string,
  limit = 20,
): Promise<ProductRow[]> {
  const rows = await env.DB.prepare(
    `SELECT id, name, description, price_cents, currency, image_url, stock_qty, status,
            meta_sync_status, meta_retailer_id
     FROM products
     WHERE org_id = ? AND status = 'published'
     ORDER BY updated_at DESC
     LIMIT ?`,
  )
    .bind(orgId, limit)
    .all<ProductRow>();
  return rows.results ?? [];
}

export async function pushDeskProductToMetaCatalog(
  env: Env,
  orgId: string,
  account: OrgWhatsAppAccountRow,
  productId: string,
): Promise<{ ok: true; retailerId: string } | { ok: false; error: string }> {
  const catalogId = account.meta_catalog_id?.replace(/\D/g, "");
  if (!catalogId) return { ok: false, error: "meta_catalog_not_linked" };

  const product = await env.DB.prepare(
    `SELECT id, name, description, price_cents, currency, image_url, stock_qty, status
     FROM products WHERE id = ? AND org_id = ?`,
  )
    .bind(productId, orgId)
    .first<ProductRow>();
  if (!product) return { ok: false, error: "product_not_found" };
  if (product.status !== "published") {
    return { ok: false, error: "product_not_published" };
  }

  const image = product.image_url?.trim();
  if (!image?.startsWith("https://")) {
    return { ok: false, error: "product_image_https_required" };
  }

  const slug = await orgSlug(env, orgId);
  const link = slug
    ? `${hostedStorefrontUrl(env, slug)}?product=${encodeURIComponent(product.id)}`
    : env.APP_URL?.trim() || "https://desk.rekov.co";

  const token = await decryptAccountToken(env, account);
  if (!token) return { ok: false, error: "token_decrypt_failed" };

  const retailerId = product.id;
  const body = {
    item_type: "PRODUCT_ITEM",
    allow_upsert: true,
    requests: [
      {
        method: "UPDATE",
        data: {
          id: retailerId,
          title: product.name.slice(0, 200),
          description: (product.description ?? product.name).slice(0, 5000),
          price: formatPrice(product.price_cents, product.currency),
          image_link: image,
          link,
          availability: availability(product.stock_qty),
          condition: "new",
        },
      },
    ],
  };

  const res = await metaGraphFetch<{
    validation_status?: Array<{ retailer_id?: string; errors?: Array<{ message?: string }> }>;
    handles?: string[];
  }>(env, {
    accessToken: token,
    method: "POST",
    path: `${catalogId}/items_batch`,
    body,
  });

  if (!res.ok) {
    await markProductMetaSync(env, orgId, productId, "error", res.error, retailerId);
    return { ok: false, error: res.error };
  }

  const val = res.data.validation_status?.[0];
  const errMsg = val?.errors?.[0]?.message;
  if (errMsg) {
    await markProductMetaSync(env, orgId, productId, "error", errMsg, retailerId);
    return { ok: false, error: errMsg };
  }

  await markProductMetaSync(env, orgId, productId, "synced", null, retailerId);
  return { ok: true, retailerId };
}

async function markProductMetaSync(
  env: Env,
  orgId: string,
  productId: string,
  status: "synced" | "error" | "pending",
  lastError: string | null,
  retailerId: string,
): Promise<void> {
  await env.DB.prepare(
    `UPDATE products SET meta_sync_status = ?, meta_last_error = ?, meta_retailer_id = ?, updated_at = ?
     WHERE id = ? AND org_id = ?`,
  )
    .bind(
      status,
      lastError,
      retailerId,
      new Date().toISOString(),
      productId,
      orgId,
    )
    .run()
    .catch(() => undefined);
}

export async function syncPendingDeskProductsToMeta(
  env: Env,
  orgId: string,
  account: OrgWhatsAppAccountRow,
  limit = 50,
): Promise<
  | { ok: true; synced: number; failed: number; errors: string[] }
  | { ok: false; error: string }
> {
  const catalogId = account.meta_catalog_id?.replace(/\D/g, "");
  if (!catalogId) return { ok: false, error: "meta_catalog_not_linked" };

  const rows = await env.DB.prepare(
    `SELECT id FROM products
     WHERE org_id = ? AND status = 'published'
       AND (meta_sync_status IS NULL OR meta_sync_status IN ('pending', 'error'))
     ORDER BY updated_at DESC
     LIMIT ?`,
  )
    .bind(orgId, limit)
    .all<{ id: string }>();

  let synced = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const row of rows.results ?? []) {
    const out = await pushDeskProductToMetaCatalog(env, orgId, account, row.id);
    if (out.ok) synced += 1;
    else {
      failed += 1;
      if (errors.length < 5) errors.push(`${row.id}: ${out.error}`);
    }
  }

  return { ok: true, synced, failed, errors };
}