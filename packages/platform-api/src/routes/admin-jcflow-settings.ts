import type { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../types";
import { requireAdminRole, requireUser } from "../lib/auth";
import { apiError, json } from "../lib/http";
import { decryptSecret, encryptSecret } from "../lib/crypto";

const schema = z.object({
  enabled: z.boolean(),
  environment: z.enum(["test", "production"]),
  testApiKey: z.string().trim().max(4096).optional(),
  productionApiKey: z.string().trim().max(4096).optional(),
});

type JcflowIssuerSnapshot = {
  companyId?: string;
  companyName?: string;
  companyTaxId?: string;
  companyAddress?: string;
  municipality?: string;
  resolutionPrefix?: string;
  resolutionNumber?: string;
  rangeStart?: number;
  rangeEnd?: number;
  validFrom?: string;
  validTo?: string;
  nextNumber?: string;
  documentsUsed?: number;
  documentsAvailable?: number;
  documentLimit?: number;
  syncedAt: string;
};

type JcflowSequenceDiagnostic = {
  httpStatus: number | null;
  responsePaths: string[];
  result: "resolved" | "missing" | "http_error" | "request_error";
  mappedPath?: string;
};

type JcflowSyncResult = {
  snapshot: JcflowIssuerSnapshot;
  sequenceDiagnostic: JcflowSequenceDiagnostic;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

function valueOf(source: Record<string, unknown> | null, ...keys: string[]): unknown {
  for (const key of keys) if (source?.[key] != null) return source[key];
  return undefined;
}

function finiteNumber(value: unknown): number | undefined {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function rowsOf(value: unknown, ...keys: string[]): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.map(record).filter((v): v is Record<string, unknown> => v !== null);
  const obj = record(value);
  for (const key of [...keys, "data"]) if (Array.isArray(obj?.[key])) return rowsOf(obj?.[key]);
  return obj ? [obj] : [];
}

async function jcflowGet(key: string, path: string): Promise<Record<string, unknown> | null> {
  const response = await fetch(`https://api.jcflow.com.co/v1/api/${path.replace(/^\/+/, "")}`, {
    headers: { "x-api-key": key },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) return null;
  return record(await response.json().catch(() => null));
}

function safeResponsePaths(value: unknown, prefix = "", depth = 0): string[] {
  if (depth > 3 || value == null || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.length ? safeResponsePaths(value[0], `${prefix}[0]`, depth + 1) : [];
  const paths: string[] = [];
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;
    paths.push(path);
    if (child && typeof child === "object") paths.push(...safeResponsePaths(child, path, depth + 1));
    if (paths.length >= 40) break;
  }
  return paths.slice(0, 40);
}

const NEXT_NUMBER_KEYS = [
  "proximo_consecutivo", "siguiente_consecutivo", "consecutivo_siguiente", "next_number",
  "numero_siguiente", "consecutivo_disponible", "numero_disponible", "next_consecutive",
  "next_consecutivo", "consecutivo_actual", "numero_actual", "current_number",
  "siguiente_numero", "proximo_numero", "numero", "consecutivo",
] as const;

function normalizedKey(key: string): string {
  return key.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

function findNumericField(value: unknown, keys: readonly string[], depth = 0): number | undefined {
  if (depth > 5 || value == null || typeof value !== "object") return undefined;
  const entries = Array.isArray(value) ? value.map((child, index) => [String(index), child] as const) : Object.entries(value as Record<string, unknown>);
  for (const [key, child] of entries) {
    if (!Array.isArray(value) && keys.includes(normalizedKey(key))) {
      const parsed = finiteNumber(child);
      if (parsed != null) return parsed;
    }
  }
  for (const [, child] of entries) {
    const found = findNumericField(child, keys, depth + 1);
    if (found != null) return found;
  }
  return undefined;
}

function findNextNumber(value: unknown, prefix = "", depth = 0): { value: string; path: string } | null {
  if (depth > 4 || value == null) return null;
  if (typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index++) {
      const found = findNextNumber(value[index], `${prefix}[${index}]`, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const object = value as Record<string, unknown>;
  for (const [key, candidate] of Object.entries(object)) {
    if (!NEXT_NUMBER_KEYS.includes(normalizedKey(key) as typeof NEXT_NUMBER_KEYS[number])) continue;
    if (candidate == null) continue;
    const text = typeof candidate === "number" && Number.isFinite(candidate)
      ? String(candidate)
      : typeof candidate === "string" ? candidate.trim() : "";
    if (/^(?:\d{1,30}|[A-Za-z]{1,8}\d{1,30})$/.test(text)) return { value: text, path: prefix ? `${prefix}.${key}` : key };
  }
  for (const [key, child] of Object.entries(object)) {
    if (child == null) continue;
    const found = findNextNumber(child, prefix ? `${prefix}.${key}` : key, depth + 1);
    if (found) return found;
  }
  return null;
}

async function jcflowGetSequence(key: string, path: string): Promise<{
  body: unknown;
  diagnostic: JcflowSequenceDiagnostic;
}> {
  try {
    const response = await fetch(`https://api.jcflow.com.co/v1/api/${path.replace(/^\/+/, "")}`, {
      headers: { "x-api-key": key },
      signal: AbortSignal.timeout(12_000),
    });
    const body = await response.json().catch(() => null) as unknown;
    const found = response.ok ? findNextNumber(body) : null;
    return {
      body,
      diagnostic: {
        httpStatus: response.status,
        responsePaths: safeResponsePaths(body),
        result: !response.ok ? "http_error" : found ? "resolved" : "missing",
        mappedPath: found?.path,
      },
    };
  } catch {
    return { body: null, diagnostic: { httpStatus: null, responsePaths: [], result: "request_error" } };
  }
}

async function syncIssuerSnapshot(key: string): Promise<JcflowSyncResult | null> {
  const auth = await jcflowGet(key, "api-keys/test");
  if (!auth || auth.success !== true) return null;
  const authData = record(auth.data);
  const authContext = record(valueOf(authData, "context", "auth", "user")) ?? authData;
  const authCompany = record(valueOf(authData, "empresa", "company")) ??
    record(valueOf(authContext, "empresa", "company"));
  const companiesResponse = await jcflowGet(key, "empresas/");
  const companies = rowsOf(companiesResponse?.data, "empresas", "rows", "results", "items");
  const companyIdRaw = valueOf(authData, "id_empresa", "company_id", "companyId", "empresa_id", "idEmpresa") ??
    valueOf(authContext, "id_empresa", "company_id", "companyId", "empresa_id", "idEmpresa") ??
    valueOf(authCompany, "id", "id_empresa");
  const companyId = companyIdRaw == null ? undefined : String(companyIdRaw);
  const company = (companyId ? companies.find((item) => String(valueOf(item, "id", "id_empresa")) === companyId) : undefined) ??
    authCompany ?? (companies.length === 1 ? companies[0] : null);
  const resolvedCompanyId = companyId ?? (valueOf(company, "id", "id_empresa") == null ? undefined : String(valueOf(company, "id", "id_empresa")));
  if (!resolvedCompanyId) return null;

  const [resolutionsResponse, sequenceResult, subscriptionResponse] = await Promise.all([
    jcflowGet(key, "resolucionesfacturacions/"),
    jcflowGetSequence(key, `facturacion/consecutivo/1?id_empresa=${encodeURIComponent(resolvedCompanyId)}`),
    jcflowGet(key, `facturacion/suscripcion?id_empresa=${encodeURIComponent(resolvedCompanyId)}`),
  ]);
  const rows = rowsOf(resolutionsResponse?.data, "resoluciones", "resolucionesfacturacions", "rows", "results", "items");
  const activeResolution = rows.find((item) =>
    String(valueOf(item, "id_empresa", "empresa_id")) === resolvedCompanyId &&
    String(valueOf(item, "id_tipo_documento_electronico", "tipo_documento")) === "1" &&
    ["1", "true"].includes(String(valueOf(item, "activo")).toLowerCase()),
  ) ?? rows.find((item) => String(valueOf(item, "id_empresa", "empresa_id")) === resolvedCompanyId) ?? null;
  const nextNumber = findNextNumber(sequenceResult.body);
  const subscriptionData = subscriptionResponse;
  const resolution = activeResolution;
  const snapshot: JcflowIssuerSnapshot = {
    companyId: resolvedCompanyId,
    companyName: String(valueOf(company, "razon_social", "nombre", "nombre_comercial") ?? "") || undefined,
    companyTaxId: String(valueOf(company, "numero_identificacion", "nit") ?? "") || undefined,
    companyAddress: String(valueOf(company, "direccion", "address") ?? "") || undefined,
    municipality: String(valueOf(company, "municipio", "nombre_municipio") ?? "") || undefined,
    resolutionPrefix: String(valueOf(resolution, "prefijo") ?? "") || undefined,
    resolutionNumber: String(valueOf(resolution, "numero_resolucion", "resolucion") ?? "") || undefined,
    rangeStart: finiteNumber(valueOf(resolution, "rango_desde", "desde")),
    rangeEnd: finiteNumber(valueOf(resolution, "rango_hasta", "hasta")),
    validFrom: String(valueOf(resolution, "fecha_desde", "vigencia_desde") ?? "") || undefined,
    validTo: String(valueOf(resolution, "fecha_hasta", "vigencia_hasta") ?? "") || undefined,
    nextNumber: nextNumber?.value,
    documentsUsed: findNumericField(subscriptionData, ["documentos_usados", "documentos_consumidos", "usados", "used", "used_documents"]),
    documentsAvailable: findNumericField(subscriptionData, ["documentos_disponibles", "disponibles", "available", "available_documents", "remaining_documents", "documentos_restantes"]),
    documentLimit: findNumericField(subscriptionData, ["limite_documentos", "total_documentos", "limite", "limit", "document_limit"]),
    syncedAt: new Date().toISOString(),
  };
  return { snapshot, sequenceDiagnostic: sequenceResult.diagnostic };
}

export function registerAdminJcflowSettingsRoutes(app: Hono<AppEnv>): void {
  async function canUseJcflow(env: AppEnv["Bindings"], orgId: string): Promise<boolean> {
    const row = await env.DB.prepare("SELECT plan_slug FROM orgs WHERE id = ?")
      .bind(orgId).first<{ plan_slug: string }>();
    return row?.plan_slug === "growth" || row?.plan_slug === "business";
  }

  app.get("/v1/admin/jcflow", async (c) => {
    const auth = await requireUser(c.req.raw, c.env);
    if ("response" in auth) return auth.response;
    const available = await canUseJcflow(c.env, auth.user.orgId!);
    if (!available) return json({ available: false, enabled: false, environment: "test", testKeySet: false, productionKeySet: false });
    const row = await c.env.DB.prepare(
      `SELECT enabled, environment, test_api_key_enc, production_api_key_enc,
              test_metadata_json, production_metadata_json
       FROM org_jcflow_settings WHERE org_id = ?`,
    ).bind(auth.user.orgId!).first<{
      enabled: number; environment: "test" | "production";
      test_api_key_enc: string | null; production_api_key_enc: string | null;
      test_metadata_json: string | null; production_metadata_json: string | null;
    }>();
    const metadataJson = row?.environment === "production" ? row.production_metadata_json : row?.test_metadata_json;
    let issuer: JcflowIssuerSnapshot | null = null;
    try { issuer = metadataJson ? JSON.parse(metadataJson) as JcflowIssuerSnapshot : null; } catch { issuer = null; }
    const activeEncKey = row?.environment === "production" ? row.production_api_key_enc : row?.test_api_key_enc;
    const syncedAt = issuer?.syncedAt ? Date.parse(issuer.syncedAt) : 0;
    const age = Date.now() - syncedAt;
    // A missing sequence is retried on demand at most once per minute; the
    // provider may omit it from its read endpoint and assign it only at issue time.
    const stale = !syncedAt || age > 60 * 60 * 1000 || (!issuer?.nextNumber && age > 60 * 1000);
    if (row?.enabled === 1 && stale && activeEncKey && c.env.ENCRYPTION_KEY) {
      try {
        const key = await decryptSecret(activeEncKey, c.env.ENCRYPTION_KEY);
        if (!key) return json({
          available: true, enabled: row?.enabled === 1, environment: row?.environment ?? "test",
          testKeySet: Boolean(row?.test_api_key_enc), productionKeySet: Boolean(row?.production_api_key_enc), issuer,
        });
        const refreshed = await syncIssuerSnapshot(key);
        if (refreshed) {
          issuer = refreshed.snapshot;
          const col = row.environment === "production" ? "production_metadata_json" : "test_metadata_json";
          await c.env.DB.prepare(`UPDATE org_jcflow_settings SET ${col} = ?, updated_at=datetime('now') WHERE org_id = ?`)
            .bind(JSON.stringify(refreshed.snapshot), auth.user.orgId!).run();
        }
      } catch { /* Keep the last successful sync; the user can retry from settings. */ }
    }
    return json({
      available: true,
      enabled: row?.enabled === 1,
      environment: row?.environment ?? "test",
      testKeySet: Boolean(row?.test_api_key_enc),
      productionKeySet: Boolean(row?.production_api_key_enc),
      issuer,
    });
  });

  app.put("/v1/admin/jcflow", async (c) => {
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    if (!await canUseJcflow(c.env, auth.user.orgId!)) return apiError("jcflow_requires_growth", 403);
    const parsed = schema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return apiError("invalid_body", 400);
    const encKey = c.env.ENCRYPTION_KEY;
    if (!encKey) return apiError("encryption_not_configured", 503);
    const old = await c.env.DB.prepare(
      `SELECT test_api_key_enc, production_api_key_enc, test_metadata_json, production_metadata_json FROM org_jcflow_settings WHERE org_id = ?`,
    ).bind(auth.user.orgId!).first<{ test_api_key_enc: string | null; production_api_key_enc: string | null; test_metadata_json: string | null; production_metadata_json: string | null }>();
    const testKey = parsed.data.testApiKey || (old?.test_api_key_enc ? await decryptSecret(old.test_api_key_enc, encKey) : null);
    const prodKey = parsed.data.productionApiKey || (old?.production_api_key_enc ? await decryptSecret(old.production_api_key_enc, encKey) : null);
    if (testKey && !testKey.startsWith("sk_test_")) return apiError("jcflow_test_key_invalid", 400);
    if (prodKey && !prodKey.startsWith("sk_live_")) return apiError("jcflow_production_key_invalid", 400);
    if (parsed.data.enabled && !(parsed.data.environment === "test" ? testKey : prodKey)) {
      return apiError("jcflow_environment_key_required", 400);
    }
    let issuer: JcflowIssuerSnapshot | null = null;
    let sequenceDiagnostic: JcflowSequenceDiagnostic | null = null;
    if (parsed.data.enabled) {
      const activeKey = parsed.data.environment === "test" ? testKey! : prodKey!;
      try {
        const check = await fetch("https://api.jcflow.com.co/v1/api/api-keys/test", {
          headers: { "x-api-key": activeKey },
          signal: AbortSignal.timeout(12_000),
        });
        const result = await check.json().catch(() => null) as { success?: boolean } | null;
        if (!check.ok || result?.success !== true) return apiError("jcflow_key_verification_failed", 400);
      } catch {
        return apiError("jcflow_key_verification_unavailable", 502);
      }
      try {
        const syncResult = await syncIssuerSnapshot(activeKey);
        issuer = syncResult?.snapshot ?? null;
        sequenceDiagnostic = syncResult?.sequenceDiagnostic ?? null;
      } catch { issuer = null; }
    }
    const testMetadata = parsed.data.environment === "test"
      ? (issuer ? JSON.stringify(issuer) : parsed.data.testApiKey ? null : old?.test_metadata_json ?? null)
      : parsed.data.testApiKey ? null : old?.test_metadata_json ?? null;
    const productionMetadata = parsed.data.environment === "production"
      ? (issuer ? JSON.stringify(issuer) : parsed.data.productionApiKey ? null : old?.production_metadata_json ?? null)
      : parsed.data.productionApiKey ? null : old?.production_metadata_json ?? null;
    await c.env.DB.prepare(
      `INSERT INTO org_jcflow_settings (org_id, enabled, environment, test_api_key_enc, production_api_key_enc, test_metadata_json, production_metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(org_id) DO UPDATE SET enabled=excluded.enabled, environment=excluded.environment,
       test_api_key_enc=excluded.test_api_key_enc, production_api_key_enc=excluded.production_api_key_enc,
       test_metadata_json=excluded.test_metadata_json,
       production_metadata_json=excluded.production_metadata_json,
       updated_at=datetime('now')`,
    ).bind(auth.user.orgId!, parsed.data.enabled ? 1 : 0, parsed.data.environment,
      testKey ? await encryptSecret(testKey, encKey) : null,
      prodKey ? await encryptSecret(prodKey, encKey) : null,
      testMetadata, productionMetadata).run();
    return json({ ok: true, issuer, sequenceDiagnostic });
  });

  app.post("/v1/admin/jcflow/sync", async (c) => {
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    if (!await canUseJcflow(c.env, auth.user.orgId!)) return apiError("jcflow_requires_growth", 403);
    const encKey = c.env.ENCRYPTION_KEY;
    if (!encKey) return apiError("encryption_not_configured", 503);
    const row = await c.env.DB.prepare(
      `SELECT environment, test_api_key_enc, production_api_key_enc FROM org_jcflow_settings WHERE org_id = ? AND enabled = 1`,
    ).bind(auth.user.orgId!).first<{ environment: "test" | "production"; test_api_key_enc: string | null; production_api_key_enc: string | null }>();
    if (!row) return apiError("jcflow_not_enabled", 409);
    const enc = row.environment === "test" ? row.test_api_key_enc : row.production_api_key_enc;
    if (!enc) return apiError("jcflow_environment_key_required", 409);
    const key = await decryptSecret(enc, encKey);
    if (!key) return apiError("jcflow_key_decryption_failed", 503);
    const syncResult = await syncIssuerSnapshot(key);
    if (!syncResult) return apiError("jcflow_metadata_unavailable", 502);
    const col = row.environment === "test" ? "test_metadata_json" : "production_metadata_json";
    await c.env.DB.prepare(`UPDATE org_jcflow_settings SET ${col} = ?, updated_at=datetime('now') WHERE org_id = ?`)
      .bind(JSON.stringify(syncResult.snapshot), auth.user.orgId!).run();
    return json({ issuer: syncResult.snapshot, sequenceDiagnostic: syncResult.sequenceDiagnostic });
  });
}
