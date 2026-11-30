CREATE TABLE people (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  linkedin_url TEXT,
  title TEXT,
  company TEXT,
  seniority TEXT NOT NULL DEFAULT 'unknown',
  topics TEXT NOT NULL DEFAULT '[]',
  skills TEXT NOT NULL DEFAULT '[]',
  location TEXT,
  enrichment_status TEXT NOT NULL DEFAULT 'off',
  enrichment_note TEXT,
  enriched_at TEXT,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE opportunities (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  organizer TEXT NOT NULL,
  event_date TEXT,
  deadline TEXT,
  location TEXT,
  is_virtual INTEGER NOT NULL DEFAULT 0,
  type TEXT NOT NULL,
  audience TEXT NOT NULL,
  topics TEXT NOT NULL DEFAULT '[]',
  summary TEXT NOT NULL,
  source TEXT NOT NULL,
  is_sample INTEGER NOT NULL DEFAULT 0,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE UNIQUE INDEX opportunities_url ON opportunities(url);

CREATE TABLE matches (
  person_id TEXT NOT NULL,
  opportunity_id TEXT NOT NULL,
  score REAL NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (person_id, opportunity_id)
);

CREATE INDEX matches_person ON matches(person_id);
CREATE INDEX matches_opportunity ON matches(opportunity_id);

CREATE TABLE refresh_runs (
  id TEXT PRIMARY KEY,
  trigger TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL,
  new_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  query_count INTEGER NOT NULL DEFAULT 0,
  error TEXT
);
