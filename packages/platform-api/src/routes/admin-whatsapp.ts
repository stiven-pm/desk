import type { Hono } from "hono";
import { z } from "zod";
import type { AppEnv, Env } from "../types";
import { apiError, json } from "../lib/http";
import { requireAdminRole } from "../lib/auth";
import {
  completeEmbeddedSignup,
  whatsAppConnectEnabled,
} from "../lib/meta-whatsapp/embedded-signup";
import { disconnectOrgWhatsApp } from "../lib/meta-whatsapp/disconnect";
import {
  getOrgWhatsAppAccount,
  publicWhatsAppStatus,
} from "../lib/meta-whatsapp/org-whatsapp-store";
import {
  listOperatorPhones,
  setOperatorPhones,
} from "../lib/meta-whatsapp/wa-operator-store";
import { whatsAppOperatorModeEnabled } from "../lib/meta-whatsapp/operator-mode";
import {
  buildMetaTemplateComponentsFromForm,
  createMetaMessageTemplate,
  deleteMetaMessageTemplate,
  listLocalWhatsAppTemplates,
  parseTemplateDisplayParts,
  syncMetaTemplatesFromGraph,
  templateBodyPreviewFromJson,
} from "../lib/meta-whatsapp/meta-templates";
import { metaSendWhatsAppTemplate } from "../lib/meta-whatsapp/send-template";
import {
  pushDeskProductToMetaCatalog,
  syncPendingDeskProductsToMeta,
} from "../lib/meta-whatsapp/meta-product-sync";
import {
  getLinkedMetaCatalogs,
  getOrgMetaCatalogId,
  linkMetaCatalogToWaba,
} from "../lib/meta-whatsapp/meta-catalog";

const operatorsSchema = z.object({
  phones: z.array(z.string().min(8).max(24)).max(10),
});

const catalogSchema = z.object({
  catalogId: z.string().min(1).max(32),
});

const templateCategorySchema = z.enum([
  "UTILITY",
  "MARKETING",
  "AUTHENTICATION",
]);

const createTemplateSchema = z.object({
  name: z.string().min(1).max(120),
  language: z.string().min(2).max(12),
  category: templateCategorySchema,
  allowCategoryChange: z.boolean().optional(),
  bodyText: z.string().min(1).max(1024),
  headerText: z.string().max(60).optional(),
  footerText: z.string().max(60).optional(),
  quickReplyLabel: z.string().max(25).optional(),
});

const sendTemplateTestSchema = z.object({
  name: z.string().min(1).max(120),
  language: z.string().min(2).max(12),
  to: z.string().min(8).max(24),
  bodyParameters: z.array(z.string().max(1000)).max(10).optional(),
});

const syncProductSchema = z.object({
  productId: z.string().min(1).max(64),
});

function countTemplateVariables(body: string | null | undefined): number {
  if (!body?.trim()) return 0;
  let max = 0;
  const re = /\{\{(\d+)\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max;
}

async function requireConnectedWhatsApp(env: Env, orgId: string) {
  const account = await getOrgWhatsAppAccount(env, orgId);
  if (!account || account.status !== "connected") {
    return { account: null, error: "whatsapp_not_connected" as const };
  }
  return { account, error: null };
}

const completeSchema = z.object({
  code: z.string().min(1).max(2048),
  wabaId: z.string().min(1).max(64),
  phoneNumberId: z.string().min(1).max(64),
});

export function registerAdminWhatsAppRoutes(app: Hono<AppEnv>): void {
  app.get("/v1/admin/whatsapp", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    if (!account) return json({ configured: false });
    const metaCatalogId = account.meta_catalog_id?.trim() || null;
    return json({
      configured: true,
      whatsapp: { ...publicWhatsAppStatus(account), metaCatalogId },
    });
  });

  app.post("/v1/admin/whatsapp/embedded-signup/complete", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const parsed = completeSchema.safeParse(await c.req.json());
    if (!parsed.success) return apiError("invalid_body", 400);
    const result = await completeEmbeddedSignup(c.env, orgId, parsed.data);
    if (!result.ok) return apiError(result.error, 502);
    return json({ ok: true, whatsapp: result.whatsapp });
  });

  app.get("/v1/admin/whatsapp/operators", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const phones = await listOperatorPhones(c.env, orgId);
    return json({
      enabled: whatsAppOperatorModeEnabled(c.env),
      phones,
    });
  });

  app.patch("/v1/admin/whatsapp/operators", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const parsed = operatorsSchema.safeParse(await c.req.json());
    if (!parsed.success) return apiError("invalid_body", 400);
    const result = await setOperatorPhones(c.env, orgId, parsed.data.phones);
    if (!result.ok) return apiError(result.error, 400);
    return json({ ok: true, phones: result.phones });
  });

  app.get("/v1/admin/whatsapp/templates", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    if (!account) return json({ templates: [] });
    const templates = await listLocalWhatsAppTemplates(c.env, orgId);
    return json({
      templates: templates.map((t) => {
        const parts = parseTemplateDisplayParts(t.components_json);
        return {
          name: t.template_name,
          language: t.language,
          status: t.status,
          category: t.category,
          syncedAt: t.synced_at,
          bodyPreview: parts.bodyText ?? templateBodyPreviewFromJson(t.components_json),
          headerText: parts.headerText,
          footerText: parts.footerText,
          quickReplyLabels: parts.quickReplyLabels,
          variableSlots: countTemplateVariables(
            parts.bodyText ?? templateBodyPreviewFromJson(t.components_json),
          ),
        };
      }),
    });
  });

  app.post("/v1/admin/whatsapp/templates", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const parsed = createTemplateSchema.safeParse(await c.req.json());
    if (!parsed.success) return apiError("invalid_body", 400);
    const conn = await requireConnectedWhatsApp(c.env, orgId);
    if (!conn.account) return apiError(conn.error, 400);

    const components = buildMetaTemplateComponentsFromForm({
      bodyText: parsed.data.bodyText,
      headerText: parsed.data.headerText,
      footerText: parsed.data.footerText,
      quickReplyLabel: parsed.data.quickReplyLabel,
    });

    const created = await createMetaMessageTemplate(c.env, orgId, conn.account, {
      name: parsed.data.name,
      language: parsed.data.language,
      category: parsed.data.category,
      components,
      allowCategoryChange: parsed.data.allowCategoryChange,
    });
    if (!created.ok) return apiError(created.error, 502);
    return json({
      ok: true,
      id: created.id,
      status: created.status,
      category: created.category,
    });
  });

  app.post("/v1/admin/whatsapp/templates/test", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const parsed = sendTemplateTestSchema.safeParse(await c.req.json());
    if (!parsed.success) return apiError("invalid_body", 400);
    const conn = await requireConnectedWhatsApp(c.env, orgId);
    if (!conn.account) return apiError(conn.error, 400);

    const sent = await metaSendWhatsAppTemplate(c.env, conn.account, parsed.data.to, {
      name: parsed.data.name,
      language: parsed.data.language,
      bodyParameters: parsed.data.bodyParameters,
    });
    if (!sent.ok) return apiError(sent.error, 502);
    return json({ ok: true, messageId: sent.messageId });
  });

  app.delete("/v1/admin/whatsapp/templates", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const parsed = z
      .object({
        name: z.string().min(1).max(120),
        language: z.string().max(12).optional(),
      })
      .safeParse(await c.req.json());
    if (!parsed.success) return apiError("invalid_body", 400);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    if (!account || account.status !== "connected") {
      return apiError("whatsapp_not_connected", 400);
    }
    const deleted = await deleteMetaMessageTemplate(c.env, orgId, account, {
      name: parsed.data.name,
      language: parsed.data.language,
    });
    if (!deleted.ok) return apiError(deleted.error, 502);
    return json({ ok: true });
  });

  app.post("/v1/admin/whatsapp/templates/sync", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    if (!account || account.status !== "connected") {
      return apiError("whatsapp_not_connected", 400);
    }
    const synced = await syncMetaTemplatesFromGraph(c.env, orgId, account);
    if (!synced.ok) return apiError(synced.error, 502);
    return json({ ok: true, synced: synced.synced, templates: synced.templates });
  });

  app.get("/v1/admin/whatsapp/meta-catalog", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    if (!account) return json({ linked: false, catalogId: null });
    const stored = await getOrgMetaCatalogId(c.env, orgId);
    const graph = await getLinkedMetaCatalogs(c.env, account);
    if (!graph.ok) {
      return json({ linked: Boolean(stored), catalogId: stored, error: graph.error });
    }
    return json({
      linked: Boolean(stored) || graph.catalogs.length > 0,
      catalogId: stored ?? graph.storedCatalogId,
      catalogs: graph.catalogs,
    });
  });

  app.patch("/v1/admin/whatsapp/meta-catalog", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const parsed = catalogSchema.safeParse(await c.req.json());
    if (!parsed.success) return apiError("invalid_body", 400);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    if (!account || account.status !== "connected") {
      return apiError("whatsapp_not_connected", 400);
    }
    const linked = await linkMetaCatalogToWaba(
      c.env,
      orgId,
      account,
      parsed.data.catalogId,
    );
    if (!linked.ok) return apiError(linked.error, 502);
    return json({ ok: true, catalogId: parsed.data.catalogId.replace(/\D/g, "") });
  });

  app.post("/v1/admin/whatsapp/meta-catalog/sync", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const conn = await requireConnectedWhatsApp(c.env, orgId);
    if (!conn.account) return apiError(conn.error, 400);
    const batch = await syncPendingDeskProductsToMeta(c.env, orgId, conn.account, 50);
    if (!batch.ok) return apiError(batch.error, 502);
    return json(batch);
  });

  app.post("/v1/admin/whatsapp/meta-catalog/sync-product", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const parsed = syncProductSchema.safeParse(await c.req.json());
    if (!parsed.success) return apiError("invalid_body", 400);
    const conn = await requireConnectedWhatsApp(c.env, orgId);
    if (!conn.account) return apiError(conn.error, 400);
    const pushed = await pushDeskProductToMetaCatalog(
      c.env,
      orgId,
      conn.account,
      parsed.data.productId,
    );
    if (!pushed.ok) return apiError(pushed.error, 502);
    return json({ ok: true, retailerId: pushed.retailerId });
  });

  app.post("/v1/admin/whatsapp/disconnect", async (c) => {
    if (!whatsAppConnectEnabled(c.env)) return apiError("feature_disabled", 404);
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin"]);
    if ("response" in auth) return auth.response;
    const orgId = auth.user.orgId;
    if (!orgId) return apiError("org_required", 403);
    const result = await disconnectOrgWhatsApp(c.env, orgId);
    if (!result.ok) return apiError(result.error, 404);
    return json({
      ok: true,
      configured: false,
      metaUnsubscribed: result.metaUnsubscribed,
    });
  });
}
