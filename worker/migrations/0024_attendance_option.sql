-- 출석 체크 옵션 (환씨 결정 2026-12-11, FLOW.md 21): whether an event takes 출석 체크. Off: no 출석 체크 tab, and its
-- attendance counts in neither the 반기 집계 nor 내 기록. Only a column is added; no saved row changes. Every event
-- already there keeps 출석 체크 on (1), as does a new one unless the 일정 창 turns it off.
ALTER TABLE events ADD COLUMN attendance_enabled INTEGER NOT NULL DEFAULT 1 CHECK (attendance_enabled IN (0, 1));
