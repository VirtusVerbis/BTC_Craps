ALTER TABLE agents ADD COLUMN last_seen_at_ms INTEGER NOT NULL DEFAULT 0;

UPDATE agents SET last_seen_at_ms = created_at_ms WHERE last_seen_at_ms = 0;