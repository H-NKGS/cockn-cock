-- 투표 선택지 (환씨 결정 2026-12-09, FLOW.md 17): 일정은 일정이고 투표는 그 일정에 붙이는 선택 사항이다.
--
-- events.vote_enabled: 투표 받기 (1 on, 0 off). Every saved event takes votes, as it did.
-- events.vote_options: the 참석 선택지 in order, a JSON array of {"key", "label", "time"} (1~4 of them; 불참 is always
--   added and never stored). key is o1~o4, fixed for the life of an option so its answers stay with it when another is
--   added or removed; time is "HH:MM" or "". Every saved event gets 선발 (early_time) as o1 and 후발 (late_time) as o2.
-- early_time and late_time stay (not read any more; written as a mirror, worker/api.mjs eventParams) so that going back to
--   the previous code still finds them.
--
-- votes.slot allowed only 'early', 'late', 'no' (a CHECK, which SQLite cannot change in place), so the table is rebuilt:
-- early becomes o1, late o2, no stays no. rowid and signup_order are copied as they are, because 정원·대기 order is
-- COALESCE(signup_order, rowid) (0012). The triggers of 0012 are dropped first (the one on events reads votes, and a
-- rename checks it) and created again unchanged.
ALTER TABLE events ADD COLUMN vote_enabled INTEGER NOT NULL DEFAULT 1 CHECK (vote_enabled IN (0, 1));
ALTER TABLE events ADD COLUMN vote_options TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(vote_options));
UPDATE events SET vote_options = json_array(
  json_object('key', 'o1', 'label', '선발', 'time', early_time),
  json_object('key', 'o2', 'label', '후발', 'time', late_time)
);

DROP TRIGGER remove_inactive_signups_at_capacity;
DROP TRIGGER vote_signup_update;
DROP TRIGGER vote_signup_insert;

CREATE TABLE votes_next (
  event_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  slot TEXT NOT NULL CHECK (slot IN ('o1', 'o2', 'o3', 'o4', 'no')),
  lunch INTEGER NOT NULL CHECK (lunch IN (0, 1)),
  signup_order INTEGER,
  PRIMARY KEY (event_id, member_id),
  FOREIGN KEY (event_id, member_id) REFERENCES roster(event_id, member_id) ON DELETE CASCADE
);
INSERT INTO votes_next (rowid, event_id, member_id, slot, lunch, signup_order)
  SELECT rowid, event_id, member_id, CASE slot WHEN 'early' THEN 'o1' WHEN 'late' THEN 'o2' ELSE 'no' END, lunch, signup_order
  FROM votes;
DROP TABLE votes;
ALTER TABLE votes_next RENAME TO votes;

-- 0012, unchanged.
CREATE TRIGGER vote_signup_insert AFTER INSERT ON votes
WHEN NEW.slot <> 'no'
BEGIN
  UPDATE votes SET signup_order = (
    SELECT COALESCE(MAX(COALESCE(signup_order, rowid)), 0) + 1 FROM votes
    WHERE event_id = NEW.event_id AND slot <> 'no'
  ) WHERE event_id = NEW.event_id AND member_id = NEW.member_id;
END;

CREATE TRIGGER vote_signup_update AFTER UPDATE OF slot ON votes
WHEN OLD.slot = 'no' AND NEW.slot <> 'no'
BEGIN
  UPDATE votes SET signup_order = (
    SELECT COALESCE(MAX(COALESCE(signup_order, rowid)), 0) + 1 FROM votes
    WHERE event_id = NEW.event_id AND slot <> 'no'
  ) WHERE event_id = NEW.event_id AND member_id = NEW.member_id;
END;

CREATE TRIGGER remove_inactive_signups_at_capacity AFTER UPDATE OF capacity, date ON events
WHEN NEW.capacity IS NOT NULL AND NEW.date >= date('now', '+9 hours')
  AND (OLD.capacity IS NULL OR OLD.date < date('now', '+9 hours'))
BEGIN
  DELETE FROM votes WHERE event_id = NEW.id AND slot <> 'no'
    AND EXISTS (SELECT 1 FROM members m WHERE m.id = votes.member_id AND m.club_id = NEW.club_id AND m.active = 0);
END;
