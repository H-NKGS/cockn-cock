// Organisers (PLATFORM.md 인증, ROLES.md 1단계): members with the 운영 권한, issued by the 총괄 in the console or by
// another organiser of the same club. scope is a club's API env (DB, CLUB_SCOPE, CLUB_AUTH_PEPPER), as
// worker/scope.mjs makes it.
import {
  ApiError, adminSessionAge, birthdayDigits, currentSeconds, makeMemberCredential, matchingCredentials, membersNamed, rosterOpenEvents, sql,
} from './auth.mjs';

export function organizerName(value) {
  const name = typeof value === 'string' ? value.trim().normalize('NFC') : '';
  if (!name || name.length > 60 || name.includes('\0')) throw new ApiError(400, '운영진 성함을 60자 이내로 입력해 주세요.');
  return name;
}

// Every organiser's number is their birthday until they choose their own (사용자 결정 2026-11-29: no random numbers).
// A member of the same name already signing in with those digits stops it (auth.mjs refuses such a pair).
async function birthdayFor(scope, name, birthday, except = null) {
  const members = (await membersNamed(scope, name)).filter(row => row.id !== except);
  if ((await matchingCredentials(scope, members, birthday, true)).length) {
    throw new ApiError(409, '같은 이름의 다른 회원이 이 생년월일로 로그인해요. 회원 목록을 확인해 주세요.');
  }
  return birthday;
}

const yearOf = digits => {
  const year = Number(digits.slice(0, 2));
  const now = Number(new Date().getUTCFullYear().toString().slice(2));
  return year + (year > now - 10 ? 1900 : 2000);
};

export async function listOrganizers(scope) {
  const { results } = await sql(scope.DB, `
    SELECT id, name, must_change, birthday IS NOT NULL AS has_birthday FROM members WHERE club_id = ? AND active = 1 AND organizer = 1 ORDER BY name, id
  `, scope.CLUB_SCOPE).all();
  return results.map(row => ({ id: row.id, name: row.name, mustChange: Boolean(row.must_change), hasBirthday: Boolean(row.has_birthday) }));
}

// A new member with the 운영 권한, signing in first with their birthday. A member of the same name is never given the 운영 권한 here:
// two people can share a name (turning it on for an existing member is the 회원 관리 screen's, ROLES.md 2단계).
export async function issueOrganizer(scope, name, birthdayInput) {
  const birthday = await birthdayFor(scope, name, birthdayDigits(birthdayInput));
  const { hash, salt, version } = await makeMemberCredential(scope, birthday);
  const id = crypto.randomUUID();
  const [added] = await scope.DB.batch([
    sql(scope.DB, `
      INSERT INTO members (id, club_id, name, credential_salt, credential_hash, credential_version, must_change, organizer, birthday, birth_year)
      SELECT ?, ?, ?, ?, ?, ?, 1, 1, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM members WHERE club_id = ? AND name = ? AND active = 1 AND organizer = 1)
    `, id, scope.CLUB_SCOPE, name, salt, hash, version, birthday, yearOf(birthday), scope.CLUB_SCOPE, name),
    // Organisers vote too: like a new member, they join every open event's roster.
    rosterOpenEvents(scope.DB, scope.CLUB_SCOPE, id)
  ]);
  if (!added.meta.changes) throw new ApiError(409, '같은 이름의 운영진이 이미 있어요. 비밀번호 재설정을 써 주세요.');
  return { id, name };
}

// The 운영 권한 for someone already on the 회원 명단 (ROLES.md 2단계): the same account, id and PIN. One who signs in with
// a birthday or a temporary number opens the 운영 메뉴 only after setting their own (api.mjs refuses until then). They
// stay signed in, but no longer than an organiser's sign-in lasts (auth.mjs adminSessionAge, 180 days like a member's
// since 환씨 결정 2026-12-11). As when issuing, a second
// organiser of the same name is refused.
export async function grantOrganizer(scope, id) {
  const row = await sql(scope.DB, 'SELECT name, organizer FROM members WHERE id = ? AND club_id = ? AND active = 1',
    id, scope.CLUB_SCOPE).first();
  if (!row) throw new ApiError(404, '운영 권한을 켤 활동 회원을 찾을 수 없어요.');
  if (row.organizer) throw new ApiError(409, '이미 운영진이에요.');
  const [granted] = await scope.DB.batch([
    sql(scope.DB, `
      UPDATE members SET organizer = 1 WHERE id = ? AND club_id = ? AND active = 1 AND organizer = 0
        AND NOT EXISTS (SELECT 1 FROM members WHERE club_id = ? AND name = ? AND active = 1 AND organizer = 1)
    `, id, scope.CLUB_SCOPE, scope.CLUB_SCOPE, row.name),
    sql(scope.DB, `UPDATE sessions SET expires_at = MIN(expires_at, ?)
      WHERE member_id = ? AND club_id = ? AND EXISTS (SELECT 1 FROM members WHERE id = ? AND club_id = ? AND organizer = 1)`,
    currentSeconds() + adminSessionAge, id, scope.CLUB_SCOPE, id, scope.CLUB_SCOPE),
  ]);
  if (!granted.meta.changes) throw new ApiError(409, '같은 이름의 운영진이 이미 있어요.');
  return { id, name: row.name };
}

// Back to their stored birthday (or the digits given, kept from then on, when none is stored); their sessions and
// PIN-change attempts end at once.
export async function reissueOrganizer(scope, id, birthdayInput) {
  const row = await sql(scope.DB, 'SELECT name, birthday FROM members WHERE id = ? AND club_id = ? AND active = 1 AND organizer = 1',
    id, scope.CLUB_SCOPE).first();
  if (!row) throw new ApiError(404, '운영진을 찾을 수 없어요.');
  const given = typeof birthdayInput === 'string' && birthdayInput.trim() ? birthdayDigits(birthdayInput) : null;
  if (!given && !row.birthday) throw new ApiError(409, '저장된 생년월일이 없어요. 생년월일 6자리를 입력해 주세요.');
  const birthday = await birthdayFor(scope, row.name, given ?? row.birthday, id);
  const { hash, salt, version } = await makeMemberCredential(scope, birthday);
  const [updated] = await scope.DB.batch([
    sql(scope.DB, `UPDATE members SET credential_salt = ?, credential_hash = ?, credential_version = ?, must_change = 1,
        birthday = ?, birth_year = COALESCE(birth_year, ?)
      WHERE id = ? AND club_id = ? AND active = 1 AND organizer = 1`, salt, hash, version, birthday, yearOf(birthday), id, scope.CLUB_SCOPE),
    // Every statement names the club: an id from another club must change nothing there, sessions included.
    sql(scope.DB, 'DELETE FROM sessions WHERE member_id = ? AND club_id = ?', id, scope.CLUB_SCOPE),
    sql(scope.DB, 'DELETE FROM attempts WHERE key IN (?, ?)', 'pin-member:' + id, 'pin-organizer:' + id)
  ]);
  if (!updated.meta.changes) throw new ApiError(409, '운영진 정보가 바뀌었어요. 목록을 다시 열어 주세요.');
  return { id, name: row.name, birthday };
}

// Only the 운영 권한 goes: they stay a member and sign in with the same PIN. Their sessions end at once. The check comes
// first: sessions are member sessions now, so an id that is not an organiser must sign no member out.
export async function retireOrganizer(scope, id) {
  const row = await sql(scope.DB, 'SELECT name FROM members WHERE id = ? AND club_id = ? AND organizer = 1',
    id, scope.CLUB_SCOPE).first();
  if (!row) throw new ApiError(404, '운영진을 찾을 수 없어요.');
  await scope.DB.batch([
    sql(scope.DB, 'UPDATE members SET organizer = 0 WHERE id = ? AND club_id = ? AND organizer = 1', id, scope.CLUB_SCOPE),
    sql(scope.DB, 'DELETE FROM sessions WHERE member_id = ? AND club_id = ?', id, scope.CLUB_SCOPE)
  ]);
  return { id, name: row.name };
}
