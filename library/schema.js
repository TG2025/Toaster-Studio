// The tables of the library. state: waiting, live, no.
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS apps (
  id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'waiting',
  name TEXT NOT NULL, about TEXT NOT NULL, maker TEXT NOT NULL, kind TEXT NOT NULL,
  code TEXT NOT NULL, code_hash TEXT NOT NULL, uses_keys INTEGER NOT NULL, hosts TEXT NOT NULL,
  shot TEXT NOT NULL DEFAULT '', replaces TEXT NOT NULL DEFAULT '', sender TEXT NOT NULL DEFAULT '',
  sent_at INTEGER NOT NULL, live_at INTEGER NOT NULL DEFAULT 0
)`,
  `CREATE INDEX IF NOT EXISTS apps_live ON apps (state, live_at)`,
  `CREATE INDEX IF NOT EXISTS apps_code ON apps (code_hash)`,
  `CREATE INDEX IF NOT EXISTS apps_sender ON apps (sender, sent_at)`,
  `CREATE TABLE IF NOT EXISTS reports (app TEXT NOT NULL, sender TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (app, sender))`,
  `CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL)`
];
