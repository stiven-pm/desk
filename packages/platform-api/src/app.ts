import { Hono } from "hono";
import type { AppEnv } from "./types";
import { panelCorsMiddleware } from "./middleware/cors";
import { requestIdMiddleware } from "./middleware/request-id";
import { registerAuthRoutes } from "./routes/auth";
import { registerAdminRoutes } from "./routes/admin";
import { registerPublicRoutes } from "./routes/public";
import { registerTenantRoutes } from "./routes/tenant";
import { registerWebhookRoutes } from "./routes/webhooks";
import { registerOpenApiRoutes } from "./routes/openapi";
import { registerOpsRoutes } from "./routes/ops";
import { registerInviteRoutes } from "./routes/invites";
import { registerHumanRoutes } from "./routes/human";
import { registerAdminIntegrationRoutes } from "./routes/admin-integrations";
import { registerAdminCommerceRoutes } from "./routes/admin-commerce";
import { registerAdminDeskIntegrationRoutes } from "./routes/admin-desk-integrations";
import { registerPublicCommerceRoutes } from "./routes/public-commerce";
import { registerPublicChatRoutes } from "./routes/public-chat";
import { registerPublicMarketingGuideRoutes } from "./routes/public-marketing-guide";
import { registerPublicStorefrontRoutes } from "./routes/public-storefront";
import { registerInternalCommerceRoutes } from "./routes/internal-commerce";
import { registerOAuthRoutes } from "./routes/oauth";
import { registerAnalyticsRoutes } from "./routes/analytics";
import { registerCatalogAssetRoutes } from "./routes/catalog-assets";
import { registerAdminSetupAgentRoutes } from "./routes/admin-setup-agent";
import { registerAdminAccountRoutes } from "./routes/admin-account";
import { registerAdminWebRoutes } from "./routes/admin-web";
import { registerAdminWhatsAppRoutes } from "./routes/admin-whatsapp";
import { registerAdminAiSettingsRoutes } from "./routes/admin-ai-settings";
import { registerAdminJcflowSettingsRoutes } from "./routes/admin-jcflow-settings";
import { json } from "./lib/http";
import { activeSubscriptionMiddleware } from "./middleware/active-subscription";
import { opsApiTelemetryMiddleware } from "./middleware/ops-api-telemetry";
import { recordOpsSignal } from "@chatbot/runtime/ops-telemetry";

export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use("*", requestIdMiddleware);
  app.use("*", opsApiTelemetryMiddleware);
  app.use("*", panelCorsMiddleware());
  app.use("*", activeSubscriptionMiddleware);

  app.get("/health", (c) =>
    json({
      status: "ok",
      product: "desk",
      env: c.env.CHATBOT_ENV ?? "production",
    }),
  );

  registerOpenApiRoutes(app);
  registerAuthRoutes(app);
  registerAdminRoutes(app);
  registerAdminWebRoutes(app);
  registerAdminWhatsAppRoutes(app);
  registerAdminAiSettingsRoutes(app);
  registerAdminJcflowSettingsRoutes(app);
  registerAdminAccountRoutes(app);
  registerAdminIntegrationRoutes(app);
  registerAdminCommerceRoutes(app);
  registerAdminDeskIntegrationRoutes(app);
  registerAdminSetupAgentRoutes(app);
  registerOAuthRoutes(app);
  registerAnalyticsRoutes(app);
  registerCatalogAssetRoutes(app);
  registerPublicRoutes(app);
  registerPublicChatRoutes(app);
  registerPublicMarketingGuideRoutes(app);
  registerPublicStorefrontRoutes(app);
  registerPublicCommerceRoutes(app);
  registerInternalCommerceRoutes(app);
  registerTenantRoutes(app);
  registerWebhookRoutes(app);
  registerOpsRoutes(app);
  registerInviteRoutes(app);
  registerHumanRoutes(app);

  app.notFound((c) => c.json({ error: "not_found", code: "not_found" }, 404));

  app.onError((err, c) => {
    const requestId = c.get("requestId") as string | undefined;
    void recordOpsSignal(c.env.DB, {
      severity: "error",
      category: "api",
      code: "unhandled_exception",
      // Keep client and provider data out of Worker logs and Ops telemetry.
      // The request ID can be used to correlate this generic failure safely.
      summary: "Unhandled API exception",
      requestId: requestId ?? null,
      detail: { errorName: err.name },
    });
    return c.json({ error: "request_failed", code: "request_failed", request_id: requestId ?? null }, 500);
  });

  return app;
}
