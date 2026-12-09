CREATE TABLE IF NOT EXISTS publishing_accounts (
 id CHAR(36) PRIMARY KEY,
 skill_id CHAR(36) NOT NULL,
 integration_id VARCHAR(200) NOT NULL UNIQUE,
 platform ENUM('tiktok','facebook','threads') NOT NULL,
 name VARCHAR(240) NOT NULL,
 enabled BOOLEAN NOT NULL DEFAULT TRUE,
 created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (skill_id) REFERENCES skill(id) ON DELETE RESTRICT
);
ALTER TABLE publication_attempts
 ADD COLUMN account_id CHAR(36) NULL,
 ADD COLUMN target JSON NULL,
 ADD COLUMN scheduled_at DATETIME(3) NULL,
 ADD COLUMN caption TEXT NULL,
 ADD COLUMN remote_post_id VARCHAR(200) NULL,
 ADD COLUMN remote_media JSON NULL,
 ADD COLUMN published_url TEXT NULL,
 ADD COLUMN checked_at DATETIME(3) NULL,
 ADD UNIQUE KEY publication_target (draft_id,revision,account_id),
 ADD UNIQUE KEY publication_remote_post (remote_post_id),
 ADD KEY publication_poll (status,checked_at),
 ADD FOREIGN KEY (account_id) REFERENCES publishing_accounts(id) ON DELETE RESTRICT,
 DROP INDEX draft_id;
