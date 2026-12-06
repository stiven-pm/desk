import { z } from "zod";
import type { Hono } from "hono";
import {
  buildMarketingGuideContext,
  buildMarketingGuideInstructions,
  DEFAULT_MARKETING_GUIDE_LLM_MODEL,
} from "@chatbot/domain";
import { llmChatWithMessages, resolveChatModel } from "@chatbot/runtime/llm-client";
import type { AppEnv } from "../types";
import { apiError, json } from "../lib/http";
import { clientIp, rateLimitPublic } from "../middleware/rate-limit";

const bodySchema = z.object({
  message: z.string().trim().min(1).max(800),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(1200),
      }),
    )
    .max(8)
    .optional(),
});

export function registerPublicMarketingGuideRoutes(app: Hono<AppEnv>): void {
  app.post("/v1/public/marketing-guide", async (c) => {
    const ip = clientIp(c.req.raw);
    if (await rateLimitPublic(c.env, `mguide:${ip}`, 20, 60)) {
      return apiError("rate_limited", 429);
    }

    let parsed: z.infer<typeof bodySchema>;
    try {
      parsed = bodySchema.parse(await c.req.json());
    } catch {
      return apiError("invalid_body", 400);
    }

    const instructions = buildMarketingGuideInstructions();
    const knowledge = buildMarketingGuideContext();

    const history = (parsed.history ?? []).map((h) => ({
      role: h.role,
      content: h.text,
    }));

    const candidates = [
      c.env.MARKETING_GUIDE_LLM_MODEL?.trim(),
      DEFAULT_MARKETING_GUIDE_LLM_MODEL,
      resolveChatModel(c.env),
    ].filter((m): m is string => Boolean(m?.trim()));
    const models = [...new Set(candidates)];

    const messages = [
      { role: "system" as const, content: instructions },
      { role: "system" as const, content: `BASE DE CONOCIMIENTO:\n${knowledge}` },
      ...history,
      { role: "user" as const, content: parsed.message },
    ];

    let lastReason: "not_configured" | "http_error" | "timeout" | "empty_response" =
      "http_error";
    for (const model of models) {
      const r = await llmChatWithMessages(c.env, {
        model,
        maxTokens: 220,
        messages,
        logContext: { ladderStep: 0 },
      });
      if (r.ok) {
        return json({ reply: r.content.trim() });
      }
      lastReason = r.reason;
    }

    return apiError(lastReason === "not_configured" ? "ai_unavailable" : "ai_error", 503);
  });
}