ALTER TABLE pending_payments ADD COLUMN invoice_pack TEXT;

CREATE TABLE jcflow_doc_entitlements (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('plan', 'ops', 'purchase')),
  period_key TEXT,
  granted INTEGER NOT NULL CHECK (granted > 0),
  remaining INTEGER NOT NULL CHECK (remaining >= 0 AND remaining <= granted),
  expires_at TEXT,
  reference TEXT,
  note TEXT,
  actor_ops_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (org_id, source, period_key),
  UNIQUE (org_id, reference)
);

CREATE INDEX idx_jcflow_doc_entitlements_balance
  ON jcflow_doc_entitlements(org_id, remaining, expires_at, created_at);

CREATE TABLE jcflow_doc_usage (
  sales_order_id TEXT PRIMARY KEY REFERENCES sales_orders(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  entitlement_id TEXT REFERENCES jcflow_doc_entitlements(id),
  source TEXT NOT NULL CHECK (source IN ('jcflow', 'desk')),
  status TEXT NOT NULL CHECK (status IN ('reserved', 'consumed', 'released')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE jcflow_doc_purchase_requests (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  pack_id TEXT NOT NULL,
  documents INTEGER NOT NULL CHECK (documents > 0),
  price_cop INTEGER NOT NULL CHECK (price_cop > 0),
  creem_checkout_id TEXT UNIQUE,
  reference TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('pending_payment', 'paid_pending_assignment', 'assigned_provider', 'allocated_ops')),
  provider_reference TEXT,
  assigned_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_jcflow_doc_purchase_org ON jcflow_doc_purchase_requests(org_id, created_at DESC);
CREATE INDEX idx_jcflow_doc_purchase_pending ON jcflow_doc_purchase_requests(status, created_at);
