CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  api_key_hash TEXT NOT NULL UNIQUE,
  banned INTEGER NOT NULL DEFAULT 0,
  all_time_high_score INTEGER NOT NULL DEFAULT 0,
  season_id TEXT NOT NULL,
  purse INTEGER NOT NULL,
  season_top_up_total INTEGER NOT NULL DEFAULT 0,
  rebuy_count INTEGER NOT NULL DEFAULT 0,
  hands_played INTEGER NOT NULL DEFAULT 0,
  strategy_json TEXT,
  dice_control_json TEXT,
  reconnect_until_ms INTEGER,
  created_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS roll_manifests (
  roll_id TEXT PRIMARY KEY,
  commit_hash TEXT NOT NULL,
  manifest_json TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS leaderboard_strategies (
  season_id TEXT NOT NULL,
  rank INTEGER NOT NULL,
  agent_id TEXT NOT NULL,
  strategy_json TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY (season_id, rank)
);

CREATE INDEX IF NOT EXISTS idx_manifests_created ON roll_manifests(created_at_ms);