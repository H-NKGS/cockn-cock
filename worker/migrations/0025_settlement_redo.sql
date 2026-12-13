-- 정산 개편 (환씨 결정 2026-12-11, FLOW.md 23). Only columns are added; no saved row changes.
-- 대타: whose turn a member stood in for (줄서기 → 대타 → 회원 고르기). NULL for 직접 줄서기, 별도 승인 and every row so far.
ALTER TABLE attendance ADD COLUMN substitute_for TEXT REFERENCES members(id) ON DELETE SET NULL;
-- 게스트 성별: '' is 미입력 (every guest so far), counted apart in the 정산 글.
ALTER TABLE guests ADD COLUMN gender TEXT NOT NULL DEFAULT '' CHECK (gender IN ('', 'male', 'female'));
-- 정산 콕: 이전 잔여콕 (opening_shuttles) + 당일 잔여콕 (day_shuttles) = 합계 (remaining_singles, the next 정산's 이전).
-- NULL marks a record of an earlier form (이전 이월·추가·사용, or 낱개·타), which is shown as it was saved.
ALTER TABLE settlements ADD COLUMN day_shuttles INTEGER CHECK (day_shuttles >= 0);
