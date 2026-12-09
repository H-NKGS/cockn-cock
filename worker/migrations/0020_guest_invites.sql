-- 게스트 신청 (사용자 결정 2026-12-09, FLOW.md 14): a member who answered 참석 adds the guests they bring, up to two, as
-- 신청 for the organisers to confirm. Only columns are added; no saved row changes.
-- Who brings the guest, by member id. The old free-text invited_by stays as it is (organisers still type a name there);
-- a member's own request fills this instead. Deleting the member (회원 삭제) leaves the guest with no inviter.
ALTER TABLE guests ADD COLUMN invited_member_id TEXT REFERENCES members(id) ON DELETE SET NULL;
-- 게스트 비용 안내 (모임 규칙): won per guest, NULL for none set (the line is then hidden), and one line on how to pay
-- (e.g. 당일 현장에서 운영진에게). Never an account number (PRODUCT.md 개인정보).
ALTER TABLE clubs ADD COLUMN guest_fee_won INTEGER CHECK (guest_fee_won BETWEEN 0 AND 1000000);
ALTER TABLE clubs ADD COLUMN guest_fee_how TEXT NOT NULL DEFAULT '' CHECK (length(guest_fee_how) <= 40);
