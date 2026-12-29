CREATE TABLE IF NOT EXISTS interest_registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('family', 'caregiver', 'institute')),
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  area TEXT,
  message TEXT,
  consent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_interest_created_at
  ON interest_registrations (created_at);
