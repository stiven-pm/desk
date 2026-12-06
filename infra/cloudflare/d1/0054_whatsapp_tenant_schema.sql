PRAGMA foreign_keys = ON;

-- Tenant-scoped WhatsApp Cloud API (WABA + token per org). See docs/runbooks/whatsapp-onboarding.md

ALTER TABLE orgs ADD COLUMN admin_phone_e164 TEXT;
ALTER TABLE orgs ADD COLUMN monthly_outbound_limit INTEGER;
ALTER TABLE orgs ADD COLUMN payment_config_json TEXT;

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
);

CREATE INDEX idx_org_whatsapp_phone_number_id ON org_whatsapp_accounts(phone_number_id);
CREATE INDEX idx_org_whatsapp_waba_id ON org_whatsapp_accounts(waba_id);
CREATE INDEX idx_org_whatsapp_token_expires ON org_whatsapp_accounts(token_expires_at)
  WHERE token_expires_at IS NOT NULL;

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

CREATE INDEX idx_org_whatsapp_templates_org ON org_whatsapp_templates(org_id);

CREATE TABLE magic_catalog_tokens (
  token TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_by_phone TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_magic_catalog_tokens_org ON magic_catalog_tokens(org_id);
CREATE INDEX idx_magic_catalog_tokens_expires ON magic_catalog_tokens(expires_at);

-- Dedup inbound Meta message_id (wa_inbound_dedup desde 0037 sigue vigente si existe).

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

CREATE INDEX idx_bot_keyword_rules_org ON bot_keyword_rules(org_id, enabled, priority);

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

CREATE INDEX idx_whatsapp_bot_sessions_active ON whatsapp_bot_sessions(org_id, visitor_phone, expires_at);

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

CREATE INDEX idx_whatsapp_delivery_log_org ON whatsapp_delivery_log(org_id, created_at);