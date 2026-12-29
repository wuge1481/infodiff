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

-- v46. One pending invitation per account. Only short-lived public material,
-- verifiers and an end-to-end encrypted, device-bound envelope enter this table.
CREATE TABLE IF NOT EXISTS login_pairs_v1 (
  room TEXT PRIMARY KEY NOT NULL CHECK(length(room)=32),
  owner TEXT NOT NULL UNIQUE REFERENCES accounts_v1(id) ON DELETE CASCADE,
  scan_hash TEXT NOT NULL CHECK(length(scan_hash)=64),
  expires INTEGER NOT NULL,
  phone TEXT CHECK(length(phone)=87),
  receipt TEXT CHECK(length(receipt)=64),
  trusted INTEGER CHECK(trusted IN (0,1)),
  grant_hash TEXT CHECK(length(grant_hash)=64),
  envelope TEXT CHECK(length(envelope)=102),
  accepted INTEGER
);
CREATE INDEX IF NOT EXISTS pair_expiry_v1 ON login_pairs_v1(expires);
CREATE TABLE IF NOT EXISTS login_devices_v1 (
  room TEXT PRIMARY KEY NOT NULL CHECK(length(room)=32),
  owner TEXT NOT NULL REFERENCES accounts_v1(id) ON DELETE CASCADE,
  grant_hash TEXT NOT NULL UNIQUE CHECK(length(grant_hash)=64),
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS device_owner_v1 ON login_devices_v1(owner);
CREATE INDEX IF NOT EXISTS device_expiry_v1 ON login_devices_v1(expires);
-- A single guarded update redeems the envelope and atomically erases it.
CREATE TRIGGER IF NOT EXISTS pair_accept_v1 AFTER UPDATE OF accepted ON login_pairs_v1
WHEN OLD.accepted IS NULL AND NEW.accepted IS NOT NULL BEGIN
  INSERT INTO login_devices_v1(room,owner,grant_hash,created,expires)
    VALUES(NEW.room,NEW.owner,NEW.grant_hash,NEW.accepted,
      NEW.accepted + CASE NEW.trusted WHEN 1 THEN 2592000000 ELSE 86400000 END);
  DELETE FROM login_pairs_v1 WHERE room=NEW.room;
END;
CREATE TRIGGER IF NOT EXISTS pair_rotate_v1 AFTER UPDATE OF proof ON accounts_v1
WHEN NEW.proof<>OLD.proof BEGIN
  DELETE FROM login_pairs_v1 WHERE owner=NEW.id;
  DELETE FROM login_devices_v1 WHERE owner=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS pair_remove_v1 AFTER DELETE ON accounts_v1 BEGIN
  DELETE FROM login_pairs_v1 WHERE owner=OLD.id;
  DELETE FROM login_devices_v1 WHERE owner=OLD.id;
END;

-- v47. A screen has no account until a signed-in browser scans it. The
-- receiving tab keeps a separate secret that is never included in the QR.
CREATE TABLE IF NOT EXISTS login_screens_v1 (
  room TEXT PRIMARY KEY NOT NULL CHECK(length(room)=32),
  poll_hash TEXT NOT NULL CHECK(length(poll_hash)=64),
  scan_hash TEXT NOT NULL CHECK(length(scan_hash)=64),
  trusted INTEGER NOT NULL CHECK(trusted IN (0,1)),
  expires INTEGER NOT NULL,
  owner TEXT UNIQUE REFERENCES accounts_v1(id) ON DELETE CASCADE,
  issuer TEXT CHECK(length(issuer) IN (0,32)),
  issuer_end INTEGER,
  phone TEXT CHECK(length(phone)=87),
  receipt TEXT CHECK(length(receipt)=64),
  ready INTEGER NOT NULL DEFAULT 0 CHECK(ready IN (0,1)),
  grant_hash TEXT CHECK(length(grant_hash)=64),
  envelope TEXT CHECK(length(envelope)=102),
  accepted INTEGER
);
CREATE INDEX IF NOT EXISTS screen_expiry_v1 ON login_screens_v1(expires);
CREATE INDEX IF NOT EXISTS screen_issuer_v1 ON login_screens_v1(issuer);
-- A verified QR device can confirm a screen while its own grant remains
-- active. It never gets the owner's password-derived service credential.
CREATE TABLE IF NOT EXISTS login_signers_v1 (
  room TEXT PRIMARY KEY NOT NULL REFERENCES login_devices_v1(room) ON DELETE CASCADE
);
CREATE TRIGGER IF NOT EXISTS screen_accept_v1 AFTER UPDATE OF accepted ON login_screens_v1
WHEN OLD.accepted IS NULL AND NEW.accepted IS NOT NULL BEGIN
  INSERT INTO login_devices_v1(room,owner,grant_hash,created,expires)
    VALUES(NEW.room,NEW.owner,NEW.grant_hash,NEW.accepted,
      MIN(NEW.issuer_end,NEW.accepted + CASE NEW.trusted WHEN 1 THEN 2592000000 ELSE 86400000 END));
  DELETE FROM login_screens_v1 WHERE room=NEW.room;
END;
CREATE TRIGGER IF NOT EXISTS screen_stop_v1 AFTER DELETE ON login_devices_v1 BEGIN
  DELETE FROM login_signers_v1 WHERE room=OLD.room;
  DELETE FROM login_screens_v1 WHERE issuer=OLD.room;
END;
CREATE TRIGGER IF NOT EXISTS screen_rotate_v1 AFTER UPDATE OF proof ON accounts_v1
WHEN NEW.proof<>OLD.proof BEGIN
  DELETE FROM login_screens_v1 WHERE owner=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS screen_remove_v1 AFTER DELETE ON accounts_v1 BEGIN
  DELETE FROM login_screens_v1 WHERE owner=OLD.id;
END;

-- v48. One independent encrypted feed. Only verifiers, a wrapped browser
-- key and the latest ciphertext are kept. Nothing is allocated per visitor.
CREATE TABLE IF NOT EXISTS steam_private_v1 (
  slot INTEGER PRIMARY KEY CHECK(slot=1),
  ingress TEXT NOT NULL CHECK(length(ingress)=64),
  key_tag TEXT NOT NULL CHECK(length(key_tag)=64),
  claim TEXT CHECK(length(claim)=64),
  deadline INTEGER NOT NULL CHECK(deadline>0),
  owner TEXT UNIQUE REFERENCES accounts_v1(id) ON DELETE CASCADE,
  wrapped TEXT NOT NULL CHECK(length(wrapped) BETWEEN 80 AND 256),
  stamp INTEGER NOT NULL DEFAULT 0,
  payload TEXT CHECK(length(payload) BETWEEN 48 AND 1320000),
  CHECK((owner IS NULL AND claim IS NOT NULL) OR
        (owner IS NOT NULL AND claim IS NULL)),
  CHECK((payload IS NULL AND stamp=0) OR (payload IS NOT NULL AND stamp>0))
);
