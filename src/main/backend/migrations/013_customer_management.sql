ALTER TABLE telegram_deliveries ADD caption MEDIUMTEXT NULL, ADD delivered_at TIMESTAMP NULL, ADD message_id BIGINT NULL;
CREATE TABLE telegram_feedback (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, order_id CHAR(36) NOT NULL,
 revision BIGINT NULL, kind VARCHAR(40) NOT NULL, body TEXT NULL,
 event_key VARCHAR(160) NULL UNIQUE, created DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 FOREIGN KEY(order_id) REFERENCES telegram_orders(id) ON DELETE CASCADE, INDEX(order_id,created)
) CHARACTER SET utf8mb4;
CREATE TABLE customer_assets (
 id CHAR(36) PRIMARY KEY, customer_id VARCHAR(24) NOT NULL, label VARCHAR(200) NOT NULL,
 media VARCHAR(300) NOT NULL, kind ENUM('image','pdf') NOT NULL, bytes BIGINT UNSIGNED NOT NULL,
 created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(customer_id) REFERENCES telegram_customers(user_id), INDEX(customer_id,created)
) CHARACTER SET utf8mb4;
UPDATE telegram_deliveries v JOIN telegram_orders o ON o.id=v.order_id AND o.delivery_revision=v.revision
 SET v.delivered_at=o.delivered_at,v.message_id=o.delivery_message_id WHERE o.delivery_state='sent';
INSERT IGNORE INTO telegram_feedback(order_id,revision,kind,event_key,created)
 SELECT id,customer_approved_revision,'approved',CONCAT('legacy-approval:',id,':',customer_approved_revision),customer_approved_at
 FROM telegram_orders WHERE customer_approved_revision IS NOT NULL AND customer_approved_at IS NOT NULL;
INSERT IGNORE INTO telegram_feedback(order_id,revision,kind,body,event_key,created)
 SELECT order_id,base_revision,'revision_requested',instruction,CONCAT('edit:',id),created FROM telegram_edits;
