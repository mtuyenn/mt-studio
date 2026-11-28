CREATE TABLE IF NOT EXISTS agent_events (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, draft_id CHAR(36) NOT NULL, agent VARCHAR(60) NOT NULL, message TEXT NOT NULL,
 created TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3), FOREIGN KEY(draft_id) REFERENCES drafts(id), INDEX(draft_id,id)
);
UPDATE brand_profiles SET profile=JSON_SET(profile,'$.voice','windows-vi-VN') WHERE JSON_UNQUOTE(JSON_EXTRACT(profile,'$.voice')) IN ('vi-VN-HoaiMyNeural','vi-VN-NamMinhNeural') OR JSON_UNQUOTE(JSON_EXTRACT(profile,'$.voice')) LIKE 'local-%';