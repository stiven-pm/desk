CREATE TABLE IF NOT EXISTS wa_visitor_debounce_inputs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id TEXT NOT NULL,
  sender TEXT NOT NULL,
  message_id TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  input_json TEXT NOT NULL,
  UNIQUE (org_id, message_id)
);

CREATE INDEX IF NOT EXISTS idx_wa_visitor_debounce_sender
  ON wa_visitor_debounce_inputs (org_id, sender, received_at);
