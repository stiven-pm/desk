import type { Hono } from "hono";
import { z } from "zod";
import type { AppEnv, Env } from "../types";
import { apiError, json } from "../lib/http";
import { requireOps } from "../lib/ops-auth";
import {
  getOrgWhatsAppAccount,
  publicWhatsAppStatus,
  upsertWhatsAppCredentials,
} from "../lib/meta-whatsapp/org-whatsapp-store";
import {
  metaCreatePhoneNumber,
  metaLinkExistingPhoneNumber,
  metaRegisterPhone,
  metaRequestVerificationCode,
  metaSubscribeWebhook,
  metaVerifyCode,
} from "../lib/meta-whatsapp/phone-onboarding";

const credentialsSchema = z.object({
  wabaId: z.string().min(1).max(64),
  accessToken: z.string().min(16).max(4096),
  tokenType: z.enum(["temporary", "system_user"]).default("temporary"),
  tokenExpiresAt: z.string().max(40).optional().nullable(),
});

const createPhoneSchema = z
  .object({
    existingPhoneNumberId: z.string().min(1).max(64).optional(),
    displayPhoneNumber: z.string().max(32).optional(),
    cc: z.string().max(4).optional(),
    phoneNumber: z.string().max(20).optional(),
    verifiedName: z.string().max(128).optional(),
  })
  .refine(
    (v) =>
      v.existingPhoneNumberId?.trim() ||
      (v.cc?.trim() && v.phoneNumber?.trim() && v.verifiedName?.trim()),
    { message: "existingPhoneNumberId_or_full_number" },
  );

const requestCodeSchema = z.object({
  codeMethod: z.enum(["SMS", "VOICE"]).optional(),
  language: z.string().max(8).optional(),
});

const verifyCodeSchema = z.object({
  code: z.string().min(4).max(8),
});

const registerSchema = z.object({
  pin: z.string().min(4).max(8),
});

async function ensureOrg(env: Env, orgId: string): Promise<boolean> {
  const row = await env.DB.prepare(`SELECT id FROM orgs WHERE id = ?`)
    .bind(orgId)
    .first();
  return Boolean(row);
}

export function registerOpsWhatsAppRoutes(app: Hono<AppEnv>): void {
  app.get("/v1/ops/orgs/:orgId/whatsapp", async (c) => {
    const auth = await requireOps(c.req.raw, c.env);
    if ("response" in auth) return auth.response;
    const orgId = c.req.param("orgId");
    if (!(await ensureOrg(c.env, orgId))) return apiError("not_found", 404);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    if (!account) return json({ configured: false });
    return json({ configured: true, whatsapp: publicWhatsAppStatus(account) });
  });

  app.put("/v1/ops/orgs/:orgId/whatsapp/credentials", async (c) => {
    const auth = await requireOps(c.req.raw, c.env);
    if ("response" in auth) return auth.response;
    const orgId = c.req.param("orgId");
    if (!(await ensureOrg(c.env, orgId))) return apiError("not_found", 404);
    const parsed = credentialsSchema.safeParse(await c.req.json());
    if (!parsed.success) return apiError("invalid_body", 400);
    const data = parsed.data;
    if (data.tokenType === "temporary" && !data.tokenExpiresAt) {
      return apiError("token_expires_at_required_for_temporary", 400);
    }
    const saved = await upsertWhatsAppCredentials(c.env, orgId, {
      wabaId: data.wabaId,
      accessToken: data.accessToken,
      tokenType: data.tokenType,
      tokenExpiresAt: data.tokenExpiresAt ?? null,
    });
    if (!saved.ok) return apiError(saved.error, 503);
    return json({
      ok: true,
      whatsapp: publicWhatsAppStatus(saved.account),
    });
  });

  app.post("/v1/ops/orgs/:orgId/whatsapp/phone-numbers", async (c) => {
    const auth = await requireOps(c.req.raw, c.env);
    if ("response" in auth) return auth.response;
    const orgId = c.req.param("orgId");
    if (!(await ensureOrg(c.env, orgId))) return apiError("not_found", 404);
    const parsed = createPhoneSchema.safeParse(await c.req.json());
    if (!parsed.success) return apiError("invalid_body", 400);
    const body = parsed.data;
    if (body.existingPhoneNumberId?.trim()) {
      const r = await metaLinkExistingPhoneNumber(c.env, orgId, {
        phoneNumberId: body.existingPhoneNumberId.trim(),
        displayPhoneNumber: body.displayPhoneNumber,
      });
      if (!r.ok) return apiError(r.error, 502);
      const account = await getOrgWhatsAppAccount(c.env, orgId);
      return json({
        ok: true,
        linked: true,
        whatsapp: account ? publicWhatsAppStatus(account) : null,
      });
    }
    const created = await metaCreatePhoneNumber(c.env, orgId, {
      cc: body.cc!,
      phoneNumber: body.phoneNumber!,
      verifiedName: body.verifiedName!,
    });
    if (!created.ok) return apiError(created.error, 502, undefined, created.error);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    return json({
      ok: true,
      phoneNumberId: created.phoneNumberId,
      whatsapp: account ? publicWhatsAppStatus(account) : null,
    });
  });

  app.post("/v1/ops/orgs/:orgId/whatsapp/request-code", async (c) => {
    const auth = await requireOps(c.req.raw, c.env);
    if ("response" in auth) return auth.response;
    const orgId = c.req.param("orgId");
    const parsed = requestCodeSchema.safeParse(
      (await c.req.json().catch(() => ({}))) as object,
    );
    if (!parsed.success) return apiError("invalid_body", 400);
    const r = await metaRequestVerificationCode(c.env, orgId, parsed.data);
    if (!r.ok) return apiError(r.error, 502);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    return json({ ok: true, whatsapp: account ? publicWhatsAppStatus(account) : null });
  });

  app.post("/v1/ops/orgs/:orgId/whatsapp/verify-code", async (c) => {
    const auth = await requireOps(c.req.raw, c.env);
    if ("response" in auth) return auth.response;
    const orgId = c.req.param("orgId");
    const parsed = verifyCodeSchema.safeParse(await c.req.json());
    if (!parsed.success) return apiError("invalid_body", 400);
    const r = await metaVerifyCode(c.env, orgId, parsed.data.code);
    if (!r.ok) return apiError(r.error, 502);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    return json({ ok: true, whatsapp: account ? publicWhatsAppStatus(account) : null });
  });

  app.post("/v1/ops/orgs/:orgId/whatsapp/register", async (c) => {
    const auth = await requireOps(c.req.raw, c.env);
    if ("response" in auth) return auth.response;
    const orgId = c.req.param("orgId");
    const parsed = registerSchema.safeParse(await c.req.json());
    if (!parsed.success) return apiError("invalid_body", 400);
    const r = await metaRegisterPhone(c.env, orgId, parsed.data.pin);
    if (!r.ok) return apiError(r.error, 502);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    return json({ ok: true, whatsapp: account ? publicWhatsAppStatus(account) : null });
  });

  app.post("/v1/ops/orgs/:orgId/whatsapp/subscribe-webhook", async (c) => {
    const auth = await requireOps(c.req.raw, c.env);
    if ("response" in auth) return auth.response;
    const orgId = c.req.param("orgId");
    const r = await metaSubscribeWebhook(c.env, orgId);
    if (!r.ok) return apiError(r.error, 502);
    const account = await getOrgWhatsAppAccount(c.env, orgId);
    return json({ ok: true, whatsapp: account ? publicWhatsAppStatus(account) : null });
  });

  app.patch("/v1/ops/orgs/:orgId/whatsapp/limits", async (c) => {
    const auth = await requireOps(c.req.raw, c.env);
    if ("response" in auth) return auth.response;
    const orgId = c.req.param("orgId");
    if (!(await ensureOrg(c.env, orgId))) return apiError("not_found", 404);
    const body = (await c.req.json()) as {
      monthlyOutboundLimit?: number | null;
      adminPhoneE164?: string | null;
    };
    if (
      body.monthlyOutboundLimit !== undefined &&
      body.monthlyOutboundLimit !== null &&
      (!Number.isFinite(body.monthlyOutboundLimit) ||
        body.monthlyOutboundLimit < 0)
    ) {
      return apiError("invalid_body", 400);
    }
    if (body.monthlyOutboundLimit !== undefined) {
      await c.env.DB.prepare(
        `UPDATE orgs SET monthly_outbound_limit = ? WHERE id = ?`,
      )
        .bind(body.monthlyOutboundLimit, orgId)
        .run();
    }
    if (body.adminPhoneE164 !== undefined) {
      const phone = body.adminPhoneE164?.trim() || null;
      await c.env.DB.prepare(`UPDATE orgs SET admin_phone_e164 = ? WHERE id = ?`)
        .bind(phone, orgId)
        .run();
    }
    return json({ ok: true });
  });

  app.get("/v1/ops/orgs/:orgId/whatsapp/delivery-log", async (c) => {
    const auth = await requireOps(c.req.raw, c.env);
    if ("response" in auth) return auth.response;
    const orgId = c.req.param("orgId");
    const rows = await c.env.DB.prepare(
      `SELECT id, direction, severity, code, summary, created_at
       FROM whatsapp_delivery_log WHERE org_id = ?
       ORDER BY created_at DESC LIMIT 50`,
    )
      .bind(orgId)
      .all();
    return json({ entries: rows.results ?? [] });
  });
}