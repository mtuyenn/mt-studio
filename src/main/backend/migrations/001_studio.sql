CREATE TABLE IF NOT EXISTS brand_profiles (
 id TINYINT PRIMARY KEY, profile JSON NOT NULL, CHECK (id=1)
);
INSERT IGNORE INTO brand_profiles VALUES (1, JSON_OBJECT('name','Thương hiệu của tôi','color','#275747','tone','Tự nhiên, rõ ràng','voice','vi-VN-HoaiMyNeural','template','showcase','contact','','preferred','','avoid','','logo',''));
CREATE TABLE IF NOT EXISTS pronunciation_entries (
 term VARCHAR(160) PRIMARY KEY, spoken VARCHAR(240) NOT NULL
) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
CREATE TABLE IF NOT EXISTS drafts (
 id CHAR(36) PRIMARY KEY, format ENUM('post','video') NOT NULL, channel ENUM('Facebook','TikTok','Threads') NOT NULL, template VARCHAR(32) NOT NULL, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sources (
 id INT AUTO_INCREMENT PRIMARY KEY, draft_id CHAR(36) NOT NULL, kind ENUM('image','pdf','url','text') NOT NULL,
 label TEXT NOT NULL, media VARCHAR(180), extracted MEDIUMTEXT, analysis JSON, error TEXT, FOREIGN KEY(draft_id) REFERENCES drafts(id)
);
CREATE TABLE IF NOT EXISTS jobs (
 draft_id CHAR(36) PRIMARY KEY, status ENUM('queued','running','done','failed') DEFAULT 'queued',
 progress INT DEFAULT 0, stage VARCHAR(200) DEFAULT 'Chờ xử lý', error TEXT, plan JSON, brand JSON NOT NULL,
 FOREIGN KEY(draft_id) REFERENCES drafts(id)
);
CREATE TABLE IF NOT EXISTS versions (
 id INT AUTO_INCREMENT PRIMARY KEY, draft_id CHAR(36) NOT NULL, number INT NOT NULL, caption TEXT NOT NULL,
 timeline JSON NOT NULL, approved BOOLEAN DEFAULT FALSE, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(draft_id,number), FOREIGN KEY(draft_id) REFERENCES drafts(id)
);
CREATE TABLE IF NOT EXISTS approvals (
 id INT AUTO_INCREMENT PRIMARY KEY, version_id INT NOT NULL UNIQUE, approved_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(version_id) REFERENCES versions(id)
);