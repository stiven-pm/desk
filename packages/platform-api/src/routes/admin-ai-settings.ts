import type { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../types";
import { requireAdminRole, requireUser } from "../lib/auth";
import { apiError, json } from "../lib/http";
import { decryptSecret, encryptSecret } from "../lib/crypto";
import { llmChatCompletion } from "@chatbot/runtime/llm-client";

const schema = z.object({
  provider: z.enum(["openai", "anthropic", "gemini", "openai_compatible"]),
  model: z.string().trim().min(1).max(160),
  baseUrl: z.string().trim().url().max(500).refine((value) => {
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase();
      return url.protocol === "https:" && !url.username && !url.password &&
        host !== "localhost" && !host.endsWith(".localhost") && !host.endsWith(".local") &&
        !host.startsWith("127.") && !host.startsWith("10.") && !host.startsWith("192.168.") &&
        !/^172\.(1[6-9]|2\d|3[01])\./.test(host) && host !== "169.254.169.254";
    } catch { return false; }
  }).optional().or(z.literal("")),
  apiKey: z.string().trim().max(4096).optional(),
});

export function registerAdminAiSettingsRoutes(app: Hono<AppEnv>): void {
  app.get("/v1/admin/ai-provider", async (c) => {
    const auth = await requireUser(c.req.raw, c.env);
    if ("response" in auth) return auth.response;
    const row = await c.env.DB.prepare(
      `SELECT provider, model, base_url, api_key_enc FROM org_ai_provider_settings WHERE org_id = ?`,
    ).bind(auth.user.orgId!).first<{
      provider: string; model: string; base_url: string | null; api_key_enc: string;
    }>();
    return json({
      configured: Boolean(row),
      provider: row?.provider ?? "openai",
      model: row?.model ?? "gpt-4o-mini",
      baseUrl: row?.base_url ?? "",
      apiKeySet: Boolean(row?.api_key_enc),
    });
  });

  app.post("/v1/admin/ai-provider/test", async (c) => {
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin", "developer"]);
    if ("response" in auth) return auth.response;
    const row = await c.env.DB.prepare(
      `SELECT provider, model, base_url, api_key_enc FROM org_ai_provider_settings WHERE org_id = ?`,
    ).bind(auth.user.orgId!).first<{
      provider: "openai" | "anthropic" | "gemini" | "openai_compatible";
      model: string; base_url: string | null; api_key_enc: string;
    }>();
    if (!row) return apiError("ai_provider_not_configured", 409);
    const apiKey = await decryptSecret(row.api_key_enc, c.env.ENCRYPTION_KEY ?? "");
    if (!apiKey) return apiError("ai_provider_key_unavailable", 503);
    const result = await llmChatCompletion({
      ...c.env,
      AI: undefined,
      LLM_PROVIDER: row.provider,
      LLM_API_KEY: apiKey,
      LLM_BASE_URL: row.base_url ?? undefined,
      LLM_CHAT_MODEL: row.model,
    }, { system: "Responde únicamente OK.", user: "Prueba de conexión.", maxTokens: 16 });
    if (!result.ok) return apiError(`ai_provider_${result.reason}`, 502);
    return json({ ok: true, model: row.model, provider: row.provider });
  });

  app.put("/v1/admin/ai-provider", async (c) => {
    const auth = await requireAdminRole(c.req.raw, c.env, ["owner", "admin", "developer"]);
    if ("response" in auth) return auth.response;
    const parsed = schema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return apiError("invalid_body", 400);
    const encKey = c.env.ENCRYPTION_KEY;
    if (!encKey) return apiError("encryption_not_configured", 503);
    const current = await c.env.DB.prepare(
      `SELECT api_key_enc FROM org_ai_provider_settings WHERE org_id = ?`,
    ).bind(auth.user.orgId!).first<{ api_key_enc: string }>();
    const apiKey = parsed.data.apiKey || (current?.api_key_enc
      ? await decryptSecret(current.api_key_enc, encKey)
      : null);
    if (!apiKey) return apiError("ai_api_key_required", 400);
    const encrypted = await encryptSecret(apiKey, encKey);
    await c.env.DB.prepare(
      `INSERT INTO org_ai_provider_settings (org_id, provider, model, base_url, api_key_enc)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(org_id) DO UPDATE SET provider=excluded.provider, model=excluded.model,
       base_url=excluded.base_url, api_key_enc=excluded.api_key_enc, updated_at=datetime('now')`,
    ).bind(auth.user.orgId!, parsed.data.provider, parsed.data.model,
      parsed.data.baseUrl || null, encrypted).run();
    return json({ ok: true, apiKeySet: true });
  });
}
