CREATE TABLE telegram_remote_state (
 id TINYINT PRIMARY KEY, gateway_id CHAR(36) NOT NULL, event_id BIGINT NOT NULL DEFAULT 0,
 CHECK(id=1)
);
CREATE TABLE telegram_remote_events (
 gateway_id CHAR(36) NOT NULL, event_id BIGINT NOT NULL, kind VARCHAR(20) NOT NULL,
 created TIMESTAMP DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(gateway_id,event_id)
);
