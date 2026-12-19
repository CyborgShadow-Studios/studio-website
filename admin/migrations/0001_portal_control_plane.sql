-- CyborgShadow Studios — Director Portal Control Plane (Cloudflare D1 SQLite)
-- Migration 0001: ACID command journal, leased dispatch job queue, relational WBS work items,
-- edge-local CQRS read views, studio key-value state, and R2 media object catalog.

CREATE TABLE IF NOT EXISTS commands (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  command_id TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_version TEXT NOT NULL DEFAULT 'v1',
  payload_json TEXT NOT NULL DEFAULT '{}',
  actor TEXT NOT NULL DEFAULT 'brandon',
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  lease_owner TEXT,
  lease_expires_at INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  last_error TEXT,
  acked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_commands_queue
  ON commands (status, lease_expires_at, seq);

CREATE INDEX IF NOT EXISTS idx_commands_target
  ON commands (target_id, seq);

CREATE INDEX IF NOT EXISTS idx_commands_created
  ON commands (created_at);

CREATE TABLE IF NOT EXISTS dispatch_jobs (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  dedupe_key TEXT,
  game TEXT NOT NULL DEFAULT '',
  specialist TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'P1',
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued',
  lease_owner TEXT,
  lease_expires_at INTEGER NOT NULL DEFAULT 0,
  heartbeat_at TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  acked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_dispatch_jobs_ready
  ON dispatch_jobs (status, lease_expires_at, seq);

CREATE INDEX IF NOT EXISTS idx_dispatch_jobs_dedupe
  ON dispatch_jobs (dedupe_key, status);

CREATE TABLE IF NOT EXISTS work_items (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  wbs TEXT NOT NULL DEFAULT '',
  wave INTEGER NOT NULL DEFAULT 1,
  pillar TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'P1',
  horizon TEXT NOT NULL DEFAULT 'next',
  owner TEXT NOT NULL DEFAULT 'studio_ai',
  specialist TEXT NOT NULL DEFAULT 'producer',
  status TEXT NOT NULL DEFAULT 'todo',
  title TEXT NOT NULL,
  review_round INTEGER NOT NULL DEFAULT 0,
  current_stage_index INTEGER NOT NULL DEFAULT 0,
  blocked_by_json TEXT NOT NULL DEFAULT '[]',
  item_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_work_items_game_status
  ON work_items (game, status);

CREATE INDEX IF NOT EXISTS idx_work_items_status_prio
  ON work_items (status, priority);

CREATE TABLE IF NOT EXISTS portal_views (
  view_key TEXT PRIMARY KEY,
  body_json TEXT NOT NULL,
  etag TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS portal_kv (
  k TEXT PRIMARY KEY,
  v_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media_objects (
  r2_key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL DEFAULT '',
  cache_control TEXT NOT NULL DEFAULT 'private, max-age=604800, immutable',
  uploaded_at TEXT NOT NULL
);
