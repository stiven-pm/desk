-- Keep invoice identifiers and state, but remove duplicated customer payloads
-- and provider responses that may contain personal data or signed XML.
UPDATE jcflow_sales_invoices
SET request_json = '{}',
    response_json = NULL,
    error = CASE WHEN status = 'failed' THEN 'jcflow_request_failed' ELSE NULL END;
