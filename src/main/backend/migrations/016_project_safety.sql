CREATE TABLE IF NOT EXISTS draft_revisions (
 draft_id CHAR(36) NOT NULL,
 revision BIGINT UNSIGNED NOT NULL,
 snapshot JSON NOT NULL,
 created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(draft_id,revision),
 FOREIGN KEY(draft_id) REFERENCES drafts(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS publication_attempts (
 id CHAR(36) PRIMARY KEY,
 draft_id CHAR(36) NOT NULL,
 revision BIGINT UNSIGNED NOT NULL,
 status ENUM('preparing','sending','uncertain','scheduled','failed','published') NOT NULL,
 file TEXT,
 media TEXT,
 response JSON,
 error TEXT,
 created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 UNIQUE(draft_id,revision),
 FOREIGN KEY(draft_id) REFERENCES drafts(id) ON DELETE CASCADE
);
