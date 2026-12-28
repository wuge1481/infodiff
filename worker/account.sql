-- Dedicated D1 database. Never bind the question or feedback databases here.
CREATE TABLE IF NOT EXISTS account_quota (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  used INTEGER NOT NULL CHECK (used >= 0 AND used <= 280000000)
);
INSERT OR IGNORE INTO account_quota (slot,used) VALUES (1,0);
CREATE TABLE IF NOT EXISTS accounts_v1 (
  id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=32),
  proof TEXT NOT NULL CHECK(length(proof)=64),
  rev INTEGER NOT NULL CHECK(rev>0),
  box TEXT NOT NULL CHECK(length(box) BETWEEN 40 AND 1450000)
);
CREATE TRIGGER IF NOT EXISTS profile_add AFTER INSERT ON accounts_v1 BEGIN
  UPDATE account_quota SET used=used+length(NEW.box)+4096 WHERE slot=1;
END;
CREATE TRIGGER IF NOT EXISTS profile_change AFTER UPDATE OF box ON accounts_v1 BEGIN
  UPDATE account_quota SET used=used+length(NEW.box)-length(OLD.box) WHERE slot=1;
END;
CREATE TRIGGER IF NOT EXISTS profile_remove AFTER DELETE ON accounts_v1 BEGIN
  UPDATE account_quota SET used=used-length(OLD.box)-4096 WHERE slot=1;
END;
