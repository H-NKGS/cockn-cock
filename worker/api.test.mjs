import { strict as assert } from 'node:assert';
import { readdir, readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { handleApi } from './api.mjs';
import { createHash } from 'node:crypto';
import { credentialHash } from './auth.mjs';

const migrationFolder = new URL('./migrations/', import.meta.url);
const migrations = await Promise.all((await readdir(migrationFolder)).filter(file => file.endsWith('.sql')).sort()
  .map(file => readFile(new URL(file, migrationFolder), 'utf8')));
const origin = 'https://club.test';
const adminId = 'fixture-organizer';
const adminPin = '583471';

function makeDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  for (const migration of migrations) sqlite.exec(migration);
  let pauseAfterRead;
  return {
    onRead(callback) { pauseAfterRead = callback; },
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      function bind(...args) {
        return {
          bind,
          all: async () => ({ results: statement.all(...args) }),
          first: async () => {
            const row = statement.get(...args) ?? null;
            if (pauseAfterRead) await pauseAfterRead(sql);
            return row;
          },
          run: async () => statement.columns().length
            ? { results: statement.all(...args), meta: { changes: 0 } }
            : { results: [], meta: { changes: statement.run(...args).changes } }
        };
      }
      return bind();
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => sqlite.close()
  };
}

function setup(t) {
  const DB = makeDatabase();
  t.after(() => DB.close());
  const env = {
    DB, CLUB_SCOPE: 'suncok19', CLUB_ADMIN_ID: adminId, CLUB_ADMIN_PIN: adminPin,
    CLUB_AUTH_PEPPER: 'local-test-cryptographic-pepper-not-a-hosted-secret'
  };
  function client(ip = '203.0.113.10') {
    let cookie = '';
    let setCookie = '';
    let setCookies = [];
    const jar = new Map();
    return {
      get cookie() { return cookie; },
      get setCookie() { return setCookie; },
      get setCookies() { return setCookies; },
      async request(path, {method = 'GET', body, expect = 200, requestOrigin = origin, headerCookie = cookie} = {}) {
        const headers = {'CF-Connecting-IP': ip, 'Cookie': headerCookie};
        if (body !== undefined) {
          headers.Origin = requestOrigin;
          headers['Content-Type'] = 'application/json';
        }
        const response = await handleApi(new Request(origin + path, {
          method, headers, ...(body !== undefined && {body: JSON.stringify(body)})
        }), env);
        const payload = await response.json();
        const responseExpected = Array.isArray(expect) ? expect : [expect];
        assert.ok(responseExpected.includes(response.status), method + ' ' + path + ': expected ' + expect
          + ', received ' + response.status + ' for ' + JSON.stringify(payload));
        assert.match(response.headers.get('cache-control') ?? '', /no-store/);
        if (response.headers.has('set-cookie')) {
          setCookies = response.headers.getSetCookie();
          const [header] = setCookies;
          setCookie = header;
          // A browser keeps every cookie by name: the session and, after a sign-in, the 기기 기억 note.
          for (const each of setCookies) {
            assert.match(each, /HttpOnly/);
            assert.match(each, /Secure/);
            assert.match(each, /SameSite=Lax/);
            const [pair] = each.split(';');
            const name = pair.slice(0, pair.indexOf('='));
            jar.set(name, /Max-Age=0(;|$)/.test(each) ? null : pair);
          }
          cookie = [...jar.values()].filter(Boolean).join('; ');
        }
        return payload;
      },
      login(name, credential, expect = 200, as) {
        return this.request('/api/login', {method:'POST', body:{name, credential, ...(as && {as})}, expect});
      },
      adminLogin({ id = adminId, pin = adminPin, expect = 200 } = {}) {
        return this.login(id, pin, expect);
      }
    };
  }
  return { DB, client, env };
}

// 새 일정은 지금 이후로만 만들어진다 (api.mjs addEvent). A past event for a record is made ahead and moved back with
// 일정 수정, as an organiser would fix a record.
async function pastEvent(admin, body) {
  const {date} = futureEvent();
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...body, date, deadline:date + 'T00:00', open:false}});
  return admin.request('/api/admin/events/' + event.id, {method:'PATCH', body});
}

function futureEvent() {
  const local = new Date(Date.now() + 9 * 60 * 60 * 1000);
  local.setUTCDate(local.getUTCDate() + 2);
  const date = local.toISOString().slice(0, 10);
  return {
    title:'가상 일요 운동', date, time:'10:00', endTime:'13:00', place:'가상 운동장',
    deadline:date + 'T09:00', earlyTime:'09:30', lateTime:'09:50',
    notes:'공개 예시 안내', published:true, open:true, mealVote:true
  };
}

test('birthday sign-in opens the vote and PIN or reset rotates the member credential', async t => {
  const {DB, client} = setup(t);
  const admin = client();
  const visitor = client();
  await visitor.request('/api/admin', {expect:401});
  assert.equal((await admin.adminLogin()).user.role, 'admin');

  const member = await admin.request('/api/admin/members', {
    method:'POST', expect:201, body:{name:'가상 회원 가', birthday:'19880517'}
  });
  assert.deepEqual(Object.keys(member), ['member']);
  // The organiser from the secrets is a member with the 운영 권한 (ROLES.md 1단계); one member was added.
  assert.deepEqual((await DB.prepare('SELECT organizer, COUNT(*) AS count FROM members GROUP BY organizer ORDER BY organizer').all()).results
    .map(row => ({...row})), [{organizer:0, count:1}, {organizer:1, count:1}]);
  const {event} = await admin.request('/api/admin/events', {method:'POST', body:futureEvent(), expect:201});
  // Before sign-in (사용자 결정, 2026-11-26): when it is and its deadline show; the place, the notes, the member's own
  // answer and 내 기록 wait for sign-in, and answering needs it.
  const before = await visitor.request('/api/public');
  assert.deepEqual([before.events[0].title, before.events[0].deadline, before.events[0].place, before.events[0].eligible, before.record],
    [event.title, event.deadline, null, false, null]);
  const anonymousEvent = (await visitor.request('/api/public/vote/' + event.id)).event;
  assert.deepEqual([anonymousEvent.date, anonymousEvent.canVote, anonymousEvent.place, anonymousEvent.notes], [event.date, true, null, null]);
  await visitor.request('/api/votes/' + event.id, {expect:401});
  await visitor.request('/api/votes/' + event.id, {method:'PUT', body:{slot:'o1', lunch:false}, expect:401});
  const name = member.member.name;
  assert.equal((await visitor.login(name.normalize('NFD'), '19880517')).user.mustChange, true);
  const publicEvent = (await visitor.request('/api/public/vote/' + event.id)).event;
  assert.equal(publicEvent.title, event.title);
  assert.equal(publicEvent.canVote, true);
  assert.deepEqual([publicEvent.place, publicEvent.notes], [event.place, event.notes]);
  // Lunch shows only as the counts' total (응답 현황), never as anyone's own choice.
  const {counts, ...shownEvent} = publicEvent;
  assert.deepEqual(Object.keys(counts), ['o1', 'o2', 'o3', 'o4', 'no', 'lunch']);
  assert.doesNotMatch(JSON.stringify(shownEvent), /가상 회원|19880517|memberCode|roster|lunch/);
  assert.equal((await visitor.request('/api/votes/' + event.id)).vote, null);
  await visitor.request('/api/votes/' + event.id, {method:'PUT', body:{slot:'o2', lunch:true}});
  const listed = (await visitor.request('/api/public')).events.find(item => item.id === event.id);
  assert.deepEqual([listed.open, listed.eligible, listed.mySlot], [true, true, 'o2']);
  const {counts: listedCounts, ...listedEvent} = listed;
  assert.deepEqual(listedCounts, {o1:0, o2:1, o3:0, o4:0, no:0, lunch:1});
  assert.doesNotMatch(JSON.stringify(listedEvent), /가상 회원|lunch|roster/);
  await visitor.request('/api/pin', {method:'POST', body:{currentPin:'19880517', newPin:'19880517'}, expect:400});
  await visitor.request('/api/pin', {method:'POST', body:{currentPin:'000537', newPin:'684270'}, expect:400});
  const previousCookie = visitor.cookie;
  assert.equal((await visitor.request('/api/pin', {
    method:'POST', body:{currentPin:'19880517', newPin:'684270'}
  })).user.mustChange, false);
  assert.notEqual(visitor.cookie, previousCookie);
  await client().login(name, '19880517', 401);
  assert.equal((await client().login(name, '684270')).user.id, member.member.id);
  await visitor.request('/api/votes/' + event.id, {expect:401, headerCookie:previousCookie});
  // Signed in as a member without the 운영 권한 (ROLES.md 1단계).
  await visitor.request('/api/admin', {expect:403});

  assert.deepEqual((await visitor.request('/api/votes/' + event.id)).vote, { slot:'o2', lunch:true });
  await visitor.request('/api/votes/' + event.id, {
    method:'PUT', body:{slot:'o1', lunch:true}, requestOrigin:'https://unrelated.test', expect:403
  });
  await visitor.request('/api/votes/' + event.id, {method:'PUT', body:{slot:'o1', lunch:true}});
  await visitor.request('/api/votes/' + event.id, {method:'PUT', body:{slot:'o2', lunch:false}});
  const details = await admin.request('/api/admin/events/' + event.id);
  // The organiser is on the roster too: a member with the 운영 권한 (ROLES.md 1단계).
  assert.equal(details.roster.length, 2);
  const answered = details.roster.find(row => row.id === member.member.id);
  assert.equal(answered.slot, 'o2');
  assert.equal(answered.lunch, false);
  assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM votes').first()).count, 1);

  await admin.request('/api/admin/events/' + event.id, {method:'PATCH', body:{open:false}});
  await visitor.request('/api/votes/' + event.id, {method:'PUT', body:{slot:'o1', lunch:true}, expect:409});
  await admin.request('/api/admin/events/' + event.id + '/votes/' + member.member.id, {
    method:'PUT', body:{slot:'o1', lunch:true}
  });
  assert.deepEqual((await visitor.request('/api/votes/' + event.id)).vote, {slot:'o1', lunch:true});

  // An organiser cannot reset their own number (it would lock them out); 번호 바꾸기 is the way.
  const me = (await admin.request('/api/session')).user;
  await admin.request('/api/admin/members/' + me.id + '/reset', {method:'POST', body:{}, expect:409});
  // 비밀번호 재설정 puts the member back on their stored birthday (사용자 결정 2026-11-29), ends their sign-ins and asks
  // for their own number again; the organiser sees the stored digits on the member's page.
  assert.equal((await admin.request('/api/admin/members/' + member.member.id)).member.birthday, '880517');
  const reset = await admin.request('/api/admin/members/' + member.member.id + '/reset', {method:'POST', body:{}});
  await visitor.request('/api/votes/' + event.id, {expect:401});
  assert.deepEqual(reset, {name: member.member.name});
  await visitor.login(name, '684270', 401);
  assert.equal((await visitor.login(name, '880517')).user.mustChange, true);
  // A member with no stored birthday (registered before 0017) needs the digits once; they are kept from then on.
  await DB.prepare('UPDATE members SET birthday = NULL WHERE id = ?').bind(member.member.id).run();
  await admin.request('/api/admin/members/' + member.member.id + '/reset', {method:'POST', body:{}, expect:409});
  await admin.request('/api/admin/members/' + member.member.id + '/reset', {method:'POST', body:{birthday:'880517'}});
  assert.equal((await admin.request('/api/admin/members/' + member.member.id)).member.birthday, '880517');
});

test('credential limits are tracked before verification for name and source address', async t => {
  const {client} = setup(t);
  const admin = client('203.0.113.11');
  await admin.adminLogin();
  const {member} = await admin.request('/api/admin/members', {
    method:'POST', expect:201, body:{name:'가상 회원 나', birthday:'19770210'}
  });
  const failedMember = client('203.0.113.20');
  for (let i = 0; i < 5; i++) await failedMember.login(member.name, '000001', 401);
  await failedMember.login(member.name, '19770210', 429);
  assert.equal((await client('203.0.113.30').login(member.name, '19770210')).user.id, member.id);

  const repeated = client('203.0.113.31');
  for (let i = 0; i < 30; i++) await repeated.login('등록하지 않은 예시 ' + i, '000001', 401);
  await repeated.login(member.name, '000001', 429);
  const failedAdmin = client('203.0.113.32');
  for (let i = 0; i < 5; i++) await failedAdmin.adminLogin({ pin:'583470', expect:401 });
  await failedAdmin.adminLogin({ expect:429 });
  assert.equal((await client('203.0.113.33').adminLogin()).user.role, 'admin');
});

test('same-name records use their own credentials and identical matches are denied', async t => {
  const {DB, client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const name = '가상 동명이인';
  async function add(birthday) {
    return (await admin.request('/api/admin/members', {
      method:'POST', expect:201, body:{name, birthday}
    })).member;
  }
  const first = await add('19870714');
  const second = await add('19860916');
  assert.equal((await client().login(name, '19870714')).user.id, first.id);
  assert.equal((await client().login(name, '19860916')).user.id, second.id);
  await admin.request('/api/admin/members', {
    method:'POST', expect:409, body:{name, birthday:'19870714'}
  });
  await admin.request('/api/admin/members/' + first.id, {method:'PATCH', body:{active:false}});
  await admin.request('/api/admin/members', {method:'POST', expect:409, body:{name, birthday:'19870714'}});
  await admin.request('/api/admin/members/' + first.id, {method:'PATCH', body:{active:true}});
  assert.equal((await client().login(name, '19870714')).user.id, first.id);
  const duplicate = await add('19850812');
  // Model an ambiguous legacy pair from before duplicate registration checks.
  const stored = await DB.prepare(
    'SELECT credential_salt, credential_hash FROM members WHERE id = ?'
  ).bind(first.id).first();
  await DB.prepare('UPDATE members SET credential_salt = ?, credential_hash = ? WHERE id = ?')
    .bind(stored.credential_salt, stored.credential_hash, duplicate.id).run();
  await client().login(name, '19870714', 401);
  await admin.request('/api/admin/members/' + duplicate.id + '/reset', {method:'POST', body:{}});
  assert.equal((await client().login(name, '19870714')).user.id, first.id);
  assert.equal((await client().login(name, '19850812')).user.id, duplicate.id);
});

// 성함 띄어쓰기 (DESIGN.md 6 UX 점검표 18 포스텔의 법칙): spaces inside a name neither stop sign-in nor tell two members
// apart, and the spellings share one attempt budget.
test('spaces inside a name neither stop sign-in nor make a second login for it', async t => {
  const {client} = setup(t);
  const admin = client('203.0.113.40');
  await admin.adminLogin();
  const {member} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name:'가상홍길동', birthday:'19740612'}});
  for (const typed of ['가상 홍길동', ' 가상 홍 길동 ', '가상홍　길동']) {
    assert.equal((await client('203.0.113.41').login(typed, '19740612')).user.id, member.id);
  }
  await admin.request('/api/admin/members', {method:'POST', expect:409, body:{name:'가상 홍 길동', birthday:'19740612'}});
  const spaced = client('203.0.113.42');
  for (let i = 0; i < 5; i++) await spaced.login(i % 2 ? '가상 홍길동' : '가상홍 길동', '000001', 401);
  await spaced.login('가상홍길동', '19740612', 429);
});

test('shared login assigns role and cookie lifetime on the server', async t => {
  const {DB, client, env} = setup(t);
  const admin = client();
  await admin.request('/api/login', {method:'POST', body:{memberCode:'admin', credential:adminPin}, expect:400});
  const wrongId = await admin.adminLogin({ id:'wrong-operator', expect:401 });
  const wrongPin = await admin.adminLogin({ pin:'583470', expect:401 });
  assert.deepEqual(wrongId, wrongPin);
  await admin.request('/api/login', {method:'POST', body:{name:adminId, credential:adminPin}, requestOrigin:'https://unrelated.test', expect:403});
  const {user: organizer} = await admin.adminLogin();
  // One account, one session (ROLES.md 1단계): the organiser signs in with the member cookie, kept 180 days like a member's.
  assert.match(admin.setCookie, /^__Host-suncok19-member=/);
  assert.match(admin.setCookie, /Max-Age=15552000/);
  const lifetime = (await DB.prepare('SELECT expires_at - unixepoch() AS seconds FROM sessions WHERE member_id = ?').bind(organizer.id).first()).seconds;
  assert.ok(lifetime <= 15552000 && lifetime >= 15551999);
  assert.equal((await admin.request('/api/admin/session')).user.role, 'admin');
  // The same session opens the member screens: organisers vote too, and the member home shows their own 내 기록.
  assert.deepEqual((await admin.request('/api/session')).user, {...organizer, role:'member'});
  assert.notEqual((await admin.request('/api/public')).record, null);
  await admin.request('/api/admin/login', {method:'POST', body:{adminId, credential:adminPin}, expect:404});
  const sharedName = await admin.request('/api/admin/members', {
    method:'POST', expect:201, body:{name:adminId, birthday:'19890810'}
  });
  const memberWithSharedName = client();
  assert.equal((await memberWithSharedName.login(adminId, '19890810')).user.id, sharedName.member.id);
  // Signed in, but without the 운영 권한.
  await memberWithSharedName.request('/api/admin', {expect:403});
  assert.equal((await memberWithSharedName.request('/api/admin/session')).user, null);

  const {member} = await admin.request('/api/admin/members', {
    method:'POST', expect:201, body:{name:'가상 별도 로그인 회원', birthday:'19890810'}
  });
  const memberClient = client();
  // Asking for the 운영 화면 does not give it.
  assert.equal((await memberClient.request('/api/login', {
    method:'POST', body:{name:member.name, credential:'19890810', as:'admin', role:'admin', remember:true}
  })).user.role, 'member');
  assert.match(memberClient.setCookie, /^__Host-suncok19-member=/);
  // Members stay signed in on the phone for half a year (사용자 결정, 2026-11-26).
  assert.match(memberClient.setCookie, /Max-Age=15552000/);
  const memberLifetime = (await DB.prepare('SELECT expires_at - unixepoch() AS seconds FROM sessions WHERE member_id = ?').bind(member.id).first()).seconds;
  assert.ok(memberLifetime <= 15552000 && memberLifetime >= 15551999);
  assert.equal((await memberClient.request('/api/session')).user.id, member.id);
  assert.equal((await memberClient.request('/api/admin/session')).user, null);
  await memberClient.request('/api/admin', {expect:403});
  // An organiser signing in from a member page (a 카톡 vote link) stays on it, and the 운영 화면 is open to them too.
  const fromVoteLink = client('203.0.113.11');
  assert.equal((await fromVoteLink.login(adminId, adminPin, 200, 'member')).user.role, 'member');
  assert.equal((await fromVoteLink.request('/api/admin/session')).user.role, 'admin');
  // Signing out of either screen ends that one session; another browser stays signed in.
  await fromVoteLink.request('/api/logout', {method:'POST', body:{}});
  await fromVoteLink.request('/api/admin', {expect:401});
  assert.equal((await admin.request('/api/admin/session')).user.role, 'admin');

  // The organiser's own PIN change ends the old PIN and other sessions, and the Worker secrets that seeded the
  // account sign no one in any more.
  const otherBrowser = client('203.0.113.12');
  await otherBrowser.adminLogin();
  const changed = await admin.request('/api/admin/pin', {method:'POST', body:{currentPin:adminPin, newPin:'316794'}});
  assert.deepEqual(changed.user, {id:changed.user.id, name:adminId, role:'admin', mustChange:false, organizer:true});
  assert.equal((await otherBrowser.request('/api/admin/session')).user, null);
  await client('203.0.113.13').adminLogin({expect:401});
  assert.equal(env.CLUB_ADMIN_PIN, adminPin);
  await admin.adminLogin({pin:'316794'});
  const expiredCookie = admin.cookie;
  await DB.prepare('UPDATE sessions SET expires_at = unixepoch() WHERE member_id = ?').bind(changed.user.id).run();
  await admin.request('/api/admin', {headerCookie:expiredCookie, expect:401});
});

test('organisers are members with the 운영 권한: they vote, and share a name without taking a member over', async t => {
  const {DB, client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const name = '가상 같은 이름 운영진';
  const {member} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name, birthday:'19820303'}});
  const issued = await admin.request('/api/admin/organizers', {method:'POST', expect:201, body:{name, birthday:'790411'}});
  // Two people can share a name: issuing makes a new account and never gives a member of that name the 운영 권한.
  assert.notEqual(issued.organizer.id, member.id);
  assert.deepEqual((await DB.prepare('SELECT id, organizer FROM members WHERE name = ? ORDER BY organizer').bind(name).all()).results
    .map(row => ({...row})), [{id:member.id, organizer:0}, {id:issued.organizer.id, organizer:1}]);
  const memberBrowser = client('203.0.113.40');
  assert.equal((await memberBrowser.login(name, '820303')).user.id, member.id);
  assert.equal((await client('203.0.113.41').login(name, '790411')).user.id, issued.organizer.id);
  // Sessions are member sessions now: 재발급·해지 with a member who has no 운영 권한 changes nothing and signs no one out.
  await admin.request('/api/admin/organizers/' + member.id, {method:'PATCH', body:{active:false}, expect:404});
  await admin.request('/api/admin/organizers/' + member.id + '/reset', {method:'POST', body:{}, expect:404});
  assert.equal((await memberBrowser.request('/api/session')).user.id, member.id);

  // An organiser joins the roster of open events and answers like any member, in the same session.
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:futureEvent()});
  const votePath = '/api/votes/' + event.id;
  assert.deepEqual((await admin.request(votePath, {method:'PUT', body:{slot:'o1', lunch:false}})).vote, {slot:'o1', lunch:false});
  const roster = (await admin.request('/api/admin/events/' + event.id)).roster;
  const {user: me} = await admin.request('/api/admin/session');
  assert.equal(roster.find(row => row.id === me.id).slot, 'o1');
});

// ROLES.md 2단계: an organiser turns the 운영 권한 on for someone already on the 회원 명단 — the same account and PIN.
test('the 운영 권한 turns on for an existing member, who opens the 운영 메뉴 once their own number is set', async t => {
  const {DB, client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const name = '가상 권한 받을 회원';
  const {member} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name, birthday:'19850505'}});
  const phone = client('203.0.113.50');
  await phone.login(name, '850505');
  await phone.request('/api/admin', {expect:403});
  const sessionEnds = async () => (await DB.prepare('SELECT expires_at FROM sessions WHERE member_id = ?').bind(member.id).first()).expires_at;
  const now = Math.floor(Date.now() / 1000);
  assert(await sessionEnds() > now + 170 * 86400, 'a member stays signed in for half a year');

  const {organizer} = await admin.request('/api/admin/organizers/' + member.id, {method:'PATCH', body:{active:true}});
  assert.deepEqual(organizer, {id:member.id, name, active:true});
  assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM members WHERE name = ?').bind(name).first()).count, 1, 'no second account');
  // Still signed in, but no longer than an organiser's sign-in lasts.
  const ends = await sessionEnds();
  assert(ends <= now + 180 * 86400 + 5 && ends > now + 179 * 86400, 'the sign-in stays within 180 days');
  const {user} = await phone.request('/api/session');
  assert.equal(user.organizer, true);
  assert.equal(user.mustChange, true);
  // A birthday sign-in opens the 운영 메뉴 only after the member sets their own number.
  await phone.request('/api/admin', {expect:403});
  await phone.request('/api/admin/pin', {method:'POST', body:{currentPin:'850505', newPin:'394817'}});
  await phone.request('/api/admin');
  assert((await admin.request('/api/admin')).organizers.some(row => row.id === member.id));
  assert.equal((await DB.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action = 'organizer.grant' AND target_id = ?").bind(member.id).first()).count, 1);

  // Refused: someone who already has it, an inactive member, a second organiser of the same name, and oneself.
  await admin.request('/api/admin/organizers/' + member.id, {method:'PATCH', body:{active:true}, expect:409});
  const {member: resting} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name:'가상 쉬는 회원', birthday:'19860606'}});
  await admin.request('/api/admin/members/' + resting.id, {method:'PATCH', body:{active:false}});
  await admin.request('/api/admin/organizers/' + resting.id, {method:'PATCH', body:{active:true}, expect:404});
  const {member: namesake} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name, birthday:'19870707'}});
  await admin.request('/api/admin/organizers/' + namesake.id, {method:'PATCH', body:{active:true}, expect:409});
  assert.equal((await DB.prepare('SELECT organizer FROM members WHERE id = ?').bind(namesake.id).first()).organizer, 0);
  const {user: me} = await admin.request('/api/admin/session');
  await admin.request('/api/admin/organizers/' + me.id, {method:'PATCH', body:{active:true}, expect:409});
});

test('a fresh browser signs in with an administrator name and PIN alone', async t => {
  const { client, env } = setup(t);
  env.CLUB_ADMIN_ID = '가상 운영진';
  env.CLUB_ADMIN_PASSWORD = 'fixture-only-former-enrollment';
  const browser = client();
  assert.equal(browser.cookie, '');
  const name = env.CLUB_ADMIN_ID.normalize('NFD');
  await browser.login(name, env.CLUB_ADMIN_PASSWORD, 401);
  assert.equal(browser.cookie, '');
  assert.equal((await browser.login(name, adminPin)).user.role, 'admin');
  assert.equal(browser.setCookies.length, 2, 'the session and the 기기 기억 note');
  assert.match(browser.setCookie, /^__Host-suncok19-member=/);
  assert.match(browser.setCookies[1], /^__Host-suncok19-device=[0-9a-f-]{36}\.\d{10}\.[0-9a-f]{64}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=31536000; Secure$/);
  assert.equal((await browser.request('/api/admin/session')).user.role, 'admin');
  await browser.request('/api/admin');
});

test('member changes cannot create the same login as the administrator', async t => {
  const { client, env } = setup(t);
  env.CLUB_ADMIN_PIN = '580724';
  const admin = client();
  await admin.adminLogin({pin:env.CLUB_ADMIN_PIN});
  await admin.request('/api/admin/members', {
    method:'POST', expect:409, body:{name:adminId, birthday:'19580724'}
  });
  const {member: alias} = await admin.request('/api/admin/members', {
    method:'POST', expect:201, body:{name:'가상 관리자와 같은 번호', birthday:'19580724'}
  });
  // Organiser PINs are hashed, so a rename cannot be compared with them; the shared pair is refused at sign-in.
  await admin.request('/api/admin/members/' + alias.id, {method:'PATCH', body:{name:adminId}});
  await client('203.0.113.14').login(adminId, env.CLUB_ADMIN_PIN, 401);
  const {member: sameName} = await admin.request('/api/admin/members', {
    method:'POST', expect:201, body:{name:adminId, birthday:'780925'}
  });
  const member = client();
  assert.equal((await member.login(adminId, '780925')).user.id, sameName.id);
  await member.request('/api/pin', {
    method:'POST', expect:400, body:{currentPin:'780925', newPin:'6534983'}
  });
  await member.request('/api/pin', {
    method:'POST', expect:409, body:{currentPin:'780925', newPin:env.CLUB_ADMIN_PIN}
  });
  await member.request('/api/admin', {expect:403});
  // The reset goes back to the stored birthday, which differs from the organiser's number.
  await admin.request('/api/admin/members/' + sameName.id + '/reset', {method:'POST', body:{}});
  assert.equal((await member.login(adminId, '780925')).user.id, sameName.id);
});

test('an organiser cannot take a same-named member credential, and secrets stop counting once the account moved', async t => {
  const { DB, client, env } = setup(t);
  const operator = client();
  await operator.adminLogin();
  const {member} = await operator.request('/api/admin/members', {
    method:'POST', expect:201, body:{name:adminId, birthday:'780925'}
  });
  const memberPin = '780925';
  assert.equal((await client().login(adminId, memberPin)).user.id, member.id);
  await operator.request('/api/admin/pin', {method:'POST', expect:409, body:{currentPin:adminPin, newPin:memberPin}});

  env.CLUB_ADMIN_PIN = memberPin;
  assert.equal((await operator.request('/api/admin/session')).user.role, 'admin');
  assert.equal((await client('203.0.113.15').login(adminId, memberPin)).user.role, 'member');
  // Taking the 운영 권한 away (here straight in the database) closes the 운영 화면 at the next request. The person stays a
  // member with the same PIN, and the secrets do not bring the permission back (ROLES.md 1단계).
  await DB.prepare('UPDATE members SET organizer = 0 WHERE organizer = 1').run();
  await client('203.0.113.16').adminLogin({pin:memberPin, expect:200}).then(({user}) => assert.equal(user.role, 'member'));
  await client('203.0.113.17').adminLogin().then(({user}) => assert.equal(user.role, 'member'));
  assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM members WHERE organizer = 1').first()).count, 0, 'a retired organiser is not recreated from the secrets');
  await operator.request('/api/admin', {expect:403});
});

test('only an organiser can read or edit a member profile', async t => {
  const { DB, client } = setup(t);
  const admin = client();
  await admin.adminLogin();
  const name = '가상 프로필 회원';
  const birthday = '880726';
  const memo = '운영진 메모\n<검증>';
  const { member } = await admin.request('/api/admin/members', {
    method: 'POST', expect: 201, body: { name, birthday, gender: 'female', memo, grade: 'B', affiliation: '가상 클럽' },
  });
  const profile = '/api/admin/members/' + member.id;
  const fields = async () => {
    const { member: saved } = await admin.request(profile);
    return [saved.gender, saved.memo];
  };
  assert.deepEqual(await fields(), ['female', memo]);
  const listing = await admin.request('/api/admin');
  // 급수 and the year of birth (from the birthday digits '88' → 1988, never the day) show on the 회원 명단, without the memo.
  assert.deepEqual(listing.members.find(row => row.id === member.id), { ...member, gender: 'female', grade: 'B', birthYear: 1988, affiliation: '가상 클럽' }, 'member names have a gender label and 소속, without the memo');
  assert.equal((await DB.prepare('SELECT birth_year FROM members WHERE id = ?').bind(member.id).first()).birth_year, 1988);
  const { event } = await admin.request('/api/admin/events', { method: 'POST', expect: 201, body: futureEvent() });
  const roster = (await admin.request('/api/admin/events/' + event.id)).roster.find(row => row.id === member.id);
  assert.equal(roster.gender, 'female');
  assert(!('memo' in roster));
  const progressPath = '/api/admin/progress?year=' + event.date.slice(0, 4) + '&half=' + (Number(event.date.slice(5, 7)) > 6 ? 2 : 1);
  const progress = (await admin.request(progressPath)).members.find(row => row.id === member.id);
  assert.equal(progress.gender, 'female');
  assert(!('memo' in progress));

  const ordinary = client('203.0.113.21');
  assert.equal((await ordinary.login(name, birthday)).user.id, member.id);
  await ordinary.request(profile, { expect: 403 });
  await ordinary.request(progressPath, { expect: 403 });
  const publicResponses = await Promise.all(['/api/session', '/api/public', '/api/public/vote/' + event.id].map(path => ordinary.request(path)));
  assert.doesNotMatch(JSON.stringify(publicResponses), /"gender"|"memo"|"grade"|"birthYear"/);
  await ordinary.request(profile, { method: 'PATCH', expect: 403, body: { memo: '' } });
  await client().request(profile, { expect: 401 });
  assert.deepEqual(await fields(), ['female', memo]);
  await admin.request(profile, { method: 'PATCH', body: { name: '가상 수정 회원' } });
  assert.deepEqual(await fields(), ['female', memo], 'a partial patch preserves the optional profile fields');
  // 소속 (0018): its own field, changed alone, at most 40 letters.
  await admin.request(profile, { method: 'PATCH', body: { affiliation: '다른 가상 클럽' } });
  assert.equal((await admin.request(profile)).member.affiliation, '다른 가상 클럽');
  await admin.request(profile, { method: 'PATCH', expect: 400, body: { affiliation: '가'.repeat(41) } });
  await admin.request(profile, { method: 'PATCH', expect: 400, body: { gender: 'invalid' } });
  assert.match((await admin.request(profile, { method: 'PATCH', expect: 400, body: { memo: '나'.repeat(501) } })).error, /^회원 메모를 확인해 주세요/);
  assert.deepEqual(await fields(), ['female', memo]);

  await admin.request(profile, { method: 'PATCH', body: { gender: '', memo: '' } });
  assert.deepEqual(await fields(), ['', '']);
  // 급수 S to F or none; 출생연도 four digits up to this year, '' clears it.
  await admin.request(profile, { method: 'PATCH', expect: 400, body: { grade: 'G' } });
  await admin.request(profile, { method: 'PATCH', expect: 400, body: { birthYear: '1899' } });
  await admin.request(profile, { method: 'PATCH', body: { grade: 'S', birthYear: '1975' } });
  assert.deepEqual((({ grade, birthYear }) => [grade, birthYear])((await admin.request(profile)).member), ['S', 1975]);
  await admin.request(profile, { method: 'PATCH', body: { birthYear: '' } });
  assert.equal((await admin.request(profile)).member.birthYear, null);
  const reset = await admin.request(profile + '/reset', { method: 'POST', body: {} });
  assert.equal(reset.name, '가상 수정 회원');
  const records = await DB.prepare('SELECT summary FROM audit_log WHERE target_id = ?').bind(member.id).all();
  assert(records.results.some(row => row.summary.includes('메모')));
  assert.doesNotMatch(JSON.stringify(records.results), /<검증>/, 'only the field name is in the audit log');
});

test('administrator PIN attempts share a limit across source addresses', async t => {
  const { client } = setup(t);
  const operator = client();
  await operator.adminLogin();
  const {member} = await operator.request('/api/admin/members', {
    method:'POST', expect:201, body:{name:'별도 가상 회원', birthday:'880726'}
  });
  t.mock.timers.enable({apis:['Date'], now:Date.now()});
  for (let attempt = 0; attempt < 20; attempt++) {
    await client('203.0.113.' + (60 + attempt)).adminLogin({pin:'583470', expect:401});
  }
  const newBrowser = client('203.0.113.90');
  await newBrowser.adminLogin({expect:429});
  assert.equal((await newBrowser.login(member.name, '880726')).user.id, member.id);
  assert.equal((await operator.request('/api/admin/session')).user.role, 'admin');
  t.mock.timers.tick(15 * 60 * 1000);
  assert.equal((await newBrowser.adminLogin()).user.role, 'admin');
});

test('an admin session from before organiser accounts signs in again and then moves the account once', async t => {
  const { DB, client, env } = setup(t);
  const token = 'a'.repeat(64);
  const hash = createHash('sha256').update('session\0admin\0' + env.CLUB_AUTH_PEPPER + '\0' + token).digest('hex');
  await DB.prepare(`INSERT INTO sessions (token_hash, club_id, role, member_id, credential_version, expires_at)
    VALUES (?, 'suncok19', 'admin', NULL, 'before-organizers', unixepoch() + 3600)`).bind(hash).run();
  const browser = client();
  assert.equal((await browser.request('/api/admin/session', {headerCookie:'__Host-suncok19-admin=' + token})).user, null);
  await browser.request('/api/admin', {headerCookie:'__Host-suncok19-admin=' + token, expect:401});
  assert.equal((await browser.adminLogin()).user.name, adminId);
  await client('203.0.113.18').adminLogin();
  const rows = await DB.prepare('SELECT name, must_change FROM members WHERE organizer = 1').all();
  assert.deepEqual(rows.results.map(row => ({...row})), [{name:adminId, must_change:0}], 'one account, no forced change for a known PIN');
});

test('six-digit birthday enrollments preserve full entry and block duplicates of legacy birthdays', async t => {
  const { DB, client, env } = setup(t);
  const admin = client();
  await admin.adminLogin();
  const name = '가상 새 생년월일';
  const legacyName = '가상 기존 생년월일';
  const legacyId = crypto.randomUUID();
  const salt = 'fictional-existing-birthday-salt';
  const hash = await credentialHash(env, '19880131', salt);
  await DB.prepare(`
    INSERT INTO members (id, club_id, name, credential_salt, credential_hash, credential_version)
    VALUES (?, 'suncok19', ?, ?, ?, ?)
  `).bind(legacyId, legacyName, salt, hash, 'existing-fixture-version').run();
  await admin.request('/api/admin/members', {
    method:'POST', body:{ name:legacyName, birthday:'880131' }, expect:409
  });
  assert.equal((await client().login(legacyName, '19880131')).user.id, legacyId);
  assert.equal((await DB.prepare('SELECT credential_hash FROM members WHERE id=?').bind(legacyId).first()).credential_hash, hash);
  const legacyShort = client();
  assert.equal((await legacyShort.login(legacyName, '880131')).user.id, legacyId);
  await legacyShort.request('/api/pin', {method:'POST', body:{currentPin:'880131', newPin:'698358'}});
  assert.equal((await client().login(legacyName, '698358')).user.id, legacyId);
  await admin.request('/api/admin/members', {method:'POST', body:{name, birthday:'990231'}, expect:400});
  const {member} = await admin.request('/api/admin/members', {
    method:'POST', body:{name, birthday:'881031'}, expect:201
  });
  assert.equal((await client().login(name, '881031')).user.id, member.id);
  const fullEntry = client();
  assert.equal((await fullEntry.login(name, '19881031')).user.id, member.id);
  await fullEntry.request('/api/pin', {
    method:'POST', body:{currentPin:'19881031', newPin:'580916'}
  });
  await client().login(name, '19580916', 401);
  await client().login(name, '19881031', 401);
  assert.equal((await client().login(name, '580916')).user.id, member.id);
});

test('attendance, guests and shuttle balances drive only finalized half-year recognition', async t => {
  const {client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const {member} = await admin.request('/api/admin/members', {
    method:'POST', expect:201, body:{name:'가상 회원 다', birthday:'19831031'}
  });
  const year = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCFullYear() - 1;
  const patchSettlement = {priorSingles:273, priorTubes:7, remainingSingles:6, courtDonation:8000, confirmed:true};
  const dates = ['06-30', '09-30', '10-01', '12-31'];
  const events = [];
  for (const suffix of dates) {
    const date = year + '-' + suffix;
    const {event} = await pastEvent(admin, {...futureEvent(), date, deadline:date + 'T09:00', open:false});
    const path = '/api/admin/events/' + event.id;
    events.push(path);
    await admin.request(path + '/attendance/' + member.id, {
      method:'PUT', body:{present:false, recognition:'direct'}, expect:400
    });
    await admin.request(path + '/attendance/' + member.id, {
      method:'PUT', body:{present:true, recognition:suffix === '10-01' ? 'substitute' : 'direct'}
    });
    if (suffix !== '12-31') {
      await admin.request(path + '/settlement', {method:'PUT', body:patchSettlement});
    }
  }
  const [, , afterBoundary, lastPath] = events;
  const settled = async path => (await admin.request('/api/admin')).events.find(item => '/api/admin/events/' + item.id === path).settled;
  assert.equal(await settled(afterBoundary), true);
  assert.equal(await settled(lastPath), false);
  const endpoint = '/api/admin/progress?year=' + year + '&half=2';
  // The organiser is a member too and has a row of their own; this member's row is the one counted.
  const mine = response => response.members.find(row => row.id === member.id);
  const progress = mine(await admin.request(endpoint));
  assert.deepEqual(progress, {id:member.id, name:member.name, gender:'', periods:[1, 1], rewarded:false, eligible:false});

  await admin.request(lastPath + '/guests', {
    method:'POST', expect:201, body:{name:'가상 게스트', level:'A', invitedBy:member.name, status:'arrived', paid:true}
  });
  const saved = await admin.request(lastPath + '/settlement', {method:'PUT', body:patchSettlement});
  assert.deepEqual(saved.settlement, patchSettlement);
  assert.equal(await settled(lastPath), true);
  assert.equal('settled' in (await admin.request(lastPath)).event, false, 'the shared event shape stays without settled');
  await admin.request(lastPath + '/attendance/' + member.id, {
    method:'PUT', body:{present:false, recognition:null}, expect:409
  });
  await admin.request(lastPath + '/guests', {
    method:'POST', expect:409, body:{name:'가상 마감 뒤 게스트', status:'pending', paid:false}
  });
  assert.match((await admin.request(lastPath, {method:'PATCH', body:{open:true}, expect:409})).error, /정산을 확정한 일정은 투표를/);
  const {date: futureDate, deadline: futureDeadline} = futureEvent();
  await admin.request(lastPath, {method:'PATCH', body:{date:futureDate, deadline:futureDeadline, open:true}, expect:409});
  const final = mine(await admin.request(endpoint));
  assert.deepEqual(final.periods, [1, 2]);
  assert.equal(final.rewarded, false);

  await admin.request('/api/admin/progress', {method:'PUT', body:{year, half:2, memberId:member.id, rewarded:true}});
  assert.equal(mine(await admin.request(endpoint)).rewarded, true);
  await admin.request(afterBoundary + '/settlement', {method:'PUT', body:{...patchSettlement, confirmed:false}});
  assert.equal(mine(await admin.request(endpoint)).periods[1], 1);
  assert.equal(await settled(afterBoundary), false);

  // 모임 규칙: the defaults are how the table counted before; a club can cut the half by month, count only some 인정
  // 방식, and show 수령 대상 to whoever met the goal in every 구간.
  const defaults = {periods:2, goal:3, kinds:['direct', 'substitute', 'approved'], reward:'manual', eventKinds:['regular', 'flash', 'match']};
  assert.deepEqual((await admin.request('/api/admin/rules')).rules, defaults);
  assert.deepEqual((await admin.request('/api/admin')).rules, defaults);
  for (const body of [{...defaults, periods:4}, {...defaults, goal:0}, {...defaults, goal:21}, {...defaults, kinds:[]},
    {...defaults, kinds:['direct', 'late']}, {...defaults, reward:'auto'}, {...defaults, eventKinds:[]},
    {...defaults, eventKinds:['regular', 'party']}, {periods:2, goal:3, kinds:['direct'], reward:'manual'}]) {
    await admin.request('/api/admin/rules', {method:'PUT', body, expect:400});
  }
  await admin.request(afterBoundary + '/settlement', {method:'PUT', body:patchSettlement});
  const monthly = {periods:6, goal:1, kinds:['direct'], reward:'goal', eventKinds:['regular']};
  assert.deepEqual((await admin.request('/api/admin/rules', {method:'PUT', body:monthly})).rules, monthly);
  // July to December: 09-30 and 12-31 were direct; 10-01 was 대타, which this club no longer counts.
  const byMonth = mine(await admin.request(endpoint));
  assert.deepEqual([byMonth.periods, byMonth.eligible], [[0, 0, 1, 0, 0, 1], false]);
  await admin.request('/api/admin/rules', {method:'PUT', body:{periods:1, goal:3, kinds:['substitute', 'direct'], reward:'goal', eventKinds:['match', 'regular']}});
  const whole = await admin.request(endpoint);
  assert.deepEqual(whole.rules, {periods:1, goal:3, kinds:['direct', 'substitute'], reward:'goal', eventKinds:['regular', 'match']});
  assert.deepEqual([mine(whole).periods, mine(whole).eligible], [[3], true]);
  await admin.request('/api/admin/rules', {method:'PUT', body:{periods:1, goal:3, kinds:['direct', 'substitute'], reward:'manual', eventKinds:['regular']}});
  assert.equal(mine(await admin.request(endpoint)).eligible, false);
});

test('members see vote counts without names and their own half-year record', async t => {
  const {client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const profiles = [{name:'가상 회원 가', birthday:'19800101'}, {name:'가상 회원 나', birthday:'19800202'}];
  const members = [];
  for (const profile of profiles) {
    members.push((await admin.request('/api/admin/members', {method:'POST', expect:201, body:profile})).member);
  }
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:futureEvent()});
  const first = client('203.0.113.21');
  const second = client('203.0.113.22');
  await first.login(profiles[0].name, '800101');
  await second.login(profiles[1].name, '800202');
  const votePath = '/api/votes/' + event.id;
  // 진행 중인 일정 (FLOW.md) reads 미응답 from the organisers' list: active members on the roster without an answer.
  const waiting = async () => (await admin.request('/api/admin')).events.find(item => item.id === event.id).waiting;
  // Three on the roster: the two members and the organiser, who is a member too (ROLES.md 1단계).
  assert.equal(await waiting(), 3);
  assert.deepEqual((await first.request(votePath, {method:'PUT', body:{slot:'o1', lunch:true}})).counts, {o1:1, o2:0, o3:0, o4:0, no:0, lunch:1});
  // Members answer 불참 too (사용자 결정 2026-11-27): it is an answer, so they leave 미응답, but it is not counted as coming.
  assert.deepEqual((await second.request(votePath, {method:'PUT', body:{slot:'no', lunch:false}})).counts, {o1:1, o2:0, o3:0, o4:0, no:1, lunch:1});
  assert.equal(await waiting(), 1);
  assert.deepEqual((await second.request(votePath, {method:'PUT', body:{slot:'o2', lunch:false}})).counts, {o1:1, o2:1, o3:0, o4:0, no:0, lunch:1});
  assert.equal(await waiting(), 1);

  const home = await first.request('/api/public');
  const listed = home.events.find(item => item.id === event.id);
  assert.deepEqual(listed.counts, {o1:1, o2:1, o3:0, o4:0, no:0, lunch:1});
  assert.deepEqual(listed.voteOptions, event.voteOptions);
  const shown = await first.request('/api/public/vote/' + event.id);
  assert.deepEqual(shown.event.counts, {o1:1, o2:1, o3:0, o4:0, no:0, lunch:1});
  assert.doesNotMatch(JSON.stringify([home, shown]), /가상 회원 나/);
  // 응답 취소 removes the answer; cancelling again is harmless, and after the deadline the answer stays.
  assert.deepEqual(await second.request(votePath, {method:'PUT', body:{slot:null, lunch:false}}), {vote:null, counts:{o1:1, o2:0, o3:0, o4:0, no:0, lunch:1}});
  assert.equal((await second.request(votePath)).vote, null);
  assert.equal(await waiting(), 2);
  assert.equal((await second.request(votePath, {method:'PUT', body:{slot:null, lunch:false}})).vote, null);
  await second.request(votePath, {method:'PUT', body:{slot:null, lunch:true}, expect:400});
  await admin.request('/api/admin/events/' + event.id, {method:'PATCH', body:{open:false}});
  await first.request(votePath, {method:'PUT', body:{slot:null, lunch:false}, expect:409});
  assert.deepEqual((await first.request(votePath)).vote, {slot:'o1', lunch:true});
  await admin.request('/api/admin/events/' + event.id, {method:'PATCH', body:{open:true}});

  // 내 기록 is this member's row of this half's 반기 집계: an event today, finalized with a recognition.
  const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [year, month] = today.split('-').map(Number);
  const half = month <= 6 ? 1 : 2;
  const noAttendance = {months:Array(12).fill(0), total:0};
  const record = (periods, rewarded, attendance) => ({year, half, periods, goal:3, reward:'manual', rewarded, eligible:false, attendance});
  assert.deepEqual(home.record, record([[], []], false, noAttendance));
  const {event: done} = await pastEvent(admin, {
    ...futureEvent(), date:today, time:'00:02', endTime:'00:03', deadline:today + 'T00:00', open:false, earlyTime:'00:00', lateTime:'00:01'
  });
  const donePath = '/api/admin/events/' + done.id;
  await admin.request(donePath + '/attendance/' + members[0].id, {method:'PUT', body:{present:true, recognition:'substitute'}});
  await admin.request(donePath + '/attendance/' + members[1].id, {method:'PUT', body:{present:false, recognition:null}});
  await admin.request(donePath + '/settlement', {method:'PUT', body:{priorSingles:1, priorTubes:0, remainingSingles:0, courtDonation:0, confirmed:true}});
  // Present at an event not yet finalized does not count until its 마무리 is confirmed.
  const {event: open} = await pastEvent(admin, {
    ...futureEvent(), date:today, time:'00:05', endTime:'00:06', deadline:today + 'T00:00', open:false, earlyTime:'00:03', lateTime:'00:04'
  });
  await admin.request('/api/admin/events/' + open.id + '/attendance/' + members[0].id, {method:'PUT', body:{present:true, recognition:null}});
  // 콕 2개 goes with the check-in: refused without it, kept when a later save leaves it out (출석 상세), cleared when the
  // check goes, and listed with the roster.
  const shuttlePath = '/api/admin/events/' + open.id + '/attendance/' + members[0].id;
  assert.equal((await admin.request(shuttlePath, {method:'PUT', body:{present:true, recognition:null, shuttles:true}})).attendance.shuttles, true);
  assert.equal((await admin.request('/api/admin/events/' + open.id)).roster.find(item => item.id === members[0].id).shuttles, true);
  assert.equal((await admin.request(shuttlePath, {method:'PUT', body:{present:true, recognition:'direct'}})).attendance.shuttles, true);
  assert.equal((await admin.request(shuttlePath, {method:'PUT', body:{present:null, recognition:null}})).attendance.shuttles, false);
  await admin.request(shuttlePath, {method:'PUT', expect:400, body:{present:null, recognition:null, shuttles:true}});
  await admin.request(shuttlePath, {method:'PUT', body:{present:true, recognition:null}});
  assert.equal((await admin.request('/api/admin/events/' + open.id)).roster.find(item => item.id === members[0].id).shuttles, false);
  await admin.request('/api/admin/progress', {method:'PUT', body:{year, half, memberId:members[0].id, rewarded:true}});
  const firstPeriod = month % 6 >= 1 && month % 6 <= 3;
  const marks = [{date:today, kind:'substitute'}];
  // 출석 counts present at a finalized event: this month once, in all once; the other member none.
  const months = Array(12).fill(0);
  months[month - 1] = 1;
  assert.deepEqual((await first.request('/api/public')).record,
    record(firstPeriod ? [marks, []] : [[], marks], true, {months, total:1}));
  assert.deepEqual((await second.request('/api/public')).record, record([[], []], false, noAttendance));
  // The organisers' 반기 집계 counts the same marks.
  const {members: table} = await admin.request(`/api/admin/progress?year=${year}&half=${half}`);
  const row = table.find(item => item.id === members[0].id);
  assert.deepEqual(row.periods, [firstPeriod ? 1 : 0, firstPeriod ? 0 : 1]);
  // 내 기록 follows the 모임 규칙 too: one 구간, one 대타 needed, 수령 대상 shown.
  await admin.request('/api/admin/rules', {method:'PUT', body:{periods:1, goal:1, kinds:['substitute'], reward:'goal', eventKinds:['regular', 'flash', 'match']}});
  const ruled = (await first.request('/api/public')).record;
  assert.deepEqual([ruled.periods, ruled.goal, ruled.reward, ruled.eligible], [[marks], 1, 'goal', true]);
});

// 투표 현황 (사용자 결정 2026-12-09): the vote card's dialog. Names only for a signed-in member of the club, decided by the
// server; 투표 미참여 a number for everyone; groups and 비활성 as the organisers' 응답 명단.
test('투표 현황: names go to signed-in members of the club only, and who has not answered stays a number', async t => {
  const {client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const profiles = [{name:'가상 회원 가', birthday:'19800101', gender:'female'}, {name:'가상 회원 나', birthday:'19800202'},
    {name:'가상 회원 다', birthday:'19800303'}, {name:'가상 회원 라', birthday:'19800404'}];
  const members = [];
  for (const profile of profiles) members.push((await admin.request('/api/admin/members', {method:'POST', expect:201, body:profile})).member);
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:futureEvent()});
  const voters = [];
  for (const [index, profile] of profiles.slice(0, 3).entries()) {
    const voter = client('203.0.113.' + (31 + index));
    await voter.login(profile.name, profile.birthday.slice(2));
    voters.push(voter);
  }
  const votePath = '/api/votes/' + event.id;
  await voters[0].request(votePath, {method:'PUT', body:{slot:'o1', lunch:true}});
  await voters[1].request(votePath, {method:'PUT', body:{slot:'no', lunch:false}});
  await voters[2].request(votePath, {method:'PUT', body:{slot:'o2', lunch:false}});
  // An inactive member's answer stays in its group, as in the organisers' 응답 명단, marked 비활성.
  await admin.request('/api/admin/members/' + members[2].id, {method:'PATCH', body:{active:false}});
  const path = '/api/public/vote/' + event.id + '/responses';

  // Before sign-in (a 카톡 link): how many each way, no names anywhere in the answer.
  const outsider = await client('203.0.113.40').request(path);
  assert.equal(outsider.names, false);
  assert.deepEqual(outsider.groups, [{slot:'o1', label:'선발', count:1}, {slot:'o2', label:'후발', count:1}, {slot:'no', label:'불참', count:1}]);
  // 투표 미참여: the active on the roster without an answer (가상 회원 라 and the organiser).
  assert.equal(outsider.silent, 2);
  assert.equal(outsider.deadline, event.deadline);
  assert.doesNotMatch(JSON.stringify(outsider), /가상 회원|fixture-organizer/);
  // A member of the club sees the names, 점심 and 비활성 beside them; 투표 미참여 is still a number.
  const member = await voters[0].request(path);
  assert.equal(member.names, true);
  assert.deepEqual(member.groups, [
    {slot:'o1', label:'선발', count:1, people:[{name:'가상 회원 가', gender:'female', lunch:true}]},
    {slot:'o2', label:'후발', count:1, people:[{name:'가상 회원 다', gender:'', inactive:true}]},
    {slot:'no', label:'불참', count:1, people:[{name:'가상 회원 나', gender:''}]},
  ]);
  assert.equal(member.silent, 2);
  assert.doesNotMatch(JSON.stringify(member), /가상 회원 라|fixture-organizer|"id"/);
  // Organisers are members (ROLES.md 1단계): the same dialog, the same number for 투표 미참여.
  const organizer = await admin.request(path);
  assert.deepEqual([organizer.names, organizer.silent], [true, 2]);
  // A forged or stale cookie counts as signed out; an unknown or unpublished event is not there.
  assert.equal((await client('203.0.113.41').request(path, {headerCookie:'__Host-suncok19-member=forged'})).names, false);
  await voters[0].request('/api/public/vote/00000000-0000-4000-8000-000000000000/responses', {expect:404});
  await admin.request('/api/admin/events/' + event.id, {method:'PATCH', body:{published:false, open:false}});
  await voters[0].request(path, {expect:404});
  await voters[0].request(path, {method:'PUT', body:{}, expect:405});
});

test('공지: saving publishes, 보관 takes one down and lets go of its pin, 다시 공개 brings it back', async t => {
  const {client, DB} = setup(t);
  const admin = client();
  await admin.adminLogin();
  // No 공개 box any more (사용자 결정 2026-11-29): a notice saved without one is public at once.
  const {notice} = await admin.request('/api/admin/notices', {method:'POST', expect:201, body:{title:'보관 시험 공지', body:'본문'}});
  assert.equal(notice.published, true);
  const visitor = client('203.0.113.31');
  await visitor.request('/api/public/notice/' + notice.id);
  await admin.request('/api/admin/notices/' + notice.id, {method:'PATCH', body:{pinned:true}});
  const archived = await admin.request('/api/admin/notices/' + notice.id, {method:'PATCH', body:{published:false}});
  assert.deepEqual([archived.notice.published, archived.notice.pinnedAt], [false, null], '보관 unpins');
  await visitor.request('/api/public/notice/' + notice.id, {expect:404});
  assert.equal((await admin.request('/api/admin/notices/' + notice.id, {method:'PATCH', expect:409, body:{pinned:true}})).error,
    '보관한 공지는 고정할 수 없어요. 다시 공개한 뒤 고정해 주세요.');
  // An edit sends the notice's own state, so one in 보관 stays there.
  await admin.request('/api/admin/notices', {method:'POST', body:{id:notice.id, title:'보관 시험 공지', body:'고친 본문', published:false}});
  await visitor.request('/api/public/notice/' + notice.id, {expect:404});
  const back = await admin.request('/api/admin/notices/' + notice.id, {method:'PATCH', body:{published:true}});
  assert.equal(back.notice.published, true);
  assert.equal((await visitor.request('/api/public/notice/' + notice.id)).notice.title, '보관 시험 공지');
  // published goes alone; with anything else it is still a 공지 저장.
  await admin.request('/api/admin/notices/' + notice.id, {method:'PATCH', expect:400, body:{published:false, title:'x'}});
  const log = (await DB.prepare("SELECT action, summary FROM audit_log WHERE action IN ('notice.archive', 'notice.restore') ORDER BY id").all()).results;
  assert.deepEqual(log.map(row => [row.action, row.summary]), [['notice.archive', '보관 시험 공지 · 보관'], ['notice.restore', '보관 시험 공지 · 다시 공개']]);
});

test('published notices and KST deadlines are respected without exposing drafts', async t => {
  const {client} = setup(t);
  const admin = client();
  const visitor = client();
  await admin.adminLogin();
  const draft = {title:'가상 공지', body:'가상 공지 본문', published:false};
  const {notice} = await admin.request('/api/admin/notices', {method:'POST', expect:201, body:draft});
  // A draft stays hidden before sign-in too.
  await visitor.request('/api/public/notice/' + notice.id, {expect:404});
  const profile = {name:'가상 공지 열람 회원', birthday:'19870204'};
  await admin.request('/api/admin/members', {method:'POST', expect:201, body:profile});
  await visitor.login(profile.name, profile.birthday);
  await visitor.request('/api/public/notice/' + notice.id, {expect:404});
  await admin.request('/api/admin/notices', {method:'POST', body:{...draft, id:notice.id, published:true}});
  assert.deepEqual((await visitor.request('/api/public/notice/' + notice.id)).notice, {...notice, published:true});
  // Before sign-in a published notice shows its title, date and the start of its body; the whole body waits.
  const long = '가상 공지 본문 '.repeat(10);
  await admin.request('/api/admin/notices', {method:'POST', body:{...draft, id:notice.id, body:long, published:true}});
  const anonymousNotice = (await client('203.0.113.30').request('/api/public/notice/' + notice.id)).notice;
  assert.deepEqual([anonymousNotice.title, anonymousNotice.date, anonymousNotice.body], [draft.title, notice.date, null]);
  assert.ok(anonymousNotice.preview.endsWith('…') && [...anonymousNotice.preview].length <= 61);
  assert.ok(long.startsWith(anonymousNotice.preview.slice(0, -1)));
  assert.equal((await visitor.request('/api/public/notice/' + notice.id)).notice.body, long.trim());

  const inKorea = offset => new Date(Date.now() + (9 * 60 + offset) * 60 * 1000).toISOString().slice(0, 16);
  const date = inKorea(24 * 60).slice(0, 10);
  const recent = {...futureEvent(), date, deadline:inKorea(-15)};
  // 새 일정은 지금 이후로만: a start a minute ago is refused even with the vote closed; a past record goes through 일정 수정.
  const gone = inKorea(-1);
  const startedBody = {...futureEvent(), date:gone.slice(0, 10), time:gone.slice(11), endTime:'23:59', earlyTime:'00:00', lateTime:'00:01', deadline:gone.slice(0, 10) + 'T00:00', open:false};
  if (gone.slice(11) > '00:01' && gone.slice(11) < '23:59') {
    assert.match((await admin.request('/api/admin/events', {method:'POST', expect:400, body:startedBody})).error, /지금 이후/);
  }
  assert.match((await admin.request('/api/admin/events', {method:'POST', expect:400, body:recent})).error, /이미 지났/);
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...recent, open:false}});
  const path = '/api/admin/events/' + event.id;
  assert.match((await admin.request(path, {method:'PATCH', body:{open:true}, expect:400})).error, /이미 지났/);
  assert.equal((await visitor.request('/api/public/vote/' + event.id)).event.canVote, false);
  await admin.request('/api/admin/events/' + event.id, {
    method:'PATCH', body:{date:inKorea(48 * 60).slice(0, 10), deadline:inKorea(15), open:true}
  });
  assert.equal((await visitor.request('/api/public/vote/' + event.id)).event.canVote, true);
  assert.match((await admin.request(path, {method:'PATCH', body:{deadline:recent.deadline}, expect:400})).error, /이미 지났/);
});

// 일정 시간 (50대 사용자 점검, 사용자 결정 2026-12-09): each refusal names its field, in the 일정 창's words; an event saved
// before the rule keeps its other fields editable until one of its times changes.
test('event times say which field is wrong and spare an older event until its times change', async t => {
  const {DB, client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const base = futureEvent();
  const refused = async (body, pattern) => assert.match((await admin.request('/api/admin/events', {method:'POST', expect:400, body:{...base, ...body}})).error, pattern);
  await refused({endTime:'09:00'}, /^종료 시간이 시작 시간보다 빨라요/);
  // 투표 선택지 (FLOW.md 17): times go down the list in order, none after the start, 마감 by the earliest.
  await refused({lateTime:'10:30'}, /^항목 시간은 시작 시간과 같거나 빨라야 해요/);
  await refused({lateTime:'09:20'}, /^항목 시간은 위에서 아래로 빠른 순서여야 해요/);
  await refused({deadline:base.date + 'T09:40'}, /^투표 마감은 첫 항목 시간 전이어야 해요/);
  await refused({voteOptions:[{label:'참석', time:''}], deadline:base.date + 'T10:30'}, /^투표 마감은 시작 시간 전이어야 해요/);
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...base, earlyTime:'10:00', lateTime:'10:00'}});
  // An event saved with 후발 after the start (before this rule): its notes still save, a time change meets the rule.
  await DB.prepare(`UPDATE events SET vote_options = json_array(json_object('key', 'o1', 'label', '선발', 'time', '10:00'),
    json_object('key', 'o2', 'label', '후발', 'time', '10:30')) WHERE id = ?`).bind(event.id).run();
  const path = '/api/admin/events/' + event.id;
  await admin.request(path, {method:'PATCH', body:{notes:'안내만 고침'}});
  assert.match((await admin.request(path, {method:'PATCH', expect:400, body:{endTime:'12:00'}})).error, /^항목 시간은 시작 시간과 같거나 빨라야 해요/);
});

test('concurrent schedule patches do not silently overwrite one another', async t => {
  const {client, DB} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const {event} = await admin.request('/api/admin/events', {
    method:'POST', expect:201, body:futureEvent()
  });
  const path = '/api/admin/events/' + event.id;
  let remaining = 2;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  DB.onRead(async statement => {
    if (!statement.startsWith('SELECT id, title, date, time') || remaining <= 0) return;
    if (--remaining === 0) release();
    await gate;
  });
  const edits = await Promise.all([
    admin.request(path, {method:'PATCH', body:{open:false}, expect:[200,409]}),
    admin.request(path, {method:'PATCH', body:{notes:'새로운 가상 안내'}, expect:[200,409]})
  ]);
  assert.equal(edits.filter(edit => edit.event).length, 1);
  assert.equal(edits.filter(edit => edit.error).length, 1);
  const details = await admin.request(path);
  assert.equal(details.event.open, edits[0].error ? true : false);
  assert.equal(details.event.notes, edits[1].error ? event.notes : '새로운 가상 안내');
});

// 상단 고정 (FLOW.md 4·5·9): three events and three notices at most, the fourth asks first and then lets go of the
// longest-pinned one; a confirmed 마무리 leaves the 진행 중인 일정 and cannot be pinned.
test('organisers pin up to three events and three notices, oldest first, and a fourth replaces the oldest only when asked', async t => {
  const {client, DB} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const events = [];
  for (let index = 0; index < 5; index += 1) {
    events.push((await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...futureEvent(), title:'가상 고정 ' + index}})).event);
  }
  assert.equal(events[0].pinnedAt, null);
  const pin = (event, body, expect = 200) => admin.request('/api/admin/events/' + event.id, {method:'PATCH', body, expect});
  for (const event of events.slice(0, 3)) assert.ok((await pin(event, {pinned:true})).pinnedAt);
  const fourth = await pin(events[3], {pinned:true}, 409);
  assert.match(fourth.error, /3개까지/);
  assert.match(fourth.error, /가상 고정 0/);
  const pinnedIds = async () => (await admin.request('/api/admin')).events.filter(event => event.pinnedAt)
    .sort((a, b) => a.pinnedAt - b.pinnedAt).map(event => event.title);
  assert.deepEqual(await pinnedIds(), ['가상 고정 0', '가상 고정 1', '가상 고정 2']);
  const replaced = await pin(events[3], {pinned:true, replaceOldest:true});
  assert.deepEqual(replaced.released, {id:events[0].id, title:'가상 고정 0'});
  assert.deepEqual(await pinnedIds(), ['가상 고정 1', '가상 고정 2', '가상 고정 3']);
  // Pinning again keeps its place; letting go frees one.
  assert.equal((await pin(events[1], {pinned:true})).released, null);
  assert.deepEqual(await pinnedIds(), ['가상 고정 1', '가상 고정 2', '가상 고정 3']);
  await pin(events[2], {pinned:false});
  await pin(events[4], {pinned:true});
  assert.deepEqual(await pinnedIds(), ['가상 고정 1', '가상 고정 3', '가상 고정 4']);
  // The pin is its own change: it does not ride on a form save, and a form save does not touch it.
  await pin(events[1], {pinned:false, title:'다른 제목'}, 400);
  await pin(events[1], {title:'가상 고정 1 수정'});
  assert.ok((await admin.request('/api/admin/events/' + events[1].id)).event.pinnedAt);
  // A confirmed 마무리 takes the event out: it frees its place and cannot be pinned again.
  const lastWeek = new Date(Date.now() + 9 * 60 * 60 * 1000 - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const {event: past} = await pastEvent(admin, {...futureEvent(), title:'가상 지난 고정', date:lastWeek, deadline:lastWeek + 'T09:00', open:false});
  await pin(events[4], {pinned:false});
  await pin(past, {pinned:true});
  const settlement = {priorSingles:10, priorTubes:1, remainingSingles:2, courtDonation:0, confirmed:true};
  await admin.request('/api/admin/events/' + past.id + '/settlement', {method:'PUT', body:settlement});
  assert.deepEqual(await pinnedIds(), ['가상 고정 1 수정', '가상 고정 3']);
  await pin(events[0], {pinned:true});
  assert.deepEqual(await pinnedIds(), ['가상 고정 1 수정', '가상 고정 3', '가상 고정 0']);
  const closed = await pin(past, {pinned:true}, 409);
  assert.match(closed.error, /정산을 확정한 일정/);
  await admin.request('/api/admin/events/00000000-0000-4000-8000-000000000000', {method:'PATCH', body:{pinned:true}, expect:404});

  // Notices: pinned first in the order pinned, then the newest.
  const notices = [];
  for (let index = 0; index < 4; index += 1) {
    notices.push((await admin.request('/api/admin/notices', {method:'POST', expect:201, body:{title:'가상 공지 ' + index, body:'본문', published:true}})).notice);
  }
  const pinNotice = (notice, body, expect = 200) => admin.request('/api/admin/notices/' + notice.id, {method:'PATCH', body, expect});
  await pinNotice(notices[1], {pinned:true});
  await pinNotice(notices[0], {pinned:true});
  const listed = (await admin.request('/api/admin')).notices.map(notice => notice.title);
  assert.deepEqual(listed, ['가상 공지 1', '가상 공지 0', '가상 공지 3', '가상 공지 2']);
  await pinNotice(notices[2], {pinned:true});
  assert.match((await pinNotice(notices[3], {pinned:true}, 409)).error, /가상 공지 1/);
  await pinNotice(notices[3], {pinned:true, replaceOldest:true});
  assert.deepEqual((await admin.request('/api/admin')).notices.filter(notice => notice.pinnedAt).map(notice => notice.title),
    ['가상 공지 0', '가상 공지 2', '가상 공지 3']);
  await pinNotice(notices[0], {title:'바꾼 제목'}, 400);
  await admin.request('/api/admin/notices/' + notices[0].id, {method:'POST', body:{pinned:true}, expect:405});

  const log = (await DB.prepare("SELECT action, summary FROM audit_log WHERE action IN ('event.pin', 'notice.pin') ORDER BY id").all()).results;
  assert.ok(log.some(row => row.action === 'event.pin' && /가상 고정 3 · 고정 \(가상 고정 0 고정 해제\)/.test(row.summary)));
  assert.ok(log.some(row => row.action === 'notice.pin' && row.summary === '가상 공지 2 · 고정'));
});

// 일정 종류 (FLOW.md 6): every event is 정기 unless chosen, and only the kinds the 모임 규칙 count go into 줄서기 인정,
// the 반기 집계 and 출석 in 내 기록.
test('event kinds default to 정기 and the 모임 규칙 choose which kinds count', async t => {
  const {client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const {member} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name:'가상 종류 회원', birthday:'19850505'}});
  const year = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCFullYear() - 1;
  const settlement = {priorSingles:10, priorTubes:1, remainingSingles:2, courtDonation:0, confirmed:true};
  const ids = {};
  for (const [kind, date] of [[undefined, '08-02'], ['flash', '08-05'], ['social', '08-09']]) {
    const {event} = await pastEvent(admin, {...futureEvent(), date:year + '-' + date, deadline:year + '-' + date + 'T09:00', open:false, ...(kind && {kind})});
    ids[kind ?? 'regular'] = event.id;
    assert.equal(event.kind, kind ?? 'regular');
    const path = '/api/admin/events/' + event.id;
    await admin.request(path + '/attendance/' + member.id, {method:'PUT', body:{present:true, recognition:'direct'}});
    await admin.request(path + '/settlement', {method:'PUT', body:settlement});
  }
  await admin.request('/api/admin/events', {method:'POST', expect:400, body:{...futureEvent(), kind:'party'}});
  const {event: upcoming} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:futureEvent()});
  assert.equal((await admin.request('/api/admin/events/' + upcoming.id, {method:'PATCH', body:{kind:'match'}})).event.kind, 'match');

  const endpoint = '/api/admin/progress?year=' + year + '&half=2';
  const periods = async () => (await admin.request(endpoint)).members.find(row => row.id === member.id).periods;
  // The default counts 정기·번개·대회: the 모임 (social) is left out.
  assert.deepEqual(await periods(), [2, 0]);
  const rules = {periods:2, goal:3, kinds:['direct', 'substitute', 'approved'], reward:'manual'};
  await admin.request('/api/admin/rules', {method:'PUT', body:{...rules, eventKinds:['regular', 'flash', 'match', 'social']}});
  assert.deepEqual(await periods(), [3, 0]);
  await admin.request('/api/admin/rules', {method:'PUT', body:{...rules, eventKinds:['regular']}});
  assert.deepEqual(await periods(), [1, 0]);

  // 내 기록's 출석 follows the same rule (this year's months only count when the events are this year).
  const self = client();
  await self.login('가상 종류 회원', '19850505');
  assert.equal((await self.request('/api/public')).record.attendance.total, 1);
  await admin.request('/api/admin/rules', {method:'PUT', body:{...rules, eventKinds:['flash', 'social']}});
  assert.equal((await self.request('/api/public')).record.attendance.total, 2);
});

// 일정 취소 (FLOW.md 10): the event stays with its answers, closes its vote, leaves its pin and cannot be wrapped up or
// reopened until the cancel is undone; members see it as cancelled and cannot answer.
test('organisers cancel an event and undo it; a cancelled event keeps its answers but takes no votes or 정산', async t => {
  const {client, DB} = setup(t);
  const admin = client();
  await admin.adminLogin();
  await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name:'가상 취소 회원', birthday:'19860606'}});
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:futureEvent()});
  const path = '/api/admin/events/' + event.id;
  assert.equal(event.cancelled, false);
  const member = client();
  await member.login('가상 취소 회원', '19860606');
  await member.request('/api/votes/' + event.id, {method:'PUT', body:{slot:'o1', lunch:false}});
  await admin.request(path, {method:'PATCH', body:{pinned:true}});

  await admin.request(path, {method:'PATCH', body:{cancelled:true, notes:'우천'}, expect:400});
  const cancelled = (await admin.request(path, {method:'PATCH', body:{cancelled:true}})).event;
  assert.deepEqual([cancelled.cancelled, cancelled.open, cancelled.canVote, cancelled.pinnedAt], [true, false, false, null]);
  assert.equal(cancelled.voteClosed, true, 'cancelling records that the vote was closed, as 일정 수정 does');
  // Answers stay; members see the event as cancelled and cannot answer.
  assert.equal((await admin.request(path)).roster.find(row => row.slot).slot, 'o1');
  const listed = (await member.request('/api/public')).events.find(item => item.id === event.id);
  assert.deepEqual([listed.cancelled, listed.canVote, listed.mySlot], [true, false, 'o1']);
  assert.equal((await member.request('/api/public/vote/' + event.id)).event.cancelled, true);
  await member.request('/api/votes/' + event.id, {method:'PUT', body:{slot:'o2', lunch:false}, expect:[403, 404, 409]});
  // No vote and no 마무리 until the cancel is undone; other edits still save.
  assert.match((await admin.request(path, {method:'PATCH', body:{open:true}, expect:409})).error, /취소를 풀어/);
  await admin.request(path, {method:'PATCH', body:{notes:'우천으로 취소해요'}});
  const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await admin.request(path, {method:'PATCH', body:{date:today, deadline:today + 'T00:00'}});
  const settlement = {priorSingles:10, priorTubes:1, remainingSingles:2, courtDonation:0, confirmed:true};
  assert.match((await admin.request(path + '/settlement', {method:'PUT', body:settlement, expect:409})).error, /취소한 일정은 정산/);
  assert.match((await admin.request(path, {method:'PATCH', body:{pinned:true}, expect:409})).error, /취소한 일정은 고정/);

  // Undo: the event is live again with its vote still closed; it can be wrapped up, and then no longer cancelled.
  const restored = (await admin.request(path, {method:'PATCH', body:{cancelled:false}})).event;
  assert.deepEqual([restored.cancelled, restored.open, restored.voteClosed], [false, false, true]);
  await admin.request(path + '/settlement', {method:'PUT', body:settlement});
  assert.match((await admin.request(path, {method:'PATCH', body:{cancelled:true}, expect:409})).error, /정산을 확정한 일정/);
  await admin.request('/api/admin/events/00000000-0000-4000-8000-000000000000', {method:'PATCH', body:{cancelled:true}, expect:404});

  const log = (await DB.prepare("SELECT summary FROM audit_log WHERE action = 'event.cancel' ORDER BY id").all()).results.map(row => row.summary);
  assert.equal(log.length, 2);
  assert.match(log[0], / · 취소$/);
  assert.match(log[1], / · 취소 풀기$/);
});

// 상단 고정 under two organisers (verification note, 2026-11-26): while one asks to pin a fourth event in place of
// the oldest, another frees a place and pins that same event first. The first request must not also let go of the
// oldest pin for nothing.
test('a pin another organiser made first lets go of nothing', async t => {
  const {client, DB} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const other = client('203.0.113.20');
  await other.adminLogin();
  const events = [];
  for (let index = 0; index < 4; index += 1) {
    events.push((await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...futureEvent(), title:'가상 동시 ' + index}})).event);
  }
  const path = event => '/api/admin/events/' + event.id;
  for (const event of events.slice(0, 3)) await admin.request(path(event), {method:'PATCH', body:{pinned:true}});
  let raced = false;
  DB.onRead(async statement => {
    if (raced || !statement.startsWith('SELECT id, title, pinned_at FROM events')) return;
    raced = true;
    await other.request(path(events[1]), {method:'PATCH', body:{pinned:false}});
    await other.request(path(events[3]), {method:'PATCH', body:{pinned:true}});
  });
  const result = await admin.request(path(events[3]), {method:'PATCH', body:{pinned:true, replaceOldest:true}});
  assert.equal(raced, true);
  assert.ok(result.pinnedAt);
  assert.equal(result.released, null);
  const pinned = (await admin.request('/api/admin')).events.filter(event => event.pinnedAt)
    .sort((a, b) => a.pinnedAt - b.pinnedAt).map(event => event.title);
  assert.deepEqual(pinned, ['가상 동시 0', '가상 동시 2', '가상 동시 3']);
});

test('guest payments and shuttle stock carry from the preceding confirmed session without changing legacy records', async t => {
  const {client, DB} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const day = offset => new Date(Date.now() + (9 + offset * 24) * 60 * 60 * 1000).toISOString().slice(0, 10);
  const create = async (date, time = '10:00') => (await pastEvent(admin, {...futureEvent(), date, time, deadline:date + 'T09:00', open:false})).event;
  const path = event => '/api/admin/events/' + event.id;
  const save = (event, body, expect = 200) => admin.request(path(event) + '/settlement', {method:'PUT', body, expect});
  const old = await create(day(-2));
  const current = await create(day(-1));
  const later = await create(day(-1), '11:00');
  const legacy = {priorSingles:2, priorTubes:1, remainingSingles:3, courtDonation:0, confirmed:true};
  assert.deepEqual((await save(old, legacy)).settlement, legacy);

  const initial = await admin.request(path(current));
  assert.deepEqual(initial.carryStock, {shuttles:17, date:old.date, time:old.time});
  const fields = {name:'가상 게스트', status:'arrived', paid:true};
  const guestPath = path(current) + '/guests';
  const stored = await admin.request(path(current) + '/guest-records', {method:'POST', body:{...fields, transferWon:5000, receivedShuttles:2}, expect:201});
  const {id} = stored.guest;
  const olderEdit = await admin.request(guestPath, {method:'POST', body:{...fields, id, status:'confirmed'}});
  assert.deepEqual([olderEdit.guest.transferWon, olderEdit.guest.receivedShuttles], [5000, 2]);
  await admin.request(guestPath, {method:'POST', body:{...fields, id, transferWon:-1}, expect:400});

  const stock = {openingShuttles:17, addedShuttles:2, usedShuttles:5, courtDonation:7000, confirmed:false};
  await save(current, {...stock, usedShuttles:20}, 400);
  await save(current, stock);
  assert.equal((await admin.request(path(later))).carryStock.shuttles, 17, 'drafts do not carry forward');
  assert.deepEqual((await save(current, {...stock, confirmed:true})).settlement,
    {...stock, confirmed:true, closingShuttles:14, priorSingles:0, priorTubes:0, remainingSingles:14});
  assert.deepEqual((await admin.request(path(later))).carryStock, {shuttles:14, date:current.date, time:current.time});
  assert.deepEqual((await admin.request(path(old))).settlement, legacy);
  await DB.prepare('UPDATE settlements SET prior_singles=2, prior_tubes=1, remaining_singles=4 WHERE event_id=?').bind(current.id).run();
  assert.equal((await admin.request(path(later))).carryStock.shuttles, 18, 'stock edited by the old Worker is not lost');
  assert.equal((await admin.request(path(current))).settlement.openingShuttles, undefined);
  const future = (await admin.request('/api/admin/events', {method:'POST', expect:201, body:futureEvent()})).event;
  assert.equal((await admin.request(path(future), {method:'PATCH', body:{open:false}})).event.voteClosed, true);
  assert.equal((await admin.request(path(future), {method:'PATCH', body:{open:true}})).event.voteClosed, undefined);
  await admin.request(guestPath, {method:'POST', body:{...fields, id, transferWon:null}, expect:409});
});

test('optional capacity admits in order and promotes the first waiting member without exceeding the cap', async t => {
  const {DB, client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const invites = [];
  const ids = [];
  for (const [i, birthday] of ['19800501', '19810502', '19820503', '19830504'].entries()) {
    const name = '가상 신청 회원 ' + i;
    const {member: saved} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name, birthday}});
    ids.push(saved.id);
    const member = client('203.0.113.' + (60 + i));
    await member.login(name, birthday.slice(2));
    invites.push(member);
  }
  const [one, two, three, four] = invites;
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...futureEvent(), capacity:2}});
  const vote = '/api/votes/' + event.id;
  const edit = '/api/admin/events/' + event.id;
  const answer = (client, slot, lunch = false) => client.request(vote, {method:'PUT', body:{slot, lunch}});
  const read = async client => (await client.request(vote)).vote;
  assert.equal((await answer(one, 'o1')).vote.waitingPosition, undefined);
  await Promise.all([answer(two, 'o2', true), answer(three, 'o1', true)]);
  const spots = await Promise.all([read(two), read(three)]);
  const [confirmed, waiting] = spots[0].waitingPosition ? [three, two] : [two, three];
  assert.equal((await read(waiting)).waitingPosition, 1);
  const later = await answer(four, 'o2', true);
  assert.equal(later.vote.waitingPosition, 2);
  assert.equal(later.counts.o1 + later.counts.o2, 2);
  assert.equal(later.counts.waiting, 2);
  assert.equal(later.counts.lunch, 1);
  const roster = (await admin.request(edit)).roster;
  assert.deepEqual(roster.filter(row => row.waitingPosition).map(row => row.waitingPosition).sort(), [1, 2]);
  await answer(waiting, 'o2', true);
  assert.equal((await read(waiting)).waitingPosition, 1, 'slot changes retain queue position');
  await answer(one, 'no');
  assert.equal((await read(waiting)).waitingPosition, undefined, 'first waiting member is now confirmed');
  assert.equal((await read(four)).waitingPosition, 1);
  assert.equal((await answer(one, 'o1')).vote.waitingPosition, 2, 'returning from no joins last');
  await answer(confirmed, null);
  const listing = (await four.request('/api/public')).events.find(item => item.id === event.id);
  assert.equal(listing.myWaitingPosition, undefined);
  assert.equal(listing.counts.o1 + listing.counts.o2, 2);
  assert.equal(listing.counts.waiting, 1);
  const own = (await one.request('/api/public')).events.find(item => item.id === event.id);
  assert.equal(own.myWaitingPosition, 1);
  const publicPage = await client('203.0.113.81').request('/api/public/vote/' + event.id);
  assert.equal(publicPage.event.capacity, 2);
  assert.doesNotMatch(JSON.stringify(publicPage), /waitingPosition|가상 신청 회원/);
  await admin.request(edit, {method:'PATCH', body:{capacity:1}, expect:409});
  await admin.request(edit, {method:'PATCH', body:{cancelled:true}});
  await admin.request('/api/admin/members/' + ids[3], {method:'PATCH', body:{active:false}});
  await admin.request(edit, {method:'PATCH', body:{cancelled:false}});
  assert.equal((await read(one)).waitingPosition, undefined, 'deactivation releases a place even if a cancelled event is restored');
  await admin.request(edit, {method:'PATCH', body:{capacity:3}});
  assert.equal((await read(one)).waitingPosition, undefined);
  await admin.request(edit, {method:'PATCH', body:{capacity:null}});
  assert.deepEqual((await read(one)), {slot:'o1', lunch:false});

  const unlimited = (await admin.request('/api/admin/events', {method:'POST', expect:201, body:futureEvent()})).event;
  const unlimitedVote = '/api/votes/' + unlimited.id;
  await one.request(unlimitedVote, {method:'PUT', body:{slot:'o1', lunch:false}});
  await admin.request('/api/admin/members/' + ids[0], {method:'PATCH', body:{active:false}});
  await admin.request('/api/admin/events/' + unlimited.id, {method:'PATCH', body:{capacity:1}});
  const admitted = await two.request(unlimitedVote, {method:'PUT', body:{slot:'o1', lunch:false}});
  assert.equal(admitted.vote.waitingPosition, undefined, 'a previously inactive member does not hold a newly limited spot');

  const rescheduled = (await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...futureEvent(), capacity:1}})).event;
  const rescheduledVote = '/api/votes/' + rescheduled.id;
  const rescheduledPath = '/api/admin/events/' + rescheduled.id;
  await two.request(rescheduledVote, {method:'PUT', body:{slot:'o2', lunch:false}});
  await DB.prepare("UPDATE events SET date=date('now','-2 days'), open=0 WHERE id=?").bind(rescheduled.id).run();
  await admin.request('/api/admin/members/' + ids[1], {method:'PATCH', body:{active:false}});
  assert.equal((await admin.request(rescheduledPath)).roster.find(row => row.id === ids[1]).slot, 'o2');
  await admin.request(rescheduledPath, {method:'PATCH', body:{date:rescheduled.date, open:true}});
  const newlyAdmitted = await three.request(rescheduledVote, {method:'PUT', body:{slot:'o1', lunch:false}});
  assert.equal(newlyAdmitted.vote.waitingPosition, undefined, 'a rescheduled event releases an inactive member’s spot');
});

// Deactivating a member releases their place only in events still to come (2026-11-27 검토): an event with a limit that
// already ended today keeps who said they would come, and the waiting member is not promoted after the fact.
test('deactivating a member keeps the answers of a limited event that ended earlier today', async t => {
  const local = new Date(Date.now() + 9 * 60 * 60 * 1000);
  if (local.toISOString().slice(11, 16) < '00:05') return t.skip('needs an event that ended earlier today (KST)');
  const {client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const people = [];
  for (const [i, birthday] of ['19800601', '19810602'].entries()) {
    const name = '가상 끝난 일정 회원 ' + i;
    const {member} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name, birthday}});
    const session = client('203.0.113.' + (90 + i));
    await session.login(name, birthday.slice(2));
    people.push({id: member.id, session});
  }
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...futureEvent(), capacity:1}});
  const path = '/api/admin/events/' + event.id;
  for (const {session} of people) await session.request('/api/votes/' + event.id, {method:'PUT', body:{slot:'o1', lunch:false}});
  const today = local.toISOString().slice(0, 10);
  await admin.request(path, {method:'PATCH', body:{date:today, time:'00:02', endTime:'00:03', earlyTime:'00:00', lateTime:'00:01', deadline:today + 'T00:00', open:false}});
  const before = (await admin.request(path)).roster.map(row => [row.id, row.slot, row.waitingPosition ?? null]);
  await admin.request('/api/admin/members/' + people[0].id, {method:'PATCH', body:{active:false}});
  const after = (await admin.request(path)).roster.map(row => [row.id, row.slot, row.waitingPosition ?? null]);
  assert.deepEqual(after, before);

  // An event still to come releases the place as before.
  const {event: coming} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...futureEvent(), capacity:1}});
  await people[1].session.request('/api/votes/' + coming.id, {method:'PUT', body:{slot:'o1', lunch:false}});
  await admin.request('/api/admin/members/' + people[1].id, {method:'PATCH', body:{active:false}});
  assert.equal((await admin.request('/api/admin/events/' + coming.id)).roster.find(row => row.id === people[1].id)?.slot ?? null, null);
});

test('회원 명단: signed-in members see active members with no memo or credentials, others as counts only', async t => {
  const { client } = setup(t);
  const admin = client();
  await admin.adminLogin();
  const { member: kept } = await admin.request('/api/admin/members', {
    method:'POST', expect:201, body:{name:'명단 회원 가', birthday:'19880517', memo:'메모는 운영진만', grade:'B', gender:'female', phone:'01055556666'}
  });
  const { member: resting } = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name:'명단 회원 나', birthday:'19770210'}});
  await admin.request('/api/admin/members/' + resting.id, {method:'PATCH', body:{active:false}});
  // Today's event, 마무리 confirmed: 명단 회원 가 came (출석, no 인정); the organiser came with a 줄서기 인정.
  const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const {event: done} = await pastEvent(admin, {...futureEvent(), title:'가상 오늘 운동', date:today, time:'00:02', endTime:'00:30', earlyTime:'00:00', lateTime:'00:01', deadline:today + 'T00:00', open:false});
  const organizerId = (await admin.request('/api/admin')).organizers[0].id;
  const attendance = '/api/admin/events/' + done.id + '/attendance/';
  await admin.request(attendance + kept.id, {method:'PUT', body:{present:true, recognition:null}});
  await admin.request(attendance + organizerId, {method:'PUT', body:{present:true, recognition:'direct'}});
  await admin.request('/api/admin/events/' + done.id + '/settlement', {method:'PUT', body:{priorSingles:0, priorTubes:0, remainingSingles:0, courtDonation:0, confirmed:true}});

  const visitor = client('203.0.113.40');
  await visitor.request('/api/roster', {expect:401});
  await visitor.request('/api/roster/' + kept.id, {expect:401});

  const member = client('203.0.113.41');
  await member.login('명단 회원 가', '19880517');
  const listing = await member.request('/api/roster');
  assert.deepEqual(Object.keys(listing).sort(), ['half', 'members', 'rules', 'year']);
  assert.deepEqual(Object.keys(listing.rules).sort(), ['goal', 'periods', 'reward']);
  const names = listing.members.map(row => row.name);
  assert.ok(names.includes('명단 회원 가'));
  assert.ok(!names.includes('명단 회원 나'), 'a member who stopped is not listed');
  for (const row of listing.members) {
    assert.deepEqual(Object.keys(row).sort(),
      ['affiliation', 'attended', 'birthYear', 'eligible', 'gender', 'grade', 'id', 'name', 'organizer', 'periods', 'rewarded']);
  }
  assert.ok(!JSON.stringify(listing).includes('메모는 운영진만'), 'the memo never leaves the server');
  // The stored birthday (worker/migrations/0017, 비밀번호 재설정) never leaves either, only the year for the age.
  assert.ok(!JSON.stringify(listing).includes('880517'), 'the birthday never leaves the server');
  // Nor the phone number (사용자 요청 2026-11-29: another member's 전화번호 and 생년월일 are for the organisers only).
  assert.ok(!JSON.stringify(listing).includes('5555'), 'the phone number never leaves the server');
  const mine = listing.members.find(row => row.id === kept.id);
  assert.equal(mine.grade, 'B');
  assert.equal(mine.organizer, false);
  assert.equal(mine.attended, 1, 'this half\'s 출석');
  assert.equal(mine.periods.reduce((sum, count) => sum + count, 0), 0, '출석 without 인정 is not a 줄서기 인정');
  const staff = listing.members.find(row => row.id === organizerId);
  assert.equal(staff.attended, 1);
  assert.equal(staff.periods.reduce((sum, count) => sum + count, 0), 1);
  assert.ok(listing.members.some(row => row.organizer), 'the organiser is on the list with the 운영 권한 marked');

  // The same 줄서기 인정 numbers as the organisers' 반기 집계.
  const report = await admin.request(`/api/admin/progress?year=${listing.year}&half=${listing.half}`);
  for (const row of listing.members) {
    const counted = report.members.find(entry => entry.id === row.id);
    assert.deepEqual(row.periods, counted.periods);
    assert.equal(row.eligible, counted.eligible);
  }

  const self = await member.request('/api/roster/' + kept.id);
  assert.equal(self.member.id, kept.id);
  assert.ok(Array.isArray(self.record.attendance.months), 'my own 출석 comes month by month');
  const organizer = listing.members.find(row => row.organizer);
  const other = await member.request('/api/roster/' + organizer.id);
  assert.deepEqual(Object.keys(other.record.attendance), ['total'], 'someone else\'s 출석 is a total only');
  const marks = other.record.periods.flat();
  assert.equal(marks.length, 1, 'the organiser\'s one 인정 is counted');
  for (const mark of marks) assert.deepEqual(Object.keys(mark), ['kind'], 'someone else\'s 인정 comes without its date');
  // The organiser reading their own record (an organiser is a member too) sees the date of their 인정.
  const own = await admin.request('/api/roster/' + organizerId);
  assert.deepEqual(own.record.periods.flat().map(mark => mark.date), [today], 'my own 인정 keeps its dates');
  assert.ok(Array.isArray(own.record.attendance.months));
  assert.ok(!JSON.stringify(other).includes('메모'));
  assert.ok(!JSON.stringify(self).includes('880517'));
  assert.ok(!JSON.stringify(self).includes('5555'), 'not even on my own 출석 현황');

  await member.request('/api/roster/' + resting.id, {expect:404});
  await member.request('/api/roster', {method:'POST', body:{}, expect:405});
});

test('전화번호: organisers keep a member\'s phone as digits with dashes, and no list shows it', async t => {
  const { client } = setup(t);
  const admin = client();
  await admin.adminLogin();
  const { member } = await admin.request('/api/admin/members', {
    method:'POST', expect:201, body:{name:'전화 회원 가', birthday:'19880517', phone:'010 1234 5678'}
  });
  const profile = () => admin.request('/api/admin/members/' + member.id).then(result => result.member.phone);
  assert.equal(await profile(), '010-1234-5678', 'kept the same way whatever way it was typed');
  await admin.request('/api/admin/members/' + member.id, {method:'PATCH', body:{phone:'01098765432'}});
  assert.equal(await profile(), '010-9876-5432');
  await admin.request('/api/admin/members/' + member.id, {method:'PATCH', body:{phone:'+82 10-2222-3333'}});
  assert.equal(await profile(), '010-2222-3333', 'a +82 number is the same 010 number');
  await admin.request('/api/admin/members/' + member.id, {method:'PATCH', body:{phone:'0505-123-4567'}});
  assert.equal(await profile(), '0505-123-4567', 'a 050x number keeps its four-digit head');
  await admin.request('/api/admin/members/' + member.id, {method:'PATCH', body:{phone:'02-123-4567'}});
  assert.equal(await profile(), '02-123-4567');
  await admin.request('/api/admin/members/' + member.id, {method:'PATCH', body:{phone:'전화 없음'}, expect:400});
  await admin.request('/api/admin/members/' + member.id, {method:'PATCH', body:{phone:'010-12'}, expect:400});
  await admin.request('/api/admin/members', {method:'POST', body:{name:'전화 회원 나', birthday:'19770210', phone:'12345'}, expect:400});
  await admin.request('/api/admin/members/' + member.id, {method:'PATCH', body:{name:'전화 회원 가 수정'}});
  assert.equal(await profile(), '02-123-4567', 'a save without the field leaves it');

  // Only on the member's own page for organisers: not the 회원 관리 list, not the members' 회원 탭.
  const listing = await admin.request('/api/admin');
  assert.ok(!JSON.stringify(listing.members).includes('123-4567'));
  const reader = client('203.0.113.42');
  await reader.login('전화 회원 가 수정', '19880517');
  assert.ok(!JSON.stringify(await reader.request('/api/roster')).includes('123-4567'));
  assert.ok(!JSON.stringify(await reader.request('/api/roster/' + member.id)).includes('123-4567'));

  await admin.request('/api/admin/members/' + member.id, {method:'PATCH', body:{phone:''}});
  assert.equal(await profile(), '', 'empty clears it');
});

test('회원 삭제: organisers remove a member with their records, never themselves or someone with the 운영 권한', async t => {
  const { client } = setup(t);
  const admin = client();
  await admin.adminLogin();
  const { member: gone } = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name:'삭제 회원 가', birthday:'19880517'}});
  const { member: stays } = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name:'삭제 회원 나', birthday:'19770210'}});
  const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const {event: done} = await pastEvent(admin, {...futureEvent(), title:'가상 삭제 전 운동', date:today, time:'00:02', endTime:'00:30', earlyTime:'00:00', lateTime:'00:01', deadline:today + 'T00:00', open:false});
  const attendance = '/api/admin/events/' + done.id + '/attendance/';
  await admin.request(attendance + gone.id, {method:'PUT', body:{present:true, recognition:'direct'}});
  await admin.request(attendance + stays.id, {method:'PUT', body:{present:true, recognition:'direct'}});
  await admin.request('/api/admin/events/' + done.id + '/settlement', {method:'PUT', body:{priorSingles:0, priorTubes:0, remainingSingles:0, courtDonation:0, confirmed:true}});
  const signedIn = client('203.0.113.43');
  await signedIn.login('삭제 회원 가', '19880517');

  const organizerId = (await admin.request('/api/admin')).organizers[0].id;
  assert.match((await admin.request('/api/admin/members/' + organizerId + '/delete', {method:'POST', body:{}, expect:409})).error, /내 계정/);
  await admin.request('/api/admin/organizers/' + stays.id, {method:'PATCH', body:{active:true}});
  assert.match((await admin.request('/api/admin/members/' + stays.id + '/delete', {method:'POST', body:{}, expect:409})).error, /운영 권한/);
  await admin.request('/api/admin/organizers/' + stays.id, {method:'PATCH', body:{active:false}});

  assert.deepEqual((await admin.request('/api/admin/members/' + gone.id + '/delete', {method:'POST', body:{}})).deleted, {id:gone.id, name:'삭제 회원 가'});
  await admin.request('/api/admin/members/' + gone.id, {expect:404});
  assert.ok(!(await admin.request('/api/admin')).members.some(row => row.id === gone.id));
  const detail = await admin.request('/api/admin/events/' + done.id);
  assert.ok(!JSON.stringify(detail).includes(gone.id), 'gone from the event\'s roster and 출석');
  const report = await admin.request(`/api/admin/progress?year=${today.slice(0, 4)}&half=${Number(today.slice(5, 7)) <= 6 ? 1 : 2}`);
  assert.ok(!report.members.some(row => row.id === gone.id));
  assert.equal(report.members.find(row => row.id === stays.id).periods.reduce((sum, count) => sum + count, 0), 1, 'the others keep theirs');
  await signedIn.request('/api/roster', {expect:401});
  await admin.request('/api/admin/members/' + gone.id + '/delete', {method:'POST', body:{}, expect:404});
});

test('기기 기억: wrong tries from everywhere lock an organiser\'s name, except on a device they signed in on before', async t => {
  const { client } = setup(t);
  const phone = client('203.0.113.50');
  assert.equal((await phone.adminLogin()).user.role, 'admin');
  await phone.request('/api/admin/logout', {method:'POST', body:{}});
  assert.match(phone.cookie, /suncok19-device=/, 'the note stays after sign-out');
  assert.doesNotMatch(phone.cookie, /suncok19-member=/);
  // Someone tries the organiser's name from 20 places: the shared budget runs out.
  for (let place = 1; place <= 20; place++) await client(`198.51.100.${place}`).adminLogin({ pin:'000001', expect:401 });
  await client('198.51.100.99').adminLogin({ expect:429 });
  // The organiser's own phone still signs in (from a new place too), with the right number only.
  assert.equal((await phone.adminLogin()).user.role, 'admin');
  const note = phone.cookie.split('; ').find(pair => pair.includes('-device='));
  const moved = client('192.0.2.7'); // the same phone on another network
  assert.equal((await moved.request('/api/login', {method:'POST', body:{name:adminId, credential:adminPin}, headerCookie:note})).user.role, 'admin');
  await phone.request('/api/admin/logout', {method:'POST', body:{}});
  await phone.adminLogin({ pin:'000002', expect:401 });
  // A note forged or signed for someone else does not free anyone.
  const forged = client('192.0.2.8');
  const [, id, expires] = /suncok19-device=([0-9a-f-]{36})\.(\d{10})\./.exec(phone.cookie);
  await forged.request('/api/login', {method:'POST', body:{name:adminId, credential:adminPin}, expect:429,
    headerCookie:`__Host-suncok19-device=${id}.${expires}.${'0'.repeat(64)}`});
  // The note still keeps this place's own limit: five wrong tries here, then the sixth waits.
  const noted = client('192.0.2.9');
  for (let i = 0; i < 5; i++) await noted.request('/api/login', {method:'POST', body:{name:adminId, credential:'000003'}, expect:401, headerCookie:note});
  await noted.request('/api/login', {method:'POST', body:{name:adminId, credential:adminPin}, expect:429, headerCookie:note});
  // A member's own genuine note does not free an organiser's name.
  const member = client('192.0.2.10');
  await phone.adminLogin();
  await phone.request('/api/admin/members', {method:'POST', expect:201, body:{name:'노트회원', birthday:'19900101', gender:'female', grade:'C'}});
  await member.login('노트회원', '900101');
  const memberNote = member.cookie.split('; ').find(pair => pair.includes('-device='));
  assert.ok(memberNote);
  await client('192.0.2.11').request('/api/login', {method:'POST', body:{name:adminId, credential:adminPin}, expect:429, headerCookie:memberNote});
  // Changing the number voids every older note (a lost phone stops counting), and the phone that changed it gets a new one.
  await phone.request('/api/admin/pin', {method:'POST', body:{currentPin:adminPin, newPin:'316794'}});
  await client('192.0.2.12').request('/api/login', {method:'POST', body:{name:adminId, credential:'316794'}, expect:429, headerCookie:note});
  assert.equal((await client('192.0.2.13').request('/api/login', {method:'POST', body:{name:adminId, credential:'316794'},
    headerCookie:phone.cookie.split('; ').find(pair => pair.includes('-device='))})).user.role, 'admin');
});

// 게스트 신청 (사용자 결정 2026-12-09, FLOW.md 14): a member who answered 참석 brings up to two guests as 신청 while the vote
// is open, takes back only their own 신청, and 불참 or 응답 취소 takes those back too. Organisers keep the 운영 화면's 게스트.
test('게스트 신청: members add up to two guests while coming and the vote is open, and take back only their own 신청', async t => {
  const {client, DB} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const profiles = [{name:'가상 초대 회원', birthday:'19850505'}, {name:'가상 다른 회원', birthday:'19850606'}];
  for (const profile of profiles) await admin.request('/api/admin/members', {method:'POST', expect:201, body:profile});
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:futureEvent()});
  const host = client('203.0.113.51');
  const other = client('203.0.113.52');
  await host.login(profiles[0].name, '850505');
  await other.login(profiles[1].name, '850606');
  const votePath = '/api/votes/' + event.id;
  const guestPath = votePath + '/guests';
  const add = (who, body, expect = 201) => who.request(guestPath, {method:'POST', body, expect});
  const cancel = (who, id, expect = 200) => who.request(guestPath + '/' + id + '/cancel', {method:'POST', body:{}, expect});

  // Signed out: nothing; on the roster but not coming (no answer, 불참): refused.
  await client('203.0.113.53').request(guestPath, {method:'POST', body:{name:'가상 게스트', level:''}, expect:401});
  assert.deepEqual(await host.request(votePath), {vote:null, guests:[], guestFee:{won:null, how:''}});
  await add(host, {name:'가상 게스트', level:''}, 409);
  await host.request(votePath, {method:'PUT', body:{slot:'no', lunch:false}});
  await add(host, {name:'가상 게스트', level:''}, 409);
  await host.request(votePath, {method:'PUT', body:{slot:'o2', lunch:false}});

  // 이름 1~20자, 급수 from the members' list.
  await add(host, {name:'', level:''}, 400);
  await add(host, {name:'가'.repeat(21), level:''}, 400);
  await add(host, {name:'가상 게스트', level:'Z'}, 400);
  const first = await add(host, {name:' 가상 게스트 하나 ', level:'B'});
  assert.deepEqual(first.guest, {id:first.guest.id, name:'가상 게스트 하나', level:'B', status:'pending'});
  const second = await add(host, {name:'가상 게스트 둘', level:''});
  assert.equal(second.guests.length, 2);
  // At most two at a time (취소 not counted).
  await add(host, {name:'가상 게스트 셋', level:''}, 409);
  // The vote card's line counts guests apart from the members; names never leave the organisers' screen.
  assert.equal((await client('203.0.113.54').request('/api/public/vote/' + event.id)).event.counts.guests, 2);
  const status = await client('203.0.113.54').request('/api/public/vote/' + event.id + '/responses');
  assert.equal(status.guests, 2);
  assert.doesNotMatch(JSON.stringify(status), /가상 게스트/);

  // The organisers see who brings each guest, by member id (the free-text invitedBy untouched).
  const detail = await admin.request('/api/admin/events/' + event.id);
  const hostId = detail.roster.find(row => row.name === profiles[0].name).id;
  assert.deepEqual(detail.guests.map(guest => [guest.name, guest.status, guest.level, guest.invitedBy, guest.invitedMember]), [
    ['가상 게스트 하나', 'pending', 'B', '', {id:hostId, name:profiles[0].name}],
    ['가상 게스트 둘', 'pending', '', '', {id:hostId, name:profiles[0].name}]
  ]);

  // Only one's own 신청: another member is refused, an unknown guest is not there.
  await other.request(votePath, {method:'PUT', body:{slot:'o1', lunch:false}});
  await cancel(other, first.guest.id, 403);
  await cancel(host, '00000000-0000-4000-8000-000000000000', 404);
  assert.deepEqual((await cancel(host, second.guest.id)).guests.map(guest => guest.name), ['가상 게스트 하나']);
  await cancel(host, second.guest.id);
  const third = await add(host, {name:'가상 게스트 셋', level:'C'});
  // Once the organisers confirm a guest, it is theirs to change.
  await admin.request('/api/admin/events/' + event.id + '/guests', {method:'POST', body:{
    id:first.guest.id, name:'가상 게스트 하나', level:'B', invitedBy:'', status:'confirmed', paid:false
  }});
  await cancel(host, first.guest.id, 409);
  assert.deepEqual((await admin.request('/api/admin/events/' + event.id)).guests.find(guest => guest.id === first.guest.id).invitedMember,
    {id:hostId, name:profiles[0].name}, 'an organiser saving the guest keeps who brings it');

  // 불참 takes back the 신청, not the confirmed guest; the organisers' 변경 기록 says who did what.
  await host.request(votePath, {method:'PUT', body:{slot:'no', lunch:false}});
  assert.deepEqual((await host.request(votePath)).guests.map(guest => [guest.name, guest.status]), [['가상 게스트 하나', 'confirmed']]);
  assert.equal((await DB.prepare('SELECT status FROM guests WHERE id = ?').bind(third.guest.id).first()).status, 'cancelled');
  const log = (await DB.prepare("SELECT action, actor_name, summary FROM audit_log WHERE action IN ('guest.request', 'guest.withdraw') ORDER BY id").all()).results;
  assert.deepEqual(log.map(row => [row.action, row.actor_name]), [
    ['guest.request', profiles[0].name], ['guest.request', profiles[0].name], ['guest.withdraw', profiles[0].name],
    ['guest.withdraw', profiles[0].name], ['guest.request', profiles[0].name], ['guest.withdraw', profiles[0].name]
  ]);
  assert.match(log[0].summary, /가상 게스트 하나 \(B급\) · 가상 초대 회원님이 신청/);
  assert.match(log.at(-1).summary, /가상 게스트 셋 · 가상 초대 회원님이 불참으로 바꿔 함께 취소/);

  // 응답 취소 takes back the 신청 too.
  const mine = await add(other, {name:'가상 손님', level:''});
  await other.request(votePath, {method:'PUT', body:{slot:null, lunch:false}});
  assert.equal((await DB.prepare('SELECT status FROM guests WHERE id = ?').bind(mine.guest.id).first()).status, 'cancelled');

  // Closed, past the deadline or cancelled: no adding or taking back, and nothing changes.
  await other.request(votePath, {method:'PUT', body:{slot:'o1', lunch:false}});
  const kept = await add(other, {name:'가상 손님 둘', level:''});
  const eventPath = '/api/admin/events/' + event.id;
  await admin.request(eventPath, {method:'PATCH', body:{open:false}});
  await add(other, {name:'가상 손님 셋', level:''}, 409);
  await cancel(other, kept.guest.id, 409);
  await admin.request(eventPath, {method:'PATCH', body:{open:true}});
  await DB.prepare('UPDATE events SET deadline_at = 1 WHERE id = ?').bind(event.id).run();
  await add(other, {name:'가상 손님 셋', level:''}, 409);
  await cancel(other, kept.guest.id, 409);
  await DB.prepare('UPDATE events SET deadline_at = 4102444800, cancelled_at = 1 WHERE id = ?').bind(event.id).run();
  await add(other, {name:'가상 손님 셋', level:''}, 409);
  await cancel(other, kept.guest.id, 409);
  assert.equal((await DB.prepare('SELECT status FROM guests WHERE id = ?').bind(kept.guest.id).first()).status, 'pending');
  // Organisers still add and change guests whenever (setGuest), as before.
  await admin.request(eventPath + '/guests', {method:'POST', expect:201, body:{name:'가상 운영진 게스트', status:'confirmed', paid:true}});
});

// 게스트 비용 안내 (모임 규칙): organisers set the cost and how to pay; members read it with their own vote.
test('게스트 비용: organisers set the cost per guest and how to pay, empty hides it, and members only read it', async t => {
  const {client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name:'가상 비용 회원', birthday:'19870707'}});
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:futureEvent()});
  const member = client('203.0.113.61');
  await member.login('가상 비용 회원', '870707');
  assert.deepEqual((await admin.request('/api/admin')).guestFee, {won:null, how:''});
  await member.request('/api/admin/guest-fee', {method:'PUT', body:{won:5000, how:''}, expect:403});
  await admin.request('/api/admin/guest-fee', {method:'PUT', body:{won:-1, how:''}, expect:400});
  await admin.request('/api/admin/guest-fee', {method:'PUT', body:{won:5000, how:'가'.repeat(41)}, expect:400});
  assert.deepEqual((await admin.request('/api/admin/guest-fee', {method:'PUT', body:{won:5000, how:' 당일 현장에서 운영진에게 '}})).guestFee,
    {won:5000, how:'당일 현장에서 운영진에게'});
  assert.deepEqual((await member.request('/api/votes/' + event.id)).guestFee, {won:5000, how:'당일 현장에서 운영진에게'});
  // Emptied, the members' line is hidden (won null).
  await admin.request('/api/admin/guest-fee', {method:'PUT', body:{won:'', how:''}});
  assert.deepEqual((await member.request('/api/votes/' + event.id)).guestFee, {won:null, how:''});
});

// 기본 신청 정원 (환씨 결정 2026-12-10, FLOW.md 19): 모임 규칙's number a new event's 정원 starts at, 20 to begin with,
// 1 to 10000 or none (정원 없이 받기); organisers only.
test('기본 신청 정원: starts at 20, organisers set 1 to 10000 or none, members cannot', async t => {
  const {client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name:'가상 정원 회원', birthday:'19880808'}});
  const member = client('203.0.113.62');
  await member.login('가상 정원 회원', '880808');
  assert.equal((await admin.request('/api/admin')).defaultCapacity, 20);
  await member.request('/api/admin/default-capacity', {method:'PUT', body:{capacity:30}, expect:403});
  for (const capacity of [0, -1, 10001, 2.5, '30']) await admin.request('/api/admin/default-capacity', {method:'PUT', body:{capacity}, expect:400});
  assert.deepEqual(await admin.request('/api/admin/default-capacity', {method:'PUT', body:{capacity:24}}), {defaultCapacity:24});
  assert.equal((await admin.request('/api/admin')).defaultCapacity, 24);
  assert.deepEqual(await admin.request('/api/admin/default-capacity', {method:'PUT', body:{capacity:null}}), {defaultCapacity:null});
  assert.deepEqual(await admin.request('/api/admin/default-capacity'), {defaultCapacity:null});
});

// 식사 옵션 (환씨 결정 2026-12-09, FLOW.md 16): 식사 여부도 묻기 per event, off for a new one. An event that does not
// ask saves lunch as 0 whatever is sent, and one that stops asking keeps the answers it had, hidden from every count and
// list until it asks again. Only organisers turn it on or off.
test('식사 여부 묻기: off by default, lunch saved as 0 where it is off, answers hidden not deleted, organisers only', async t => {
  const {DB, client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const profile = {name:'가상 식사 회원', birthday:'19800606'};
  const {member} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:profile});
  const voter = client('203.0.113.70');
  await voter.login(profile.name, '800606');
  const stored = async id => (await DB.prepare('SELECT lunch FROM votes WHERE event_id = ? AND member_id = ?').bind(id, member.id).first()).lunch;

  // A new event asks no 식사 unless told; 일정 수정 without the field keeps what it had.
  const {mealVote, ...plain} = futureEvent();
  assert.equal(mealVote, true);
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:plain});
  assert.equal(event.mealVote, false);
  const edit = '/api/admin/events/' + event.id;
  assert.equal((await admin.request(edit, {method:'PATCH', body:{notes:'바뀐 안내'}})).event.mealVote, false);

  // lunch true on an event that does not ask: saved as 0, from the member and from the organisers' 대신 응답.
  const vote = '/api/votes/' + event.id;
  const answered = await voter.request(vote, {method:'PUT', body:{slot:'o1', lunch:true}});
  assert.equal(answered.vote.lunch, false);
  assert.equal(answered.counts.lunch, 0);
  assert.equal(await stored(event.id), 0);
  const override = await admin.request(`${edit}/votes/${member.id}`, {method:'PUT', body:{slot:'o2', lunch:true}});
  assert.deepEqual(override.vote, {slot:'o2', lunch:false});
  assert.equal(await stored(event.id), 0);

  // A member session cannot turn it on or off; the organisers can.
  await voter.request(edit, {method:'PATCH', body:{mealVote:true}, expect:403});
  assert.equal((await admin.request(edit)).event.mealVote, false);
  assert.equal((await admin.request(edit, {method:'PATCH', body:{mealVote:true}})).event.mealVote, true);
  assert.equal((await voter.request(vote, {method:'PUT', body:{slot:'o1', lunch:true}})).vote.lunch, true);
  assert.equal(await stored(event.id), 1);

  // Turned off again: the answer stays saved but shows nowhere (counts, 응답 명단, 투표 현황, one's own answer).
  assert.equal((await admin.request(edit, {method:'PATCH', body:{mealVote:false}})).event.mealVote, false);
  await voter.request(edit, {method:'PATCH', body:{mealVote:false}, expect:403});
  assert.equal(await stored(event.id), 1);
  assert.equal((await voter.request('/api/public/vote/' + event.id)).event.counts.lunch, 0);
  assert.equal((await voter.request('/api/public')).events.find(item => item.id === event.id).counts.lunch, 0);
  assert.equal((await voter.request(vote)).vote.lunch, false);
  assert.equal((await admin.request(edit)).roster.find(row => row.id === member.id).lunch, false);
  const status = await voter.request('/api/public/vote/' + event.id + '/responses');
  assert.doesNotMatch(JSON.stringify(status), /lunch/);
  // Asking again shows the kept answer as it was.
  await admin.request(edit, {method:'PATCH', body:{mealVote:true}});
  assert.equal((await voter.request(vote)).vote.lunch, true);
  assert.equal((await voter.request('/api/public/vote/' + event.id)).event.counts.lunch, 1);
});

// 투표 선택지 (환씨 결정 2026-12-09, FLOW.md 17): an event takes 1~4 참석 선택지 (name, optional time) and 불참; counts,
// 투표 현황 and answers go by the option's key; an answered option cannot be removed (its name and time can change); with
// 투표 받기 off there is no vote, no deadline, no 정원 or 식사, and no answer is taken.
test('vote options: names and times of its own, answered options kept, and an event without a vote', async t => {
  const {client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const profile = {name:'가상 선택지 회원', birthday:'19750505'};
  const {member} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:profile});
  const voter = client('203.0.113.71');
  await voter.login(profile.name, '750505');
  const {earlyTime, lateTime, ...base} = futureEvent();
  assert.ok(earlyTime && lateTime);
  const options = [{label:'오전', time:'09:00'}, {label:'시간 미정', time:''}, {label:'오후', time:'09:40'}];
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...base, deadline:base.date + 'T08:30', voteOptions:options}});
  assert.deepEqual(event.voteOptions, [{key:'o1', label:'오전', time:'09:00'}, {key:'o2', label:'시간 미정', time:''}, {key:'o3', label:'오후', time:'09:40'}]);
  assert.equal(event.voteEnabled, true);

  const vote = '/api/votes/' + event.id;
  const answered = await voter.request(vote, {method:'PUT', body:{slot:'o3', lunch:false}});
  assert.deepEqual([answered.counts.o1, answered.counts.o2, answered.counts.o3, answered.counts.o4, answered.counts.no], [0, 0, 1, 0, 0]);
  await voter.request(vote, {method:'PUT', body:{slot:'o4', lunch:false}, expect:400});
  const status = await voter.request('/api/public/vote/' + event.id + '/responses');
  assert.deepEqual(status.groups.map(group => [group.slot, group.count]), [['o1', 0], ['o2', 0], ['o3', 1], ['no', 0]]);

  // The answered 오후 renamed and moved keeps its answers; removing it is refused with its name; 시간 미정 goes.
  const edit = '/api/admin/events/' + event.id;
  const kept = [{key:'o1', label:'오전', time:'09:00'}, {key:'o3', label:'늦게', time:'09:50'}];
  const changed = await admin.request(edit, {method:'PATCH', body:{voteOptions:kept}});
  assert.deepEqual(changed.event.voteOptions, kept);
  assert.equal((await admin.request(edit)).roster.find(row => row.id === member.id).slot, 'o3');
  assert.match((await admin.request(edit, {method:'PATCH', expect:409, body:{voteOptions:[kept[0]]}})).error, /^"늦게"에 응답이 있어 지울 수 없어요/);
  // A new option takes the first free key; 불참 is never one.
  const grown = await admin.request(edit, {method:'PATCH', body:{voteOptions:[...kept, {label:'참관', time:''}]}});
  assert.deepEqual(grown.event.voteOptions.map(option => option.key), ['o1', 'o3', 'o2']);
  await admin.request(edit, {method:'PATCH', expect:400, body:{voteOptions:[...kept, {label:'불참', time:''}]}});
  await admin.request(edit, {method:'PATCH', expect:400, body:{voteOptions:[]}});

  // 투표 받기 off: no vote, deadline at the start, 정원·식사 off; answers stay in place but none is taken.
  const {event: plain} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:{
    ...base, voteEnabled:false, deadline:undefined, capacity:10, voteOptions:[{label:'참석', time:''}]
  }});
  assert.deepEqual([plain.voteEnabled, plain.open, plain.canVote, plain.capacity, plain.mealVote, plain.deadline],
    [false, false, false, undefined, false, `${base.date}T${base.time}`]);
  assert.match((await voter.request('/api/votes/' + plain.id, {method:'PUT', expect:409, body:{slot:'o1', lunch:false}})).error, /투표를 받지 않아요/);
  assert.equal((await voter.request('/api/public')).events.find(item => item.id === plain.id).voteEnabled, false);
});

// 투표 선택지의 안전장치 (적대적 검증 M1·M2·L3, 2026-12-09): a new option never takes the key of an answered one, so an
// answer to an option taken out meanwhile is refused as answered, not moved; a vote with 참석 answers cannot be turned
// off; and an answer is saved only to an option the event has at that moment.
test('vote options: an answered key is not reused, a vote with 참석 answers stays on, and answers follow the options of the moment', async t => {
  const {DB, client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const profile = {name:'가상 열쇠 회원', birthday:'19700707'};
  await admin.request('/api/admin/members', {method:'POST', expect:201, body:profile});
  const voter = client('203.0.113.72');
  await voter.login(profile.name, '700707');
  const {earlyTime, lateTime, ...base} = futureEvent();
  assert.ok(earlyTime && lateTime);
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...base, deadline:base.date + 'T08:30',
    voteOptions:[{label:'선발', time:'09:30'}, {label:'후발', time:'09:50'}]}});
  const edit = '/api/admin/events/' + event.id;
  // The organiser's window was opened while 후발 had no answers; a member answers 후발 before it is saved.
  await voter.request('/api/votes/' + event.id, {method:'PUT', body:{slot:'o2', lunch:false}});
  const swap = {voteOptions:[{key:'o1', label:'선발', time:'09:30'}, {label:'새 선택지', time:''}]};
  assert.match((await admin.request(edit, {method:'PATCH', expect:409, body:swap})).error, /^"후발"에 응답이 있어 지울 수 없어요/);
  assert.equal((await DB.prepare('SELECT slot FROM votes WHERE event_id = ?').bind(event.id).first()).slot, 'o2');
  // With the answer still there the new option is given o3, never o2.
  const grown = await admin.request(edit, {method:'PATCH', body:{voteOptions:[...swap.voteOptions.slice(0, 1), {key:'o2', label:'후발', time:'09:50'}, swap.voteOptions[1]]}});
  assert.deepEqual(grown.event.voteOptions.map(option => option.key), ['o1', 'o2', 'o3']);

  // 투표 끄기: refused while someone comes, the event as it was; 불참 alone does not hold it.
  assert.match((await admin.request(edit, {method:'PATCH', expect:409, body:{voteEnabled:false}})).error, /참석 응답이 있어 투표를 끌 수 없어요/);
  assert.equal((await admin.request(edit)).event.voteEnabled, true);
  await voter.request('/api/votes/' + event.id, {method:'PUT', body:{slot:'no', lunch:false}});
  assert.equal((await admin.request(edit, {method:'PATCH', body:{voteEnabled:false}})).event.voteEnabled, false);
  // No answer goes to an event without a vote, from the member or in their place.
  await voter.request('/api/votes/' + event.id, {method:'PUT', expect:409, body:{slot:'o1', lunch:false}});
  const memberId = (await admin.request(edit)).roster.find(row => row.name === profile.name).id;
  assert.match((await admin.request(`${edit}/votes/${memberId}`, {method:'PUT', expect:409, body:{slot:'o1', lunch:false}})).error, /투표를 받지 않아요/);
  assert.equal((await DB.prepare('SELECT slot FROM votes WHERE event_id = ?').bind(event.id).first()).slot, 'no');
});

// 불참 줄 (환씨 결정 2026-12-13, FLOW.md 17): a vote's list is its 참석 선택지 and a 불참 줄 that can be renamed or taken
// out. It is kept in vote_options without a migration: nothing for the plain 불참 (every event saved before), a
// {"key":"no"} element otherwise. Without it 불참 is no answer; with answers it cannot go.
test('the 불참 줄: renamed, taken out (no 불참 answer) and put back, kept while answered, stored without a migration', async t => {
  const {DB, client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const profile = {name:'가상 불참 회원', birthday:'19710808'};
  const {member} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:profile});
  const voter = client('203.0.113.73');
  await voter.login(profile.name, '710808');
  const {earlyTime, lateTime, ...base} = futureEvent();
  assert.ok(earlyTime && lateTime);
  const stored = async id => JSON.parse((await DB.prepare('SELECT vote_options FROM events WHERE id = ?').bind(id).first()).vote_options);

  // One 항목 is enough; a form from before (no voteNone) gets the plain 불참, stored as before.
  const {event} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...base, deadline:base.date + 'T08:30', voteOptions:[{label:'참석', time:''}]}});
  assert.equal(event.voteNone, '불참');
  assert.deepEqual(await stored(event.id), [{key:'o1', label:'참석', time:''}]);
  const edit = '/api/admin/events/' + event.id;
  const vote = '/api/votes/' + event.id;

  // Renamed: members see the new name, the answer is still 'no' (not 참석).
  const renamed = await admin.request(edit, {method:'PATCH', body:{voteNone:'못 가요'}});
  assert.equal(renamed.event.voteNone, '못 가요');
  assert.deepEqual(await stored(event.id), [{key:'o1', label:'참석', time:''}, {key:'no', label:'못 가요'}]);
  await admin.request(edit, {method:'PATCH', expect:400, body:{voteNone:'참석'}});
  await admin.request(edit, {method:'PATCH', expect:400, body:{voteNone:''}});
  const said = await voter.request(vote, {method:'PUT', body:{slot:'no', lunch:false}});
  assert.equal(said.counts.no, 1);
  const status = await voter.request('/api/public/vote/' + event.id + '/responses');
  assert.deepEqual(status.groups.map(group => [group.slot, group.label, group.count]), [['o1', '참석', 0], ['no', '못 가요', 1]]);

  // Answered, it cannot go; once the answer is gone it can.
  assert.match((await admin.request(edit, {method:'PATCH', expect:409, body:{voteNone:null}})).error, /^"못 가요"에 응답이 있어 지울 수 없어요\. 이름만 고칠 수 있어요\./);
  assert.equal((await admin.request(edit)).event.voteNone, '못 가요');
  await voter.request(vote, {method:'PUT', body:{slot:null, lunch:false}});
  const taken = await admin.request(edit, {method:'PATCH', body:{voteNone:null}});
  assert.equal(taken.event.voteNone, null);
  assert.deepEqual(await stored(event.id), [{key:'o1', label:'참석', time:''}, {key:'no', off:true}]);

  // Without it 불참 is no answer, from the member or in their place; 참석 still is, and the share line has no 불참.
  await voter.request(vote, {method:'PUT', expect:400, body:{slot:'no', lunch:false}});
  await admin.request(`${edit}/votes/${member.id}`, {method:'PUT', expect:400, body:{slot:'no', lunch:false}});
  await voter.request(vote, {method:'PUT', body:{slot:'o1', lunch:false}});
  const none = await voter.request('/api/public/vote/' + event.id + '/responses');
  assert.deepEqual(none.groups.map(group => group.slot), ['o1']);
  // A field the screens do not send keeps the 불참 줄 as it is (other edits leave it out).
  assert.equal((await admin.request(edit, {method:'PATCH', body:{title:'불참 없는 모임'}})).event.voteNone, null);

  // Put back: the plain 불참 again, stored as nothing.
  assert.equal((await admin.request(edit, {method:'PATCH', body:{voteNone:'불참'}})).event.voteNone, '불참');
  assert.deepEqual(await stored(event.id), [{key:'o1', label:'참석', time:''}]);
  // An event made without it from the start.
  const {event: bare} = await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...base, deadline:base.date + 'T08:30', voteOptions:[{label:'참석', time:''}, {label:'뒤풀이만', time:''}], voteNone:null}});
  assert.equal(bare.voteNone, null);
  await voter.request('/api/votes/' + bare.id, {method:'PUT', expect:400, body:{slot:'no', lunch:false}});
});

// 일정은 일정만, 참석 투표·출석 체크는 옵션 (환씨 결정 2026-12-11, FLOW.md 21): a published event with 참석 투표 opens its
// vote when saved (no 투표 대기); publishing later or turning the vote on opens it; 투표 마감 and 투표 다시 열기 stay the
// organisers'. 출석 체크 starts on; off, the event takes no check-in, and it cannot go off once someone is checked in.
test('a vote opens with publishing, and 출석 체크 is an option that guards its records', async t => {
  const {client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const {open: _ignored, ...base} = futureEvent();
  const created = (await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...base, voteEnabled:true}})).event;
  assert.equal(created.open, true);
  assert.equal(created.attendanceEnabled, true);
  // 비공개 makes it a closed vote; 공개 again opens it while the deadline is ahead.
  const path = '/api/admin/events/' + created.id;
  assert.equal((await admin.request(path, {method:'PATCH', body:{published:false}})).event.open, false);
  assert.equal((await admin.request(path, {method:'PATCH', body:{published:true}})).event.open, true);
  // 투표 마감 before the deadline, then 투표 다시 열기; an edit of something else keeps the vote as it is.
  assert.equal((await admin.request(path, {method:'PATCH', body:{open:false}})).event.open, false);
  assert.equal((await admin.request(path, {method:'PATCH', body:{notes:'가상 변경 안내'}})).event.open, false);
  assert.equal((await admin.request(path, {method:'PATCH', body:{open:true}})).event.open, true);
  // 참석 투표 off: no vote to open; on again, it opens.
  assert.equal((await admin.request(path, {method:'PATCH', body:{voteEnabled:false}})).event.open, false);
  assert.equal((await admin.request(path, {method:'PATCH', body:{voteEnabled:true, deadline:base.deadline}})).event.open, true);
  // A 비공개 new event keeps its vote closed until it is published.
  const draft = (await admin.request('/api/admin/events', {method:'POST', expect:201, body:{...base, published:false}})).event;
  assert.equal(draft.open, false);

  // 출석 체크 off: the event takes no check-in.
  const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const {member} = await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name:'가상 출석 옵션 회원', birthday:'19880306'}});
  const day = {...base, date:today, time:'00:05', endTime:'00:06', deadline:today + 'T00:00', open:false, earlyTime:'00:03', lateTime:'00:04'};
  const {event: off} = await pastEvent(admin, {...day, attendanceEnabled:false});
  assert.equal(off.attendanceEnabled, false);
  const offMark = '/api/admin/events/' + off.id + '/attendance/' + member.id;
  assert.match((await admin.request(offMark, {method:'PUT', expect:409, body:{present:true, recognition:null}})).error, /출석 체크를 하지 않아요/);
  // On, a check-in saves; then 출석 체크 cannot go off.
  const {event: on} = await pastEvent(admin, day);
  await admin.request('/api/admin/events/' + on.id + '/attendance/' + member.id, {method:'PUT', body:{present:true, recognition:null}});
  assert.match((await admin.request('/api/admin/events/' + on.id, {method:'PATCH', expect:409, body:{attendanceEnabled:false}})).error, /출석 기록이 있어 출석 체크를 끌 수 없어요/);
  assert.equal((await admin.request('/api/admin/events/' + on.id)).event.attendanceEnabled, true);
});

test('정산 개편: 줄서기·대타 with whom for, guest gender and cost, 이전·당일 잔여콕 carrying, earlier records as saved', async t => {
  const {client} = setup(t);
  const admin = client();
  await admin.adminLogin();
  const people = [];
  for (const [i, birthday] of ['19800611', '19810612', '19820613'].entries()) {
    people.push((await admin.request('/api/admin/members', {method:'POST', expect:201, body:{name:'가상 정산 회원 ' + i, birthday}})).member);
  }
  const [one, two, three] = people;
  const day = offset => new Date(Date.now() + (9 + offset * 24) * 60 * 60 * 1000).toISOString().slice(0, 10);
  const create = async date => (await pastEvent(admin, {...futureEvent(), date, deadline:date + 'T09:00', open:false})).event;
  const older = await create(day(-3));
  const before = await create(day(-2));
  const current = await create(day(-1));
  const path = event => '/api/admin/events/' + event.id;
  const mark = (member, body, expect = 200) => admin.request(path(current) + '/attendance/' + member.id, {method:'PUT', body, expect});
  const row = async member => (await admin.request(path(current))).roster.find(person => person.id === member.id);

  // 줄서기: 직접 줄서기 checks the member in; 대타 names whom for, and the roster says so.
  await mark(one, {present:true, recognition:'direct'});
  assert.deepEqual([(await row(one)).present, (await row(one)).recognition, (await row(one)).substituteFor], [true, 'direct', undefined]);
  await mark(two, {present:true, recognition:'substitute', substituteFor:three.id});
  assert.deepEqual((await row(two)).substituteFor, {id:three.id, name:three.name});
  // Whom for goes only with 대타, is never the member, and is a member of this club.
  await mark(two, {present:true, recognition:'direct', substituteFor:three.id}, 400);
  await mark(two, {present:true, recognition:'substitute', substituteFor:two.id}, 400);
  await mark(two, {present:true, recognition:'substitute', substituteFor:'00000000-0000-4000-8000-000000000000'}, 400);
  // A save without whom for (출석 상세, the row's 출석) keeps it; 직접 줄서기 or 줄서기 해제 drops it.
  await mark(two, {present:true, recognition:'substitute'});
  assert.equal((await row(two)).substituteFor?.id, three.id);
  await mark(two, {present:true, recognition:'direct'});
  assert.equal((await row(two)).substituteFor, undefined);
  await mark(two, {present:true, recognition:'substitute', substituteFor:one.id});
  await mark(two, {present:true, recognition:null});
  assert.deepEqual([(await row(two)).present, (await row(two)).recognition ?? null, (await row(two)).substituteFor], [true, null, undefined]);

  // 게스트 성별 (선택) and 게스트 비용: 미납, 계좌이체 (8,000원), 콕 3개, in the fields kept before.
  const guestPath = path(current) + '/guests';
  const transfer = (await admin.request(guestPath, {method:'POST', body:{name:'가상 이체 게스트', status:'arrived', gender:'female', paid:true, transferWon:8000, receivedShuttles:null}, expect:201})).guest;
  const shuttles = (await admin.request(guestPath, {method:'POST', body:{name:'가상 콕 게스트', status:'arrived', gender:'male', paid:true, transferWon:null, receivedShuttles:3}, expect:201})).guest;
  const unpaid = (await admin.request(guestPath, {method:'POST', body:{name:'가상 미납 게스트', status:'arrived', paid:false}, expect:201})).guest;
  assert.deepEqual([transfer.gender, transfer.paid, transfer.transferWon], ['female', true, 8000]);
  assert.deepEqual([shuttles.gender, shuttles.receivedShuttles], ['male', 3]);
  assert.deepEqual([unpaid.gender, unpaid.paid], ['', false]);
  await admin.request(guestPath, {method:'POST', body:{name:'가상 성별 게스트', gender:'other'}, expect:400});
  // An edit that does not send 성별 keeps it.
  assert.equal((await admin.request(guestPath, {method:'POST', body:{id:transfer.id, name:transfer.name, status:'arrived', paid:true}})).guest.gender, 'female');

  // 이전 잔여콕 + 당일 잔여콕 = 합계, which the next 정산 takes as its 이전 잔여콕. Earlier records read as they were saved.
  const save = (event, body, expect = 200) => admin.request(path(event) + '/settlement', {method:'PUT', body, expect});
  const legacy = {priorSingles:2, priorTubes:1, remainingSingles:3, courtDonation:0, confirmed:true};
  assert.deepEqual((await save(older, legacy)).settlement, legacy);
  const added = {openingShuttles:17, addedShuttles:2, usedShuttles:5, courtDonation:0, confirmed:true};
  assert.equal((await save(before, added)).settlement.closingShuttles, 14);
  assert.deepEqual((await admin.request(path(current))).carryStock, {shuttles:14, date:before.date, time:before.time});
  await save(current, {openingShuttles:14, dayShuttles:-1, courtDonation:0, confirmed:true}, 400);
  const fresh = (await save(current, {openingShuttles:14, dayShuttles:9, courtDonation:5000, confirmed:true})).settlement;
  assert.deepEqual([fresh.openingShuttles, fresh.dayShuttles, fresh.closingShuttles, fresh.addedShuttles, fresh.usedShuttles], [14, 9, 23, undefined, undefined]);
  const next = await create(day(0));
  assert.equal((await admin.request(path(next))).carryStock.shuttles, 23);
  assert.deepEqual((await admin.request(path(older))).settlement, legacy);
  const kept = (await admin.request(path(before))).settlement;
  assert.deepEqual([kept.openingShuttles, kept.addedShuttles, kept.usedShuttles, kept.closingShuttles, kept.dayShuttles], [17, 2, 5, 14, undefined]);
  // An earlier-form record not confirmed is saved again in the new form: its 낱개·타 give way to 이전·당일 잔여콕.
  const draft = await create(day(-4));
  await save(draft, {priorSingles:21, priorTubes:4, remainingSingles:6, courtDonation:0, confirmed:false});
  const redone = (await save(draft, {openingShuttles:69, dayShuttles:5, courtDonation:0, confirmed:false})).settlement;
  assert.deepEqual([redone.openingShuttles, redone.dayShuttles, redone.closingShuttles, redone.priorTubes], [69, 5, 74, 0]);
  assert.deepEqual((await admin.request(path(draft))).settlement.dayShuttles, 5);
});
