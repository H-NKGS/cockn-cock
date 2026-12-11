-- 기본 신청 정원 (환씨 결정 2026-12-10, FLOW.md 19): the 정원 a new event's 일정 창 starts at, set under 모임 규칙. Only a
-- column is added; no saved row changes. Every club starts at 20; NULL is 정원 없이 받기. The same 1 to 10000 as an event's
-- own 정원 (worker/api.mjs validateEvent). Events keep the 정원 they were saved with.
ALTER TABLE clubs ADD COLUMN default_capacity INTEGER DEFAULT 20 CHECK (default_capacity IS NULL OR default_capacity BETWEEN 1 AND 10000);
