CREATE TABLE jcflow_sales_invoices (
  sales_order_id TEXT PRIMARY KEY REFERENCES sales_orders(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  environment TEXT NOT NULL CHECK (environment IN ('test', 'production')),
  status TEXT NOT NULL CHECK (status IN ('processing', 'submitted', 'failed')),
  jcflow_document_id TEXT,
  cufe TEXT,
  request_json TEXT NOT NULL,
  response_json TEXT,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_jcflow_sales_invoices_org ON jcflow_sales_invoices(org_id, created_at DESC);
