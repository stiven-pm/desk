import { PLAN_LIMITS, planFromSlug } from "@chatbot/domain";
import type { Env } from "../types";
import { INVOICE_DOCUMENT_PACKS, type InvoiceDocumentPackId } from "./creem";

export type InvoiceDocumentBalance = {
  included: number;
  purchased: number;
  deskRemaining: number;
  providerAvailable: number | null;
  availableToIssue: number | null;
  period: string;
};

function periodKey(date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function numericField(value: unknown, keys: Set<string>, depth = 0): number | undefined {
  if (depth > 6 || value == null || typeof value !== "object") return undefined;
  const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value as Record<string, unknown>);
  for (const [key, child] of entries) {
    const normalized = key.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    if (!Array.isArray(value) && keys.has(normalized)) {
      const parsed = typeof child === "number" ? child : Number(child);
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
  }
  for (const [, child] of entries) {
    const found = numericField(child, keys, depth + 1);
    if (found != null) return found;
  }
  return undefined;
}

export async function getProviderAvailableDocuments(apiKey: string, companyId: string): Promise<number | null> {
  try {
    const url = new URL("https://api.jcflow.com.co/v1/api/facturacion/suscripcion");
    url.searchParams.set("id_empresa", companyId);
    const response = await fetch(url, { headers: { "x-api-key": apiKey }, signal: AbortSignal.timeout(12_000) });
    if (!response.ok) return null;
    const body = await response.json().catch(() => null);
    return numericField(body, new Set([
      "documentos_disponibles", "disponibles", "available", "available_documents",
      "remaining_documents", "documentos_restantes",
    ])) ?? null;
  } catch {
    return null;
  }
}

async function ensureMonthlyEntitlement(env: Env, orgId: string, planSlug: string, period: string): Promise<number> {
  const included = PLAN_LIMITS[planFromSlug(planSlug)].monthlyInvoiceDocuments;
  if (included > 0) {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO jcflow_doc_entitlements (id, org_id, source, period_key, granted, remaining, expires_at)
       VALUES (?, ?, 'plan', ?, ?, ?, datetime('now', 'start of month', '+1 month'))`,
    ).bind(crypto.randomUUID(), orgId, period, included, included).run();
  }
  return included;
}

export async function getInvoiceDocumentBalance(
  env: Env,
  orgId: string,
  planSlug: string,
  providerAvailable: number | null,
): Promise<InvoiceDocumentBalance> {
  const period = periodKey();
  const included = await ensureMonthlyEntitlement(env, orgId, planSlug, period);
  const rows = await env.DB.prepare(
    `SELECT COALESCE(SUM(remaining), 0) AS remaining,
            COALESCE(SUM(CASE WHEN source = 'purchase' THEN remaining ELSE 0 END), 0) AS purchased
     FROM jcflow_doc_entitlements WHERE org_id = ? AND remaining > 0
       AND (expires_at IS NULL OR expires_at > datetime('now'))
       AND (source != 'plan' OR period_key = ?)`,
  ).bind(orgId, period).first<{ remaining: number; purchased: number }>();
  const deskRemaining = Number(rows?.remaining ?? 0);
  return {
    included,
    purchased: Number(rows?.purchased ?? 0),
    deskRemaining,
    providerAvailable,
    availableToIssue: providerAvailable == null ? null : Math.min(deskRemaining, providerAvailable),
    period,
  };
}

/** Consume one Desk entitlement only after a paid sale is ready to be invoiced. */
export async function reserveInvoiceDocument(env: Env, orgId: string, planSlug: string, orderId: string): Promise<boolean> {
  const existing = await env.DB.prepare("SELECT status FROM jcflow_doc_usage WHERE sales_order_id = ?")
    .bind(orderId).first<{ status: string }>();
  if (existing?.status === "reserved" || existing?.status === "consumed") return true;

  const period = periodKey();
  await ensureMonthlyEntitlement(env, orgId, planSlug, period);
  const candidates = await env.DB.prepare(
    `SELECT id FROM jcflow_doc_entitlements WHERE org_id = ? AND remaining > 0
       AND (expires_at IS NULL OR expires_at > datetime('now'))
       AND (source != 'plan' OR period_key = ?)
     ORDER BY CASE source WHEN 'plan' THEN 0 ELSE 1 END, created_at ASC`,
  ).bind(orgId, period).all<{ id: string }>();

  for (const candidate of candidates.results ?? []) {
    const debit = await env.DB.prepare(
      `UPDATE jcflow_doc_entitlements SET remaining = remaining - 1
       WHERE id = ? AND remaining > 0
         AND NOT EXISTS (SELECT 1 FROM jcflow_doc_usage WHERE sales_order_id = ?)`,
    ).bind(candidate.id, orderId).run();
    if (debit.meta.changes !== 1) continue;
    const inserted = await env.DB.prepare(
      `INSERT OR IGNORE INTO jcflow_doc_usage (sales_order_id, org_id, entitlement_id, source, status)
       VALUES (?, ?, ?, 'desk', 'reserved')`,
    ).bind(orderId, orgId, candidate.id).run();
    if (inserted.meta.changes === 1) return true;
    // A concurrent duplicate won the order reservation; restore this debit.
    await env.DB.prepare("UPDATE jcflow_doc_entitlements SET remaining = remaining + 1 WHERE id = ?")
      .bind(candidate.id).run();
    const winner = await env.DB.prepare("SELECT status FROM jcflow_doc_usage WHERE sales_order_id = ?")
      .bind(orderId).first<{ status: string }>();
    return winner?.status === "reserved" || winner?.status === "consumed";
  }
  return false;
}

export async function finishInvoiceDocumentUse(env: Env, orderId: string, success: boolean): Promise<void> {
  const usage = await env.DB.prepare(
    "SELECT entitlement_id, status FROM jcflow_doc_usage WHERE sales_order_id = ?",
  ).bind(orderId).first<{ entitlement_id: string | null; status: string }>();
  if (!usage || usage.status !== "reserved") return;
  if (success) {
    await env.DB.prepare("UPDATE jcflow_doc_usage SET status='consumed', updated_at=datetime('now') WHERE sales_order_id=? AND status='reserved'")
      .bind(orderId).run();
  } else {
    await env.DB.batch([
      env.DB.prepare("UPDATE jcflow_doc_entitlements SET remaining=remaining+1 WHERE id=?").bind(usage.entitlement_id),
      env.DB.prepare("UPDATE jcflow_doc_usage SET status='released', updated_at=datetime('now') WHERE sales_order_id=? AND status='reserved'").bind(orderId),
    ]);
  }
}

export async function grantPurchasedInvoiceDocuments(
  env: Env,
  input: { orgId: string; packId: InvoiceDocumentPackId; reference: string; checkoutId?: string | null },
): Promise<void> {
  const pack = INVOICE_DOCUMENT_PACKS[input.packId];
  const reference = input.reference.trim();
  if (!reference) throw new Error("invoice_document_reference_required");
  await env.DB.prepare(
    `INSERT OR IGNORE INTO jcflow_doc_entitlements (id, org_id, source, period_key, granted, remaining, reference, note)
     VALUES (?, ?, 'purchase', NULL, ?, ?, ?, ?)`
  ).bind(crypto.randomUUID(), input.orgId, pack.documents, pack.documents, reference, `checkout:${input.checkoutId ?? reference}`).run();
  await env.DB.prepare(
    `UPDATE pending_payments SET status='paid'
     WHERE org_id=? AND status='pending' AND reference=? AND payment_kind='invoice_documents'`,
  ).bind(input.orgId, reference).run();
}
