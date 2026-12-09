-- 식사 옵션 (환씨 결정 2026-12-09, FLOW.md 16): whether an event also asks 식사 함께해요. Only a column is added; no saved
-- row changes. Every event saved before this is 1, so it shows as it did (its 점심 answers kept). New events start at 0
-- (the server's default, worker/api.mjs validateEvent); 일정 수정 and 다음 주 일정 keep the event's value. While it is 0
-- the answers already given stay in votes.lunch, hidden from every count and list, and a new answer saves lunch as 0.
ALTER TABLE events ADD COLUMN meal_vote INTEGER NOT NULL DEFAULT 1 CHECK (meal_vote IN (0, 1));
