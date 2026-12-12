-- Disable the removed invoicing integration and erase customer API credentials.
DELETE FROM org_jcflow_settings;

-- Prevent an in-flight legacy document-pack checkout from being fulfilled.
UPDATE pending_payments
SET status = 'cancelled'
WHERE payment_kind = 'invoice_documents' AND status = 'pending';
