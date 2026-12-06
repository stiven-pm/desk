import { buildProductSearchText } from "@chatbot/domain";
import type { Env } from "../../types";
import { randomId } from "../http";
import { isNativeInventoryEnabled } from "../native-inventory";
import {
  pushDeskProductToMetaCatalog,
  syncPendingDeskProductsToMeta,
} from "../meta-whatsapp/meta-product-sync";
import type { OrgWhatsAppAccountRow } from "../meta-whatsapp/org-whatsapp-store";

export async function waAdminCreateProduct(
  env: Env,
  orgId: string,
  args: {
    name: string;
    priceCents: number;
    description?: string | null;
    currency?: string;
    status?: "draft" | "published";
    category?: string | null;
    stockQty?: number | null;
    imageUrl?: string | null;
  },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (!(await isNativeInventoryEnabled(env, orgId))) {
    return { ok: false, error: "native_inventory_disabled" };
  }
  const name = args.name.trim();
  if (!name) return { ok: false, error: "name_required" };
  if (args.priceCents < 0) return { ok: false, error: "invalid_price" };

  const id = randomId();
  const searchText = buildProductSearchText({
    name,
    description: args.description ?? null,
    category: args.category?.trim() || null,
  });
  await env.DB.prepare(
    `INSERT INTO products (id, org_id, name, description, price_cents, currency, image_url,
      stock_qty, status, category, search_text, meta_sync_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
  )
    .bind(
      id,
      orgId,
      name,
      args.description?.trim() || null,
      args.priceCents,
      (args.currency ?? "COP").trim() || "COP",
      args.imageUrl?.trim() || null,
      args.stockQty ?? null,
      args.status ?? "draft",
      args.category?.trim() || null,
      searchText,
    )
    .run();

  return { ok: true, id };
}

export async function waAdminUpdateProduct(
  env: Env,
  orgId: string,
  productId: string,
  patch: {
    name?: string;
    description?: string | null;
    priceCents?: number;
    currency?: string;
    status?: "draft" | "published";
    category?: string | null;
    stockQty?: number | null;
    imageUrl?: string | null;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await isNativeInventoryEnabled(env, orgId))) {
    return { ok: false, error: "native_inventory_disabled" };
  }
  const existing = await env.DB.prepare(
    `SELECT name, description, category FROM products WHERE id = ? AND org_id = ?`,
  )
    .bind(productId, orgId)
    .first<{ name: string; description: string | null; category: string | null }>();
  if (!existing) return { ok: false, error: "not_found" };

  const fields: string[] = [];
  const values: unknown[] = [];
  const merged = {
    name: patch.name ?? existing.name,
    description:
      patch.description !== undefined ? patch.description : existing.description,
    category:
      patch.category !== undefined
        ? patch.category?.trim() || null
        : existing.category,
  };

  if (patch.name != null) {
    fields.push("name = ?");
    values.push(patch.name.trim());
  }
  if (patch.description !== undefined) {
    fields.push("description = ?");
    values.push(patch.description?.trim() || null);
  }
  if (patch.priceCents != null) {
    fields.push("price_cents = ?");
    values.push(patch.priceCents);
  }
  if (patch.currency != null) {
    fields.push("currency = ?");
    values.push(patch.currency);
  }
  if (patch.status != null) {
    fields.push("status = ?");
    values.push(patch.status);
  }
  if (patch.category !== undefined) {
    fields.push("category = ?");
    values.push(patch.category?.trim() || null);
  }
  if (patch.stockQty !== undefined) {
    fields.push("stock_qty = ?");
    values.push(patch.stockQty);
  }
  if (patch.imageUrl !== undefined) {
    fields.push("image_url = ?");
    values.push(patch.imageUrl?.trim() || null);
  }
  if (
    patch.name != null ||
    patch.description !== undefined ||
    patch.category !== undefined
  ) {
    fields.push("search_text = ?");
    values.push(buildProductSearchText(merged));
  }
  if (!fields.length) return { ok: true };

  fields.push("meta_sync_status = 'pending'");
  fields.push("updated_at = datetime('now')");
  values.push(productId, orgId);
  await env.DB.prepare(
    `UPDATE products SET ${fields.join(", ")} WHERE id = ? AND org_id = ?`,
  )
    .bind(...values)
    .run();

  return { ok: true };
}

export async function waAdminDeleteProduct(
  env: Env,
  orgId: string,
  productId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await env.DB.prepare(
    `DELETE FROM products WHERE id = ? AND org_id = ?`,
  )
    .bind(productId, orgId)
    .run();
  if ((res.meta.changes ?? 0) === 0) return { ok: false, error: "not_found" };
  return { ok: true };
}

export async function waAdminFindProductByName(
  env: Env,
  orgId: string,
  query: string,
): Promise<
  Array<{ id: string; name: string; priceCents: number; status: string }>
> {
  const q = `%${query.trim().slice(0, 80)}%`;
  const rows = await env.DB.prepare(
    `SELECT id, name, price_cents, status FROM products
     WHERE org_id = ? AND (name LIKE ? OR id = ?)
     ORDER BY updated_at DESC LIMIT 8`,
  )
    .bind(orgId, q, query.trim())
    .all<{ id: string; name: string; price_cents: number; status: string }>();
  return (rows.results ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    priceCents: r.price_cents,
    status: r.status,
  }));
}

export async function waAdminAfterProductMutation(
  env: Env,
  orgId: string,
  account: OrgWhatsAppAccountRow,
  productId: string,
  syncMeta: boolean,
): Promise<{ meta?: { ok: boolean; error?: string } }> {
  if (!syncMeta) return {};
  const row = await env.DB.prepare(
    `SELECT status FROM products WHERE id = ? AND org_id = ?`,
  )
    .bind(productId, orgId)
    .first<{ status: string }>();
  if (row?.status !== "published") return {};
  const pushed = await pushDeskProductToMetaCatalog(env, orgId, account, productId);
  return {
    meta: pushed.ok ? { ok: true } : { ok: false, error: pushed.error },
  };
}

export async function waAdminSyncAfterBulkPublish(
  env: Env,
  orgId: string,
  account: OrgWhatsAppAccountRow,
): Promise<void> {
  await syncPendingDeskProductsToMeta(env, orgId, account, 20).catch(
    () => undefined,
  );
}