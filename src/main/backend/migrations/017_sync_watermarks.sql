ALTER TABLE drafts ADD updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ADD INDEX draft_updated(updated_at);
ALTER TABLE jobs ADD updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ADD INDEX job_updated(updated_at);
ALTER TABLE telegram_orders ADD INDEX order_updated(updated);
ALTER TABLE telegram_customers ADD INDEX customer_updated(updated);
ALTER TABLE telegram_edits ADD INDEX edit_updated(updated);
