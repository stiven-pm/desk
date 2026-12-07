import type { Env } from "../types";
import { decryptSecret } from "./crypto";
import { recordOpsSignal } from "@chatbot/runtime/ops-telemetry";
import { finishInvoiceDocumentUse, getProviderAvailableDocuments, reserveInvoiceDocument } from "./invoice-documents";

type OrderLine = {
  productId: string;
  name: string;
  priceCents: number;
  quantity: number;
  currency: string;
};

type Buyer = {
  type?: "natural_person" | "company";
  name?: string;
  companyName?: string;
  email?: string;
  phone?: string;
  documentId?: string;
  taxId?: string;
  city?: string;
  address?: string;
};

type InvoiceSettings = {
  enabled: number;
  environment: "test" | "production";
  test_api_key_enc: string | null;
  production_api_key_enc: string | null;
  test_metadata_json: string | null;
  production_metadata_json: string | null;
};

const JCFlowInvoiceResponse = (value: unknown) => value as {
  success?: boolean;
  id_documento?: number | string;
  prefijo?: string;
  numero?: number | string;
  cufe?: string;
  qr_url?: string;
  estado?: string;
  transmission?: { statusDescription?: string; isPendingAsync?: boolean };
  data?: { id_empresa?: number | string; id_estado_documento?: number | string; estado?: string; documento?: { id?: number | string; cufe?: string; numero?: string; prefijo?: string; qr_url?: string; id_estado_documento?: number | string; id_empresa?: number | string } };
};

function parseJson<T>(value: string | null | undefined): T | null {
  if (!value) return null;
  try { return JSON.parse(value) as T; } catch { return null; }
}

/** Refresh pending JCFlow/DIAN states without retaining raw provider responses. */
export async function syncJcflowPendingInvoices(env: Env, limit = 30): Promise<number> {
  const rows = await env.DB.prepare(
    `SELECT i.sales_order_id, i.org_id, i.environment, i.jcflow_document_id, i.jcflow_company_id,
            s.test_api_key_enc, s.production_api_key_enc
     FROM jcflow_sales_invoices i
     JOIN org_jcflow_settings s ON s.org_id = i.org_id AND s.enabled = 1
     WHERE i.status = 'submitted' AND i.jcflow_document_id IS NOT NULL
       AND i.jcflow_company_id IS NOT NULL
       AND (i.dian_status IS NULL OR i.dian_status NOT IN ('2', 'accepted', 'Aceptado', 'Enviado/Aceptado'))
     ORDER BY i.updated_at ASC LIMIT ?`,
  ).bind(limit).all<{
    sales_order_id: string; org_id: string; environment: "test" | "production";
    jcflow_document_id: string; jcflow_company_id: string;
    test_api_key_enc: string | null; production_api_key_enc: string | null;
  }>();
  let refreshed = 0;
  for (const row of rows.results ?? []) {
    const enc = row.environment === "test" ? row.test_api_key_enc : row.production_api_key_enc;
    if (!enc || !env.ENCRYPTION_KEY) continue;
    try {
      const key = await decryptSecret(enc, env.ENCRYPTION_KEY);
      if (!key) continue;
      const url = new URL(`https://api.jcflow.com.co/v1/api/facturacion/${encodeURIComponent(row.jcflow_document_id)}/status`);
      url.searchParams.set("id_empresa", row.jcflow_company_id);
      url.searchParams.set("check_dian", "true");
      url.searchParams.set("ambiente", row.environment === "production" ? "1" : "2");
      const response = await fetch(url, {
        headers: { "x-api-key": key }, signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) continue;
      const result = JCFlowInvoiceResponse(await response.json().catch(() => null));
      const doc = result.data?.documento;
      const state = doc?.id_estado_documento ?? result.data?.id_estado_documento ?? result.estado ?? result.data?.estado;
      if (state == null) continue;
      const stateText = String(state).slice(0, 80);
      await env.DB.prepare(
        `UPDATE jcflow_sales_invoices SET dian_status = ?, updated_at = datetime('now') WHERE sales_order_id = ? AND status = 'submitted'`,
      ).bind(stateText, row.sales_order_id).run();
      refreshed++;
    } catch {
      // Provider response and credentials are intentionally excluded from logs.
    }
  }
  return refreshed;
}

function roundedMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

async function saveState(
  env: Env,
  orderId: string,
  state: { status: "submitted" | "failed"; documentId?: string; prefix?: string; number?: string; cufe?: string; qrUrl?: string; dianStatus?: string; companyId?: string; error?: string },
): Promise<void> {
  await env.DB.prepare(
    `UPDATE jcflow_sales_invoices SET status = ?, jcflow_document_id = ?, document_prefix = ?, document_number = ?, cufe = ?, qr_url = ?, dian_status = ?, jcflow_company_id = ?, response_json = ?, error = ?, updated_at = datetime('now') WHERE sales_order_id = ?`,
  ).bind(state.status, state.documentId ?? null, state.prefix ?? null, state.number ?? null, state.cufe ?? null,
    state.qrUrl ?? null, state.dianStatus ?? null, state.companyId ?? null,
    null, state.error ?? null, orderId).run();
}

/** Issue one idempotent electronic invoice after a sale becomes paid. */
export async function issueJcflowInvoiceForPaidOrder(
  env: Env,
  orgId: string,
  orderId: string,
  options: { retryProcessing?: boolean } = {},
): Promise<void> {
  const org = await env.DB.prepare(`SELECT plan_slug FROM orgs WHERE id = ?`)
    .bind(orgId).first<{ plan_slug: string }>();
  if (org?.plan_slug !== "growth" && org?.plan_slug !== "business") return;
  const settings = await env.DB.prepare(
    `SELECT enabled, environment, test_api_key_enc, production_api_key_enc,
            test_metadata_json, production_metadata_json FROM org_jcflow_settings WHERE org_id = ?`,
  ).bind(orgId).first<InvoiceSettings>();
  if (settings?.enabled !== 1) return;
  const storedKey = settings.environment === "test" ? settings.test_api_key_enc : settings.production_api_key_enc;
  if (!storedKey || !env.ENCRYPTION_KEY) return;

  const old = await env.DB.prepare(
    `SELECT status FROM jcflow_sales_invoices WHERE sales_order_id = ?`,
  ).bind(orderId).first<{ status: string }>();
  if (old?.status === "submitted" || (old?.status === "processing" && !options.retryProcessing)) return;

  const order = await env.DB.prepare(
    `SELECT id, public_ref, currency, subtotal_cents, buyer_json, lines_json, summary FROM sales_orders WHERE id = ? AND org_id = ?`,
  ).bind(orderId, orgId).first<{
    id: string; public_ref: string | null; currency: string; subtotal_cents: number;
    buyer_json: string | null; lines_json: string; summary: string | null;
  }>();
  if (!order) return;

  const buyer = parseJson<Buyer>(order.buyer_json);
  const lines = parseJson<OrderLine[]>(order.lines_json);
  const documentNumber = buyer?.taxId || buyer?.documentId;
  const customerName = buyer?.companyName || buyer?.name;
  const invalid = !buyer || !documentNumber || !customerName || !buyer.email || !buyer.phone ||
    !buyer.address || !buyer.city || !lines?.length || order.currency.toUpperCase() !== "COP";
  if (invalid) {
    if (old) {
      await env.DB.prepare(`UPDATE jcflow_sales_invoices SET status='failed', request_json=?, error=?, updated_at=datetime('now') WHERE sales_order_id=?`)
        .bind("{}", "missing_required_invoice_data", orderId).run();
    } else {
      await env.DB.prepare(`INSERT INTO jcflow_sales_invoices (sales_order_id, org_id, environment, status, request_json, error) VALUES (?, ?, ?, 'failed', ?, ?)`)
        .bind(orderId, orgId, settings.environment, "{}", "missing_required_invoice_data").run();
    }
    return;
  }

  // Desk product prices are the tax-inclusive amount the buyer paid. JCFlow's
  // payload expects a taxable base plus the VAT rate, so extract the base from
  // that existing gross price; this keeps JCFlow's invoice total equal to the
  // sale total and does not add another 19% to what the buyer was charged.
  const payload = {
    id_tipo_documento: 1,
    referencia_externa: `desk-sale-${orderId}`,
    cliente: {
      nombre: customerName,
      numero_identificacion: documentNumber,
      tipo_documento: buyer.type === "company" ? "NIT" : "CC",
      correo: buyer.email,
      telefono: buyer.phone,
      direccion: buyer.address,
      municipio: buyer.city,
    },
    lineas: lines.map((line) => ({
      codigo: line.productId,
      descripcion: line.name.slice(0, 200),
      cantidad: line.quantity,
      precio: roundedMoney((line.priceCents / 100) / 1.19),
      iva: 19,
    })),
    forma_pago: "contado",
    metodo_pago: "transferencia",
    observaciones: `Venta Desk ${order.public_ref || order.id}${order.summary ? ` · ${order.summary}` : ""}`.slice(0, 500),
    transmitir: true,
  };

  const apiKey = await decryptSecret(storedKey, env.ENCRYPTION_KEY);
  if (!apiKey) return;
  const oldRequest = await env.DB.prepare(`SELECT status FROM jcflow_sales_invoices WHERE sales_order_id=?`).bind(orderId).first<{ status: string }>();
  if (oldRequest) {
    const allowedPriorState = options.retryProcessing ? "('failed', 'processing')" : "('failed')";
    const claimed = await env.DB.prepare(`UPDATE jcflow_sales_invoices SET status='processing', environment=?, request_json='{}', response_json=NULL, error=NULL, updated_at=datetime('now') WHERE sales_order_id=? AND status IN ${allowedPriorState}`)
      .bind(settings.environment, orderId).run();
    if (claimed.meta.changes === 0) return;
  } else {
    const claimed = await env.DB.prepare(`INSERT OR IGNORE INTO jcflow_sales_invoices (sales_order_id, org_id, environment, status, request_json) VALUES (?, ?, ?, 'processing', '{}')`)
      .bind(orderId, orgId, settings.environment).run();
    if (claimed.meta.changes === 0) return;
  }

  let reserved = false;
  try {
    const metadataJson = settings.environment === "test" ? settings.test_metadata_json : settings.production_metadata_json;
    const metadata = parseJson<{ companyId?: string }>(metadataJson);
    if (!metadata?.companyId) throw new Error("invoice_company_unavailable");
    const providerAvailable = await getProviderAvailableDocuments(apiKey, metadata.companyId);
    if (providerAvailable == null) throw new Error("invoice_balance_unavailable");
    if (providerAvailable < 1) throw new Error("invoice_provider_balance_empty");
    reserved = await reserveInvoiceDocument(env, orgId, org.plan_slug, orderId);
    if (!reserved) throw new Error("invoice_plan_balance_empty");

    const response = await fetch("https://api.jcflow.com.co/v1/api/facturacion", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "Idempotency-Key": `desk-sale-${orderId}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60_000),
    });
    const raw = await response.json().catch(() => null);
    const result = JCFlowInvoiceResponse(raw);
    if (!response.ok || result.success !== true) {
      throw new Error(`jcflow_http_${response.status}`);
    }
    const doc = result.data?.documento;
    const documentId = doc?.id ?? result.id_documento;
    const cufe = doc?.cufe ?? result.cufe;
    const number = doc?.numero ?? result.numero;
    const prefix = doc?.prefijo ?? result.prefijo;
    await saveState(env, orderId, {
      status: "submitted",
      documentId: documentId == null ? undefined : String(documentId),
      prefix,
      number: number == null ? undefined : String(number),
      cufe,
      qrUrl: doc?.qr_url ?? result.qr_url,
      dianStatus: doc?.id_estado_documento == null ? result.estado ?? result.transmission?.statusDescription : String(doc.id_estado_documento),
      companyId: result.data?.id_empresa == null ? (doc?.id_empresa == null ? undefined : String(doc.id_empresa)) : String(result.data.id_empresa),
    });
    await finishInvoiceDocumentUse(env, orderId, true);
  } catch (error) {
    if (reserved) await finishInvoiceDocumentUse(env, orderId, false);
    const message = error instanceof Error ? error.message : "invoice_request_failed";
    const safeCode = ["invoice_company_unavailable", "invoice_balance_unavailable", "invoice_provider_balance_empty", "invoice_plan_balance_empty"].includes(message)
      ? message
      : "invoice_request_failed";
    await saveState(env, orderId, { status: "failed", error: safeCode });
    await recordOpsSignal(env.DB, {
      severity: "error",
      category: "commerce",
      code: "jcflow_invoice_issue_failed",
      summary: "JCFlow could not issue the invoice",
      orgId,
    });
  }
}
