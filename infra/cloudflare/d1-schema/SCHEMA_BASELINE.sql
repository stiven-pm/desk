-- Consolidated Desk D1 schema snapshot for provisioning a new database.
-- Generated from the numbered migrations in infra/cloudflare/d1/.
-- Do not apply to an existing database; use Wrangler migrations to preserve data.

CREATE TABLE api_keys (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT REFERENCES bots(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('publishable', 'secret')),
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  label TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT
, token_plain TEXT);

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id TEXT,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  meta_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE bot_allowed_origins (
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  origin TEXT NOT NULL,
  PRIMARY KEY (bot_id, origin)
);

CREATE TABLE bot_connectors (
  id TEXT PRIMARY KEY,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  connector_key TEXT NOT NULL,
  config_enc TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'idle',
  last_error TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (bot_id, connector_key)
);

CREATE TABLE bot_conversation_flows (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  flow_name TEXT NOT NULL,
  trigger_keywords TEXT NOT NULL,
  initial_message TEXT NOT NULL,
  steps_json TEXT NOT NULL,
  completion_message TEXT,
  cancel_keywords TEXT NOT NULL DEFAULT 'cancelar,stop,salir',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (org_id, flow_name)
);

CREATE TABLE bot_http_tools (
  id TEXT PRIMARY KEY,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL DEFAULT 'GET',
  path TEXT NOT NULL,
  base_url TEXT NOT NULL DEFAULT '',
  auth_type TEXT NOT NULL DEFAULT 'none',
  auth_header_name TEXT,
  auth_secret_enc TEXT,
  parameters_json TEXT NOT NULL DEFAULT '[]',
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'openapi')),
  openapi_config_id TEXT REFERENCES bot_openapi_configs(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), headers_json TEXT,
  UNIQUE (bot_id, name)
);

CREATE TABLE bot_keyword_rules (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  keywords TEXT NOT NULL,
  match_type TEXT NOT NULL DEFAULT 'contains' CHECK (
    match_type IN ('exact', 'contains', 'starts_with', 'regex')
  ),
  case_sensitive INTEGER NOT NULL DEFAULT 0,
  response_type TEXT NOT NULL DEFAULT 'text' CHECK (
    response_type IN ('text', 'template', 'media', 'flow')
  ),
  response_payload TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 10,
  enabled INTEGER NOT NULL DEFAULT 1,
  active_from TEXT,
  active_until TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE bot_mcp_servers (
  id TEXT PRIMARY KEY,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  server_url TEXT NOT NULL,
  headers_enc TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (bot_id, name)
);

CREATE TABLE bot_mcp_tool_catalog (
  id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL REFERENCES bot_mcp_servers(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  tool_name TEXT NOT NULL,
  description_short TEXT NOT NULL DEFAULT '',
  input_schema_json TEXT NOT NULL DEFAULT '{}',
  synced_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (server_id, tool_name)
);

CREATE TABLE bot_openapi_configs (
  id TEXT PRIMARY KEY,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  base_url TEXT NOT NULL,
  spec_json TEXT NOT NULL,
  auth_type TEXT NOT NULL DEFAULT 'none' CHECK (auth_type IN ('none', 'bearer', 'header')),
  auth_header_name TEXT,
  auth_secret_enc TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE bot_setup_credential_requests (
  id TEXT PRIMARY KEY,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT '',
  apply_kind TEXT NOT NULL CHECK (apply_kind IN ('connector', 'openapi', 'http_tool')),
  apply_json TEXT NOT NULL,
  fields_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'fulfilled', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  fulfilled_at TEXT
);

CREATE TABLE bot_setup_sessions (
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  rolling_summary TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (bot_id, user_id)
);

CREATE TABLE bot_skills (
  id TEXT PRIMARY KEY,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  body_md TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (bot_id, slug)
);

CREATE TABLE bots (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  system_prompt TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT 'gpt-4o-mini',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
, theme_css_url TEXT, host_components_json TEXT, welcome_message TEXT, closing_message TEXT, idle_reply_message TEXT);

CREATE TABLE catalog_import_drafts (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT REFERENCES bots(id) ON DELETE SET NULL,
  source_id TEXT,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_review',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE commerce_events (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  bot_id TEXT,
  conversation_id TEXT,
  name TEXT NOT NULL,
  meta_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE commerce_payment_webhook_events (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  external_event_id TEXT NOT NULL,
  order_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(org_id, provider, external_event_id)
);

CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  visitor_id TEXT,
  phase TEXT NOT NULL DEFAULT 'automated',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
, visitor_dial_code TEXT, visitor_phone TEXT);

CREATE TABLE human_queue (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
, summary TEXT);

CREATE TABLE idempotency_keys (
  key TEXT NOT NULL,
  org_id TEXT NOT NULL,
  response_hash TEXT,
  status_code INTEGER,
  body TEXT,
  expires_at TEXT NOT NULL,
  PRIMARY KEY (org_id, key)
);

CREATE TABLE ingest_jobs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (org_id, idempotency_key)
);

CREATE TABLE integration_definitions (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('payment', 'commerce', 'api', 'other')),
  description TEXT,
  fields_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
, version INTEGER NOT NULL DEFAULT 1, connector_json TEXT NOT NULL DEFAULT '{}', payment_profile_json TEXT, test_operation_id TEXT);

CREATE TABLE integration_logs (
  id TEXT PRIMARY KEY,
  instance_id TEXT NOT NULL REFERENCES org_integration_instances(id) ON DELETE CASCADE,
  capability TEXT NOT NULL,
  status_code INTEGER,
  ok INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER,
  error_code TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE integration_operations (
  id TEXT PRIMARY KEY,
  definition_id TEXT NOT NULL REFERENCES integration_definitions(id) ON DELETE CASCADE,
  definition_version INTEGER NOT NULL DEFAULT 1,
  capability TEXT NOT NULL,
  slug TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'GET',
  path_template TEXT NOT NULL,
  body_template TEXT,
  query_template_json TEXT NOT NULL DEFAULT '{}',
  response_map_json TEXT NOT NULL DEFAULT '{}',
  expose_to_ai INTEGER NOT NULL DEFAULT 0,
  side_effect TEXT NOT NULL DEFAULT 'read' CHECK (side_effect IN ('read', 'write')),
  test_args_json TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), params_json TEXT NOT NULL DEFAULT '[]', request_json TEXT, response_json TEXT, tool_name TEXT, description TEXT, requires_confirm INTEGER NOT NULL DEFAULT 0, auth_mode TEXT NOT NULL DEFAULT 'inherit', auth_field_key TEXT,
  UNIQUE (definition_id, definition_version, slug)
);

CREATE TABLE login_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE magic_catalog_tokens (
  token TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_by_phone TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE magic_login_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE member_invites (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'agent', 'developer', 'viewer')),
  token_hash TEXT NOT NULL UNIQUE,
  invited_by_user_id TEXT REFERENCES users(id),
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
, capabilities_json TEXT);

CREATE TABLE memberships (
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'owner', capabilities_json TEXT,
  PRIMARY KEY (org_id, user_id)
);

CREATE TABLE oauth_states (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  connector_key TEXT NOT NULL,
  return_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE TABLE ops_cf_billing_cache (
  cache_key TEXT PRIMARY KEY,
  fetched_at TEXT NOT NULL,
  period_from TEXT NOT NULL,
  period_to TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  total_usd REAL NOT NULL,
  by_family_json TEXT NOT NULL DEFAULT '{}',
  rows_json TEXT NOT NULL DEFAULT '[]',
  fetch_error TEXT
);

CREATE TABLE ops_signal_events (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  severity TEXT NOT NULL CHECK (severity IN ('error', 'warn', 'info')),
  category TEXT NOT NULL,
  code TEXT NOT NULL,
  org_id TEXT REFERENCES orgs(id) ON DELETE SET NULL,
  bot_id TEXT,
  conversation_id TEXT,
  request_id TEXT,
  duration_ms INTEGER,
  credits INTEGER,
  summary TEXT NOT NULL DEFAULT '',
  detail_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE ops_visitor_turns (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT,
  duration_ms INTEGER NOT NULL,
  credits_metered INTEGER NOT NULL,
  llm_rounds INTEGER NOT NULL DEFAULT 1,
  degraded INTEGER NOT NULL DEFAULT 0,
  error_code TEXT
);

CREATE TABLE org_commerce_config (
  org_id TEXT PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'order_only',
  manifest_json TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
, payment_webhook_token TEXT);

CREATE TABLE org_enterprise_shell_jobs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT REFERENCES bots(id) ON DELETE SET NULL,
  created_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'done', 'failed', 'cancelled')),
  summary TEXT NOT NULL,
  instructions_md TEXT NOT NULL DEFAULT '',
  result_text TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE org_event_webhooks (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  secret_enc TEXT,
  events_json TEXT NOT NULL DEFAULT '["conversation.handoff"]',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE org_integration_instances (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  definition_id TEXT NOT NULL REFERENCES integration_definitions(id),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'connected', 'error')),
  values_enc TEXT,
  last_error TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')), pinned_version INTEGER NOT NULL DEFAULT 1, operation_overrides_json TEXT,
  UNIQUE (org_id, definition_id)
);

CREATE TABLE "org_payment_providers" (
  org_id TEXT PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('declarative')),
  status TEXT NOT NULL DEFAULT 'pending_setup'
    CHECK (status IN ('pending_setup', 'active', 'error')),
  credentials_enc TEXT,
  last_verified_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE org_wallets (
  org_id TEXT PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  balance_credits INTEGER NOT NULL DEFAULT 0,
  lifetime_purchased_credits INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE org_whatsapp_accounts (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL UNIQUE REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT REFERENCES bots(id) ON DELETE SET NULL,
  waba_id TEXT NOT NULL,
  phone_number_id TEXT UNIQUE,
  display_phone_number TEXT,
  verified_name TEXT,
  access_token_enc TEXT NOT NULL,
  token_type TEXT NOT NULL DEFAULT 'temporary' CHECK (token_type IN ('temporary', 'system_user')),
  token_expires_at TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'awaiting_otp', 'awaiting_register', 'connected', 'error', 'disconnected')
  ),
  onboarding_step TEXT NOT NULL DEFAULT 'credentials',
  last_error TEXT,
  webhook_subscribed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
, meta_catalog_id TEXT);

CREATE TABLE org_whatsapp_operators (
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  phone_e164 TEXT NOT NULL,
  verified_at TEXT,
  label TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (org_id, phone_e164)
);

CREATE TABLE org_whatsapp_templates (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  waba_id TEXT NOT NULL,
  template_name TEXT NOT NULL,
  language TEXT NOT NULL,
  status TEXT NOT NULL,
  category TEXT,
  components_json TEXT,
  synced_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (org_id, template_name, language)
);

CREATE TABLE orgs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  plan_slug TEXT NOT NULL DEFAULT 'starter',
  status TEXT NOT NULL DEFAULT 'pending',
  creem_customer_id TEXT,
  creem_subscription_id TEXT,
  period_start TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
, commerce_payload_keys_json TEXT, handoff_dial_code TEXT, handoff_phone TEXT, deletion_scheduled_at TEXT, timezone TEXT NOT NULL DEFAULT 'America/Bogota', trial_ends_at TEXT, admin_phone_e164 TEXT, monthly_outbound_limit INTEGER, payment_config_json TEXT);

CREATE TABLE payment_attempts (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  order_id TEXT REFERENCES sales_orders(id) ON DELETE SET NULL,
  conversation_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  checkout_url TEXT,
  provider TEXT,
  external_ref TEXT,
  return_payload_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE pending_payments (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  creem_checkout_id TEXT NOT NULL UNIQUE,
  plan_slug TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
, reference TEXT, payment_kind TEXT NOT NULL DEFAULT 'subscription', wallet_pack TEXT);

CREATE TABLE platform_admins (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE product_variants (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  name TEXT,
  price_cents INTEGER,
  stock_qty INTEGER,
  attributes_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (org_id, sku)
);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  price_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'COP',
  image_url TEXT,
  stock_qty INTEGER,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
, compare_at_price_cents INTEGER, promo_label TEXT, allows_additions INTEGER NOT NULL DEFAULT 0, category TEXT, featured INTEGER NOT NULL DEFAULT 0, search_text TEXT NOT NULL DEFAULT '', meta_sync_status TEXT, meta_last_error TEXT, meta_retailer_id TEXT);

CREATE VIRTUAL TABLE products_fts USING fts5(
  body,
  tokenize='unicode61 remove_diacritics 2'
);

CREATE TABLE 'products_fts_config'(k PRIMARY KEY, v) WITHOUT ROWID;

CREATE TABLE 'products_fts_content'(id INTEGER PRIMARY KEY, c0);

CREATE TABLE 'products_fts_data'(id INTEGER PRIMARY KEY, block BLOB);

CREATE TABLE 'products_fts_docsize'(id INTEGER PRIMARY KEY, sz BLOB);

CREATE TABLE 'products_fts_idx'(segid, term, pgno, PRIMARY KEY(segid, term)) WITHOUT ROWID;

CREATE TABLE sales_orders (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_fulfillment',
  buyer_type TEXT,
  buyer_json TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  subtotal_cents INTEGER NOT NULL DEFAULT 0,
  lines_json TEXT NOT NULL,
  summary TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
, public_ref TEXT, payment_evidence_r2_key TEXT, payment_evidence_meta_json TEXT, fulfillment_json TEXT, source_channel TEXT NOT NULL DEFAULT 'web', linked_store_conversation_id TEXT, cart_fingerprint TEXT, public_access_token TEXT, ops_log_json TEXT);

CREATE TABLE setup_agent_audit (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  bot_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  r2_key TEXT,
  url TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
, title TEXT, description TEXT, document_filename TEXT);

CREATE TABLE stock_reservations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE usage_counters (
  org_id TEXT PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  period_start TEXT NOT NULL,
  ai_credits_used INTEGER NOT NULL DEFAULT 0,
  messages_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
, setup_credits_used INTEGER NOT NULL DEFAULT 0, rag_meter_credits INTEGER NOT NULL DEFAULT 0);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
, pending_email TEXT, terms_accepted_version TEXT, terms_accepted_at TEXT);

CREATE TABLE wa_admin_sessions (
  org_id TEXT NOT NULL,
  operator_phone TEXT NOT NULL,
  messages_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (org_id, operator_phone)
);

CREATE TABLE wa_inbound_dedup (
  message_id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE wa_visitor_debounce_inputs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id TEXT NOT NULL,
  sender TEXT NOT NULL,
  message_id TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  input_json TEXT NOT NULL,
  UNIQUE (org_id, message_id)
);

CREATE INDEX idx_wa_visitor_debounce_sender
  ON wa_visitor_debounce_inputs (org_id, sender, received_at);

CREATE TABLE wallet_ledger (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  delta_credits INTEGER NOT NULL,
  kind TEXT NOT NULL,
  usd_cents INTEGER,
  meta_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE whatsapp_agent_transfer (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  visitor_phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resumed')),
  notes TEXT,
  transferred_at TEXT NOT NULL DEFAULT (datetime('now')),
  resumed_at TEXT,
  UNIQUE (org_id, visitor_phone, status)
);

CREATE TABLE whatsapp_bot_sessions (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  visitor_phone TEXT NOT NULL,
  flow_id TEXT REFERENCES bot_conversation_flows(id) ON DELETE SET NULL,
  current_step TEXT,
  session_data_json TEXT NOT NULL DEFAULT '{}',
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE whatsapp_delivery_log (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  phone_number_id TEXT,
  wa_message_id TEXT,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'error')),
  code TEXT,
  summary TEXT NOT NULL,
  payload_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_api_keys_hash ON api_keys(key_hash);

CREATE INDEX idx_bot_http_tools_bot ON bot_http_tools(bot_id);

CREATE INDEX idx_bot_keyword_rules_org ON bot_keyword_rules(org_id, enabled, priority);

CREATE INDEX idx_bot_openapi_bot ON bot_openapi_configs(bot_id);

CREATE INDEX idx_bot_skills_bot_status ON bot_skills(bot_id, status);

CREATE INDEX idx_catalog_import_drafts_org ON catalog_import_drafts(org_id, created_at DESC);

CREATE INDEX idx_commerce_events_org ON commerce_events(org_id, created_at DESC);

CREATE INDEX idx_commerce_payment_webhook_events_org
  ON commerce_payment_webhook_events(org_id, created_at DESC);

CREATE UNIQUE INDEX idx_conversations_active_visitor
  ON conversations(org_id, bot_id, visitor_id)
  WHERE phase != 'closed' AND visitor_id IS NOT NULL;

CREATE UNIQUE INDEX idx_human_queue_org_conversation
  ON human_queue(org_id, conversation_id);

CREATE INDEX idx_integration_logs_instance
  ON integration_logs(instance_id, created_at);

CREATE INDEX idx_integration_operations_def
  ON integration_operations(definition_id, definition_version);

CREATE UNIQUE INDEX idx_integration_operations_tool_name
  ON integration_operations(definition_id, definition_version, tool_name)
  WHERE tool_name IS NOT NULL AND tool_name != '';

CREATE INDEX idx_login_challenges_email ON login_challenges(email);

CREATE INDEX idx_magic_catalog_tokens_expires ON magic_catalog_tokens(expires_at);

CREATE INDEX idx_magic_catalog_tokens_org ON magic_catalog_tokens(org_id);

CREATE INDEX idx_mcp_catalog_bot ON bot_mcp_tool_catalog(bot_id);

CREATE INDEX idx_mcp_catalog_server ON bot_mcp_tool_catalog(server_id);

CREATE INDEX idx_member_invites_email ON member_invites(email);

CREATE INDEX idx_member_invites_org ON member_invites(org_id);

CREATE INDEX idx_oauth_states_expires ON oauth_states(expires_at);

CREATE INDEX idx_ops_signal_category_created ON ops_signal_events (category, created_at DESC);

CREATE INDEX idx_ops_signal_created ON ops_signal_events (created_at DESC);

CREATE INDEX idx_ops_signal_org_created ON ops_signal_events (org_id, created_at DESC);

CREATE INDEX idx_ops_signal_severity_created ON ops_signal_events (severity, created_at DESC);

CREATE INDEX idx_ops_turns_created ON ops_visitor_turns (created_at DESC);

CREATE INDEX idx_ops_turns_org_created ON ops_visitor_turns (org_id, created_at DESC);

CREATE UNIQUE INDEX idx_org_commerce_webhook_token
  ON org_commerce_config(payment_webhook_token)
  WHERE payment_webhook_token IS NOT NULL;

CREATE INDEX idx_org_integration_instances_org
  ON org_integration_instances(org_id);

CREATE INDEX idx_org_payment_providers_status
  ON org_payment_providers(status);

CREATE INDEX idx_org_webhooks_org ON org_event_webhooks(org_id);

CREATE INDEX idx_org_whatsapp_operators_org
  ON org_whatsapp_operators(org_id);

CREATE INDEX idx_org_whatsapp_phone_number_id ON org_whatsapp_accounts(phone_number_id);

CREATE INDEX idx_org_whatsapp_templates_org ON org_whatsapp_templates(org_id);

CREATE INDEX idx_org_whatsapp_token_expires ON org_whatsapp_accounts(token_expires_at)
  WHERE token_expires_at IS NOT NULL;

CREATE INDEX idx_org_whatsapp_waba_id ON org_whatsapp_accounts(waba_id);

CREATE INDEX idx_payment_attempts_conv ON payment_attempts(conversation_id);

CREATE UNIQUE INDEX idx_pending_payments_reference ON pending_payments(reference);

CREATE INDEX idx_product_variants_product ON product_variants(product_id);

CREATE INDEX idx_products_org_category
  ON products(org_id, status, category)
  WHERE category IS NOT NULL AND trim(category) != '';

CREATE INDEX idx_products_org_status ON products(org_id, status);

CREATE INDEX idx_products_org_status_featured
  ON products(org_id, status, featured DESC, updated_at DESC);

CREATE INDEX idx_sales_orders_conv ON sales_orders(conversation_id);

CREATE INDEX idx_sales_orders_org ON sales_orders(org_id, created_at DESC);

CREATE UNIQUE INDEX idx_sales_orders_public_access_token
  ON sales_orders(public_access_token)
  WHERE public_access_token IS NOT NULL;

CREATE UNIQUE INDEX idx_sales_orders_public_ref ON sales_orders(public_ref) WHERE public_ref IS NOT NULL;

CREATE INDEX idx_setup_audit_bot ON setup_agent_audit(bot_id, created_at);

CREATE INDEX idx_setup_cred_bot_status ON bot_setup_credential_requests(bot_id, status);

CREATE INDEX idx_shell_jobs_org ON org_enterprise_shell_jobs(org_id, status);

CREATE INDEX idx_stock_reservations_conversation
  ON stock_reservations (org_id, conversation_id);

CREATE INDEX idx_stock_reservations_lookup
  ON stock_reservations (org_id, product_id, expires_at);

CREATE INDEX idx_wallet_ledger_org ON wallet_ledger(org_id, created_at);

CREATE INDEX idx_whatsapp_bot_sessions_active ON whatsapp_bot_sessions(org_id, visitor_phone, expires_at);

CREATE INDEX idx_whatsapp_delivery_log_org ON whatsapp_delivery_log(org_id, created_at);

CREATE TRIGGER products_fts_ad AFTER DELETE ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, body) VALUES ('delete', old.rowid, old.search_text);
END;

CREATE TRIGGER products_fts_ai AFTER INSERT ON products BEGIN
  INSERT INTO products_fts(rowid, body) VALUES (new.rowid, new.search_text);
END;

CREATE TRIGGER products_fts_au AFTER UPDATE OF search_text ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, body) VALUES ('delete', old.rowid, old.search_text);
  INSERT INTO products_fts(rowid, body) VALUES (new.rowid, new.search_text);
END;
