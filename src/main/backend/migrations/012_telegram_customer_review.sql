ALTER TABLE telegram_orders ADD customer_approved_revision BIGINT NULL, ADD customer_approved_at TIMESTAMP NULL, ADD support_request JSON NULL;
CREATE TABLE telegram_deliveries (
 order_id CHAR(36) NOT NULL, revision BIGINT NOT NULL, file TEXT NOT NULL, hash CHAR(64) NOT NULL,
 width INT NOT NULL, height INT NOT NULL, seconds DOUBLE NOT NULL,
 created TIMESTAMP DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(order_id,revision),
 FOREIGN KEY(order_id) REFERENCES telegram_orders(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;
CREATE TABLE telegram_edits (
 id CHAR(36) PRIMARY KEY, order_id CHAR(36) NOT NULL, update_id BIGINT NOT NULL UNIQUE,
 base_revision BIGINT NOT NULL, instruction TEXT NOT NULL, run_id CHAR(36) NOT NULL,
 status ENUM('queued','ready','delivering','done','failed') NOT NULL DEFAULT 'queued',
 result_revision BIGINT NULL, error TEXT NULL,
 created TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY(order_id) REFERENCES telegram_orders(id) ON DELETE CASCADE, INDEX(status,created)
) CHARACTER SET utf8mb4;
