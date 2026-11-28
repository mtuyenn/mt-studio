CREATE TABLE IF NOT EXISTS version_parents (
 version_id INT PRIMARY KEY, parent_id INT NOT NULL,
 FOREIGN KEY(version_id) REFERENCES versions(id),
 FOREIGN KEY(parent_id) REFERENCES versions(id)
);
INSERT IGNORE INTO version_parents SELECT v.id,p.id FROM versions v JOIN versions p ON p.draft_id=v.draft_id AND p.number=v.number-1;
