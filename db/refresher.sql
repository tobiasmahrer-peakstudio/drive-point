-- Nothilfe-Refresher: Termine und Buchungen (Cloudflare D1)
-- Einmalig ausfuehren: npx wrangler d1 execute drive-point --remote --file=db/refresher.sql

CREATE TABLE IF NOT EXISTS refresher_dates (
  id        TEXT PRIMARY KEY,          -- z.B. r-2027-02-13
  date      TEXT NOT NULL,             -- ISO, z.B. 2027-02-13
  capacity  INTEGER NOT NULL,          -- Plaetze insgesamt
  booked    INTEGER NOT NULL DEFAULT 0 -- reservierte Plaetze (pending + confirmed)
);

CREATE TABLE IF NOT EXISTS refresher_bookings (
  id         TEXT PRIMARY KEY,
  date_id    TEXT NOT NULL REFERENCES refresher_dates(id),
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  phone      TEXT NOT NULL,
  persons    INTEGER NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending', -- pending | confirmed | declined
  token      TEXT NOT NULL,                   -- fuer die Links in Simons Mail
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT,
  reminded_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_bookings_date ON refresher_bookings(date_id);

-- Begrenzung pro Absender (nur Hash der IP, wird nach einem Tag geloescht)
CREATE TABLE IF NOT EXISTS refresher_attempts (
  ip_hash    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_attempts_ip ON refresher_attempts(ip_hash, created_at);

INSERT OR IGNORE INTO refresher_dates (id, date, capacity) VALUES
  ('r-2027-02-13', '2027-02-13', 12),
  ('r-2027-03-13', '2027-03-13', 12),
  ('r-2027-04-17', '2027-04-17', 12);
