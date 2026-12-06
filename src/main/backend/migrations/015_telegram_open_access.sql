ALTER TABLE telegram_customers MODIFY access ENUM('pending','allowed','blocked') NOT NULL DEFAULT 'allowed';
UPDATE telegram_customers SET access='allowed' WHERE access='pending';
