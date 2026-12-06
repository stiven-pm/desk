CREATE TABLE org_jcflow_settings (
  org_id TEXT PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  environment TEXT NOT NULL DEFAULT 'test' CHECK (environment IN ('test', 'production')),
  test_api_key_enc TEXT,
  production_api_key_enc TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
