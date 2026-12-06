PRAGMA foreign_keys = ON;

-- Modo operador WhatsApp (ver docs/prd/whatsapp-operator-dual-mode.md)

CREATE TABLE IF NOT EXISTS org_whatsapp_operators (
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  phone_e164 TEXT NOT NULL,
  verified_at TEXT,
  label TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (org_id, phone_e164)
);

CREATE INDEX IF NOT EXISTS idx_org_whatsapp_operators_org
  ON org_whatsapp_operators(org_id);

ALTER TABLE org_whatsapp_accounts ADD COLUMN meta_catalog_id TEXT;

CREATE TABLE IF NOT EXISTS wa_admin_sessions (
  org_id TEXT NOT NULL,
  operator_phone TEXT NOT NULL,
  messages_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (org_id, operator_phone)
);

ALTER TABLE products ADD COLUMN meta_sync_status TEXT;
ALTER TABLE products ADD COLUMN meta_last_error TEXT;
ALTER TABLE products ADD COLUMN meta_retailer_id TEXT;