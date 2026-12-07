import type { MemberCapability } from "@chatbot/domain";
import type { ConversationDO } from "@chatbot/runtime";

export type AuthScope = "tenant" | "ops";

export interface SessionUser {
  id: string;
  email: string;
  scope: AuthScope;
  orgId?: string;
  role?: string;
  capabilities?: MemberCapability[];
}

export type TenantUser = SessionUser & {
  scope: "tenant";
  orgId: string;
  role: string;
  capabilities?: MemberCapability[];
};

export interface OpsUser {
  id: string;
  email: string;
  scope: "ops";
  role: "platform_admin";
}

export interface Env {
  DB: D1Database;
  TENANT_CACHE: KVNamespace;
  SOURCES: R2Bucket;
  INGEST_QUEUE: Queue;
  WA_INBOUND_QUEUE?: Queue;
  WA_FLUSH_QUEUE?: Queue;
  VECTORIZE: VectorizeIndex;
  ANALYTICS: AnalyticsEngineDataset;
  CONVERSATION: DurableObjectNamespace<ConversationDO>;
  AI: Ai;
  JWT_SECRET: string;
  CREEM_API_KEY?: string;
  CREEM_WEBHOOK_SECRET?: string;
  CREEM_API_BASE_URL?: string;
  CREEM_PRODUCT_STARTER?: string;
  CREEM_PRODUCT_GROWTH?: string;
  CREEM_PRODUCT_BUSINESS?: string;
  CREEM_PRODUCT_CREDITS_25?: string;
  CREEM_PRODUCT_CREDITS_50?: string;
  CREEM_PRODUCT_CREDITS_100?: string;
  CREEM_PRODUCT_INVOICE_DOCS_50?: string;
  CREEM_PRODUCT_INVOICE_DOCS_200?: string;
  CREEM_PRODUCT_INVOICE_DOCS_1000?: string;
  CREEM_PRODUCT_INVOICE_DOCS_5000?: string;
  ENCRYPTION_KEY?: string;
  ASSETS?: Fetcher;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  HUBSPOT_OAUTH_CLIENT_ID?: string;
  HUBSPOT_OAUTH_CLIENT_SECRET?: string;
  SHOPIFY_OAUTH_CLIENT_ID?: string;
  SHOPIFY_OAUTH_CLIENT_SECRET?: string;
  CHATBOT_ENV?: string;
  APP_URL?: string;
  OPS_APP_URL?: string;
  PLATFORM_API_URL?: string;
  SIGNUPS_OPEN?: string;
  WORKERS_AI_CHAT_MODEL?: string;
  WORKERS_AI_EMBEDDING_MODEL?: string;
  /** Opcional: override de modelo en /v1/public/marketing-guide; default = WORKERS_AI_CHAT_MODEL. */
  MARKETING_GUIDE_LLM_MODEL?: string;
  LLM_CHAT_MODEL?: string;
  LLM_EMBEDDING_MODEL?: string;
  LLM_REQUEST_TIMEOUT_MS?: string;
  LLM_STREAM_ENABLED?: string;
  EMBEDDING_DIMENSIONS?: string;
  OPS_BOOTSTRAP_ADMIN_EMAILS?: string;
  OPS_BOOTSTRAP_PASSWORD?: string;
  DESK_FROM_EMAIL?: string;
  /** Inbox for new-customer activation alerts (default contact@rekov.co). */
  DESK_ONBOARDING_NOTIFY_EMAIL?: string;
  EMAIL?: SendEmail;
  /** When true, skip email OTP step after password (dev/test only). */
  LOGIN_OTP_SKIP?: string;
  /** Comma-separated emails that skip OTP (e.g. Meta App Review test user). */
  LOGIN_OTP_BYPASS_EMAILS?: string;
  TURNSTILE_SECRET_KEY?: string;
  TURNSTILE_SITE_KEY?: string;
  /** URL opcional de consola shell Enterprise (Moltworker / Computer). */
  ENTERPRISE_SHELL_BASE_URL?: string;
  HARNESS_SETUP_VERIFY?: string;
  HARNESS_COMPACT_HISTORY?: string;
  AGENT_FLOW_TOOLS?: string;
  AGENT_DRIVEN_WIZARD?: string;
  INTEGRATION_CODE_MODE?: string;
  LOADER?: import("@chatbot/runtime").WorkerLoaderBinding;
  DESK_CODEMODE?: {
    get(options: { props: { botId: string } }): import("@chatbot/runtime").DeskCodemodeRpc;
  };
  CF_ACCOUNT_ID?: string;
  /** API token with Account → Billing → Read (Billable Usage API). */
  CF_BILLING_API_TOKEN?: string;
  META_APP_ID?: string;
  META_APP_SECRET?: string;
  META_GRAPH_VERSION?: string;
  META_WEBHOOK_VERIFY_TOKEN?: string;
  WHATSAPP_EMBEDDED_CONFIG_ID?: string;
  WHATSAPP_CONNECT_ENABLED?: string;
  /** 1 → inbound de teléfonos operador usa modo admin WA (ver PRD whatsapp-operator-dual-mode). */
  WHATSAPP_OPERATOR_MODE?: string;
  /** Ms de espera para agrupar ráfagas visitante; 0 desactiva. Default 2500. */
  WHATSAPP_DEBOUNCE_MS?: string;
  WA_MEDIA_MAX_FETCH_BYTES?: string;
  /** off | errors | all — console → Observability; prod usar 0/off. */
  DESK_CONSOLE_LOG?: string;
  /** 1 → trace + intentos LLM a D1 (ops), sin volcar a Workers Logs. */
  DESK_DEBUG_D1?: string;
}

export interface ApiKeyAuth {
  orgId: string;
  botId: string | null;
  kind: "publishable" | "secret";
  keyId: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { requestId: string; orgId?: string };
};
