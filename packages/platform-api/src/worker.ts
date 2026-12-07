import { createApp } from "./app";
import type { Env } from "./types";
import { ConversationDO, DeskCodemodeHost } from "@chatbot/runtime";
import { processIngestJob, type IngestQueueMessage } from "./lib/ingest";
import { periodStartIso } from "./lib/http";
import { purgeExpiredConversations } from "./lib/log-purge";
import { closeIdleAutomatedConversations, warnIdleWhatsAppConversations } from "./lib/public-conversation";
import { proxyPublicConversationWebSocket } from "./lib/public-websocket";
import { processEnterpriseShellQueue } from "./lib/enterprise-shell-worker";
import { syncBuiltinIntegrationTemplates } from "./lib/builtin-integrations";
import {
  flushQueuedVisitorMessage,
  processMetaWhatsAppWebhook,
} from "./lib/meta-whatsapp/whatsapp-inbound-processor";
import type { DebouncedVisitorState } from "./lib/meta-whatsapp/wa-visitor-debounce";
import { recordOpsSignal } from "@chatbot/runtime/ops-telemetry";

export { ConversationDO, DeskCodemodeHost };

const app = createApp();

let builtinIntegrationsSync: Promise<void> | null = null;

function ensureBuiltinIntegrations(env: Env): Promise<void> {
  if (!builtinIntegrationsSync) {
    builtinIntegrationsSync = syncBuiltinIntegrationTemplates(env).catch(
      (err) => {
        builtinIntegrationsSync = null;
        throw err;
      },
    );
  }
  return builtinIntegrationsSync;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (
      url.pathname.startsWith("/v1/public/ws/") &&
      request.headers.get("Upgrade")?.toLowerCase() === "websocket"
    ) {
      return proxyPublicConversationWebSocket(request, env);
    }
    await ensureBuiltinIntegrations(env).catch((err) => {
      console.error(
        JSON.stringify({
          event: "builtin_integrations_sync_failed",
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    });
    return app.fetch(request, env, ctx);
  },

  async queue(
    batch: MessageBatch<IngestQueueMessage | { kind: "meta_whatsapp_webhook"; raw: string }>,
    env: Env,
  ): Promise<void> {
    for (const msg of batch.messages) {
      try {
        const isWhatsAppInboundQueue = batch.queue.includes("wa-inbound");
        const isWhatsAppFlushQueue = batch.queue.includes("wa-flush");
        if (isWhatsAppInboundQueue || isWhatsAppFlushQueue) {
          const body = msg.body as {
            kind?: string;
            raw?: string;
            state?: DebouncedVisitorState;
          };
          if (body.kind === "meta_whatsapp_webhook" && body.raw) {
            await processMetaWhatsAppWebhook(env, body.raw, { queueStaging: true });
          } else if (body.kind === "wa_debounce_flush" && body.state) {
            await flushQueuedVisitorMessage(env, body.state);
          } else {
            throw new Error("invalid_wa_webhook_queue_message");
          }
        } else {
          await processIngestJob(env, msg.body as IngestQueueMessage);
        }
        msg.ack();
      } catch (e) {
        if (batch.queue.includes("wa-inbound") || batch.queue.includes("wa-flush")) {
          await recordOpsSignal(env.DB, {
            severity: "error",
            category: "integration",
            code: "wa_queue_processing_failed",
            summary: "Falló un lote entrante de WhatsApp; se reintentará.",
          });
        } else {
          console.error("ingest_failed", e);
        }
        msg.retry();
      }
    }
  },

  async scheduled(event: ScheduledEvent, env: Env): Promise<void> {
    if (event.cron === "*/1 * * * *") {
      const warned = await warnIdleWhatsAppConversations(env);
      if (warned.sent > 0) {
        console.log(JSON.stringify({ event: "visitor_idle_warning", count: warned.sent }));
      }
    }
    if (event.cron === "0 * * * *") {
      const { syncJcflowPendingInvoices } = await import("./lib/jcflow-invoice");
      const jcflowUpdated = await syncJcflowPendingInvoices(env);
      if (jcflowUpdated > 0) {
        console.log(JSON.stringify({ event: "jcflow_invoice_status_synced", count: jcflowUpdated }));
      }
      const shellJobs = await processEnterpriseShellQueue(env);
      if (shellJobs > 0) {
        console.log(JSON.stringify({ event: "enterprise_shell_ready", count: shellJobs }));
      }
      const idleClosed = await closeIdleAutomatedConversations(env);
      if (idleClosed.closed > 0) {
        console.log(JSON.stringify({ event: "visitor_idle_close", ...idleClosed }));
      }
      const { purgeDueOrgDeletions } = await import("./lib/account-deletion");
      const deletedOrgs = await purgeDueOrgDeletions(env);
      if (deletedOrgs > 0) {
        console.log(JSON.stringify({ event: "org_deletion_purge", count: deletedOrgs }));
      }
    }
    if (event.cron === "0 3 * * *") {
      const period = periodStartIso();
      await env.DB.prepare(
        `UPDATE usage_counters SET ai_credits_used = 0, messages_count = 0, setup_credits_used = 0, rag_meter_credits = 0, period_start = ?, updated_at = datetime('now')
         WHERE period_start != ?`,
      )
        .bind(period, period)
        .run();
      await env.DB.prepare(
        `DELETE FROM idempotency_keys WHERE expires_at < datetime('now')`,
      ).run();
      await env.DB.prepare(
        `DELETE FROM oauth_states WHERE expires_at < datetime('now')`,
      ).run();
      const purged = await purgeExpiredConversations(env.DB, env.CONVERSATION);
      console.log(JSON.stringify({ event: "log_purge", ...purged }));
      const { purgeOpsTelemetry } = await import("@chatbot/runtime/ops-telemetry");
      const telemetryPurge = await purgeOpsTelemetry(env.DB);
      console.log(JSON.stringify({ event: "ops_telemetry_purge", ...telemetryPurge }));
      const { syncCloudflareBillingCache } = await import("./lib/cloudflare-billing");
      const billing = await syncCloudflareBillingCache(env).catch((err) => {
        console.error(
          JSON.stringify({
            event: "cf_billing_sync_failed",
            message: err instanceof Error ? err.message : String(err),
          }),
        );
        return null;
      });
      if (billing) {
        console.log(
          JSON.stringify({
            event: "cf_billing_sync",
            totalUsd: billing.totalUsd,
            error: billing.fetchError,
          }),
        );
      }
    }
  },
};
