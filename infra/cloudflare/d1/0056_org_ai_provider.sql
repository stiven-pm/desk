CREATE TABLE org_ai_provider_settings (
  org_id TEXT PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('openai', 'anthropic', 'gemini', 'openai_compatible')),
  model TEXT NOT NULL,
  base_url TEXT,
  api_key_enc TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
