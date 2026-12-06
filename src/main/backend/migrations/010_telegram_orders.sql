CREATE TABLE IF NOT EXISTS telegram_customers (
 user_id VARCHAR(24) PRIMARY KEY, chat_id VARCHAR(24) NOT NULL, name VARCHAR(240) NOT NULL,
 username VARCHAR(80) NULL, access ENUM('pending','allowed','blocked') NOT NULL DEFAULT 'pending',
 skill_id CHAR(36) NULL, conversation JSON NULL, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY(skill_id) REFERENCES skill(id) ON DELETE SET NULL
) CHARACTER SET utf8mb4;
CREATE TABLE IF NOT EXISTS telegram_orders (
 id CHAR(36) PRIMARY KEY, number BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
 customer_id VARCHAR(24) NOT NULL, status ENUM('draft','pending','approved','rejected','cancelled') NOT NULL DEFAULT 'draft',
 brief JSON NOT NULL, draft_id CHAR(36) NULL UNIQUE, note TEXT NULL,
 delivery_state ENUM('idle','sending','sent','failed','uncertain') NOT NULL DEFAULT 'idle',
 delivery_revision BIGINT NULL, delivery_message_id BIGINT NULL, delivery_error TEXT NULL, delivered_at TIMESTAMP NULL,
 notified_status VARCHAR(40) NULL,
 created TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY(customer_id) REFERENCES telegram_customers(user_id),
 FOREIGN KEY(draft_id) REFERENCES drafts(id) ON DELETE SET NULL,
 INDEX(status,created)
) CHARACTER SET utf8mb4;
CREATE TABLE IF NOT EXISTS telegram_state (
 id TINYINT PRIMARY KEY, bot_id VARCHAR(24) NULL, username VARCHAR(80) NULL,
 next_update BIGINT NOT NULL DEFAULT 0, last_poll TIMESTAMP NULL, error TEXT NULL,
 CHECK(id=1)
);
INSERT IGNORE INTO telegram_state(id) VALUES(1);
CREATE TABLE IF NOT EXISTS telegram_updates (
 update_id BIGINT PRIMARY KEY, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS telegram_outbox (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, chat_id VARCHAR(24) NOT NULL, payload JSON NOT NULL,
 status ENUM('pending','sending','sent','failed','uncertain') NOT NULL DEFAULT 'pending',
 error TEXT NULL, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(status,id)
) CHARACTER SET utf8mb4;
