CREATE TABLE IF NOT EXISTS counter (
  id INTEGER PRIMARY KEY CHECK(id=1),
  total INTEGER NOT NULL CHECK(total>=0)
);
INSERT OR IGNORE INTO counter(id,total) VALUES(1,0);
CREATE TABLE IF NOT EXISTS visit_receipts (
  receipt TEXT PRIMARY KEY CHECK(length(receipt)=32),
  n INTEGER NOT NULL UNIQUE CHECK(n>0),
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS receipt_expiry ON visit_receipts(created);
CREATE TRIGGER IF NOT EXISTS count_new_visit
AFTER INSERT ON visit_receipts BEGIN
  UPDATE counter SET total=NEW.n WHERE id=1;
END;
CREATE TABLE IF NOT EXISTS guestbook (
  n INTEGER PRIMARY KEY CHECK(n>0 AND n%100=0),
  message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 60),
  created INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected'))
);
CREATE INDEX IF NOT EXISTS public_entries ON guestbook(state,n DESC);
