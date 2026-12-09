-- Tutorial completion is a preference, never scholarly or reputation evidence.
CREATE TABLE reviewer_walkthroughs (
  member_id INTEGER NOT NULL REFERENCES members(id),
  version INTEGER NOT NULL CHECK (version > 0),
  completed_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (member_id, version)
);
