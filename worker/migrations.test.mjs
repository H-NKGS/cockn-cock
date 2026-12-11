import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const folder = new URL('./migrations/', import.meta.url);
const files = (await readdir(folder)).filter(file => file.endsWith('.sql')).sort();
const sources = Object.fromEntries(await Promise.all(files.map(async file => [file, await readFile(new URL(file, folder), 'utf8')])));
const tables = ['members', 'sessions', 'attempts', 'events', 'roster', 'votes', 'attendance', 'guests', 'settlements', 'notices', 'rewards'];

// Fictional rows in the pre-0003 shape, covering every table and every cascade a careless rebuild would trigger.
function seedSingleClub(db) {
  const member = (id, name, active = 1) => db.prepare(`
    INSERT INTO members (id, name, active, code_hash, credential_salt, credential_hash, credential_version, must_change)
    VALUES (?, ?, ?, ?, 'salt-' || ?, 'hash-' || ?, 'version-' || ?, 0)
  `).run(id, name, active, 'code-' + id, id, id, id);
  const event = (id, date) => db.prepare(`
    INSERT INTO events (id, title, date, time, end_time, place, deadline, deadline_at, early_time, late_time, notes, open, published)
    VALUES (?, '가상 회차', ?, '10:00', '13:00', '가상 체육관', ? || 'T09:00', 0, '09:30', '09:50', '', 1, 1)
  `).run(id, date, date);
  member('m1', '가상 회원 하나');
  member('m2', '가상 회원 둘');
  member('m3', '가상 쉬는 회원', 0);
  event('e1', '2026-11-01');
  event('e2', '2026-11-08');
  for (const [eventId, memberId] of [['e1', 'm1'], ['e1', 'm2'], ['e2', 'm1'], ['e2', 'm2']]) {
    db.prepare('INSERT INTO roster (event_id, member_id) VALUES (?, ?)').run(eventId, memberId);
  }
  db.prepare("INSERT INTO votes VALUES ('e1', 'm1', 'early', 1), ('e1', 'm2', 'late', 0), ('e2', 'm1', 'no', 0)").run();
  db.prepare("INSERT INTO attendance VALUES ('e1', 'm1', 1, 'direct'), ('e1', 'm2', 0, NULL)").run();
  db.prepare("INSERT INTO guests VALUES ('g2', 'e1', '가상 게스트 둘', '', '', 'confirmed', 1), ('g1', 'e1', '가상 게스트 하나', 'C', 'm1', 'pending', 0)").run();
  db.prepare("INSERT INTO settlements VALUES ('e1', 3, 1, 2, 10000, 1)").run();
  db.prepare("INSERT INTO notices VALUES ('n2', '가상 공지 둘', '본문', '2026-11-02', 1), ('n1', '가상 공지 하나', '본문', '2026-11-02', 0)").run();
  db.prepare('INSERT INTO rewards VALUES (2026, 2, ?)').run('m1');
  db.prepare("INSERT INTO sessions VALUES ('t-admin', 'admin', NULL, 'admin-version', 9999999999), ('t-member', 'member', 'm1', 'version-m1', 9999999999)").run();
  db.prepare("INSERT INTO attempts VALUES ('pin-member:m2', 2, 9999999999)").run();
}

function snapshot(db) {
  return Object.fromEntries(tables.map(table => [table, db.prepare(`SELECT rowid AS row_id, * FROM ${table} ORDER BY rowid`).all()
    .map(row => { const { club_id: _club, code_hash: _code, ...rest } = row; return rest; })]));
}

test('0003 moves every existing row into the one-database shape as 썬콕19 without losing a child row', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    const before = files.indexOf('0003_one_database.sql');
    assert(before > 0, 'the one-database migration exists');
    for (const file of files.slice(0, before)) db.exec(sources[file]);
    seedSingleClub(db);
    const old = snapshot(db);

    db.exec(sources['0003_one_database.sql']);

    assert.deepEqual(snapshot(db), old, 'every row and rowid of every table is unchanged');
    assert.deepEqual(db.prepare('SELECT id FROM clubs').all().map(row => row.id), ['suncok19']);
    for (const table of ['members', 'sessions', 'events', 'notices']) {
      assert.deepEqual(db.prepare(`SELECT DISTINCT club_id FROM ${table}`).all().map(row => row.club_id), ['suncok19'], table);
    }
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.deepEqual(db.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'copy_%'").all(), []);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM pragma_table_info('members') WHERE name = 'code_hash'").get().count, 0);

    // A forgotten club_id must fail loudly instead of landing in some default club.
    assert.throws(() => db.prepare("INSERT INTO notices (id, title, body, date) VALUES ('n3', '제목', '본문', '2026-11-03')").run(), /NOT NULL/);
    assert.throws(() => db.prepare("INSERT INTO notices (id, club_id, title, body, date) VALUES ('n3', 'nobody', '제목', '본문', '2026-11-03')").run(), /FOREIGN KEY/);
    assert.throws(() => db.prepare("INSERT INTO clubs (id) VALUES ('Bad Slug')").run(), /CHECK/);
  } finally {
    db.close();
  }
});

// ROLES.md 1단계: an organiser becomes a member with the 운영 권한, keeping their id and PIN; their old sessions go.
test('0010 moves each active organiser into members with the organiser permission and the same PIN', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    const before = files.indexOf('0010_member_organizers.sql');
    assert(before > 0, 'the member organisers migration exists');
    for (const file of files.slice(0, before)) db.exec(sources[file]);
    const organizer = (id, name, active, mustChange) => db.prepare(`
      INSERT INTO organizers (id, club_id, name, active, credential_salt, credential_hash, credential_version, must_change, created_at)
      VALUES (?, 'suncok19', ?, ?, 'salt-' || ?, 'hash-' || ?, 'version-' || ?, ?, 1)
    `).run(id, name, active, id, id, id, mustChange);
    organizer('o1', '가상 운영진', 1, 0);
    organizer('o2', '가상 해지 운영진', 0, 0);
    db.prepare(`INSERT INTO members (id, club_id, name, credential_salt, credential_hash, credential_version, must_change)
      VALUES ('m1', 'suncok19', '가상 운영진', 'salt-m1', 'hash-m1', 'version-m1', 1)`).run();
    const event = (id, deadlineAt) => db.prepare(`
      INSERT INTO events (id, club_id, title, date, time, end_time, place, deadline, deadline_at, early_time, late_time, open, published)
      VALUES (?, 'suncok19', '가상 회차', '2099-01-04', '10:00', '13:00', '가상 체육관', '2099-01-03T09:00', ?, '09:30', '09:50', 1, 1)
    `).run(id, deadlineAt);
    event('open', 4102444800);
    event('closed', 1);
    db.prepare(`INSERT INTO sessions (token_hash, club_id, role, member_id, organizer_id, credential_version, expires_at)
      VALUES ('t-admin', 'suncok19', 'admin', NULL, 'o1', 'version-o1', 9999999999),
             ('t-member', 'suncok19', 'member', 'm1', NULL, 'version-m1', 9999999999)`).run();

    db.exec(sources['0010_member_organizers.sql']);

    assert.deepEqual(
      db.prepare('SELECT id, name, active, credential_salt, credential_hash, credential_version, must_change, organizer FROM members ORDER BY id').all()
        .map(row => ({ ...row })),
      [
        { id: 'm1', name: '가상 운영진', active: 1, credential_salt: 'salt-m1', credential_hash: 'hash-m1', credential_version: 'version-m1', must_change: 1, organizer: 0 },
        { id: 'o1', name: '가상 운영진', active: 1, credential_salt: 'salt-o1', credential_hash: 'hash-o1', credential_version: 'version-o1', must_change: 0, organizer: 1 },
      ],
      'the active organiser is a new member row with its own id and PIN; a member of the same name is not merged into it'
    );
    assert.deepEqual(db.prepare('SELECT event_id, member_id FROM roster ORDER BY event_id').all().map(row => ({ ...row })),
      [{ event_id: 'open', member_id: 'o1' }], 'they join the roster of events still open, like a new member');
    assert.deepEqual(db.prepare('SELECT token_hash FROM sessions').all().map(row => row.token_hash), ['t-member'],
      'organiser sessions go (one more sign-in); member sessions stay');
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM organizers').get().count, 2, 'the organiser table stays as the way back');
    assert.throws(() => db.prepare("UPDATE members SET organizer = 2 WHERE id = 'm1'").run(), /CHECK/);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});

test('0011 adds nullable payment and stock fields without rewriting saved guest or settlement rows', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    db.exec(sources[files[0]]);
    db.exec(sources[files[1]]);
    seedSingleClub(db);
    const migration = '0011_guest_cost_and_shuttle_stock.sql';
    for (const file of files.slice(2, files.indexOf(migration))) db.exec(sources[file]);
    const saved = snapshot(db);
    db.exec(sources[migration]);
    const current = snapshot(db);
    assert.deepEqual(current.guests.map(({ transfer_won, received_shuttles, ...row }) => {
      assert.deepEqual([transfer_won, received_shuttles], [null, null]);
      return row;
    }), saved.guests);
    assert.deepEqual(current.settlements.map(({ opening_shuttles, added_shuttles, used_shuttles, ...row }) => {
      assert.deepEqual([opening_shuttles, added_shuttles, used_shuttles], [null, null, null]);
      return row;
    }), saved.settlements);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});

test('0013 gives existing members empty profile fields and preserves their links and credentials', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    db.exec(sources[files[0]]);
    db.exec(sources[files[1]]);
    seedSingleClub(db);
    const migration = '0013_member_profile.sql';
    for (const file of files.slice(2, files.indexOf(migration))) db.exec(sources[file]);
    const previous = snapshot(db);
    db.exec(sources[migration]);
    const current = snapshot(db);
    current.members = current.members.map(({ gender, memo, ...row }) => {
      assert.deepEqual([gender, memo], ['', '']);
      return row;
    });
    assert.deepEqual(current, previous);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});

test('0012 leaves existing schedules unlimited and preserves their responses and insertion order', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    db.exec(sources[files[0]]);
    db.exec(sources[files[1]]);
    seedSingleClub(db);
    const migration = '0012_event_capacity.sql';
    for (const file of files.slice(2, files.indexOf(migration))) db.exec(sources[file]);
    const saved = snapshot(db);
    assert.ok(saved.events.length && saved.votes.length);
    db.exec(sources[migration]);
    const current = snapshot(db);
    assert.deepEqual(current.events.map(({ capacity, ...row }) => {
      assert.equal(capacity, null);
      return row;
    }), saved.events);
    assert.deepEqual(current.votes.map(({ signup_order, ...row }) => {
      assert.equal(signup_order, null);
      return row;
    }), saved.votes);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});

test('0020 adds the guest inviter and the club guest fee without rewriting saved guests or clubs', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    db.exec(sources[files[0]]);
    db.exec(sources[files[1]]);
    seedSingleClub(db);
    const migration = '0020_guest_invites.sql';
    for (const file of files.slice(2, files.indexOf(migration))) db.exec(sources[file]);
    const saved = snapshot(db);
    const clubs = db.prepare('SELECT * FROM clubs ORDER BY id').all().map(row => ({ ...row }));
    assert.ok(saved.guests.length >= 2, 'guests are seeded');
    db.exec(sources[migration]);
    const current = snapshot(db);
    assert.deepEqual(current.guests.map(({ invited_member_id, ...row }) => {
      assert.equal(invited_member_id, null);
      return row;
    }), saved.guests, 'saved guests keep every field, the free-text invited_by included');
    assert.deepEqual(db.prepare('SELECT * FROM clubs ORDER BY id').all().map(({ guest_fee_won, guest_fee_how, ...row }) => {
      assert.deepEqual([guest_fee_won, guest_fee_how], [null, '']);
      return row;
    }), clubs, 'clubs keep their rows and show no guest fee until organisers set one');
    for (const table of tables.filter(table => table !== 'guests')) assert.deepEqual(current[table], saved[table], table);

    // A member-added guest points at the member; deleting the member leaves the guest without an inviter.
    db.prepare("UPDATE guests SET invited_member_id = 'm2' WHERE id = 'g1'").run();
    assert.throws(() => db.prepare("UPDATE guests SET invited_member_id = 'nobody' WHERE id = 'g2'").run(), /FOREIGN KEY/);
    for (const table of ['votes', 'attendance', 'roster', 'sessions']) db.prepare(`DELETE FROM ${table} WHERE member_id = 'm2'`).run();
    db.prepare("DELETE FROM attempts").run();
    db.prepare("DELETE FROM members WHERE id = 'm2'").run();
    assert.equal(db.prepare("SELECT invited_member_id FROM guests WHERE id = 'g1'").get().invited_member_id, null);
    assert.throws(() => db.prepare("UPDATE clubs SET guest_fee_won = -1").run(), /CHECK/);
    assert.throws(() => db.prepare("UPDATE clubs SET guest_fee_how = ?").run('가'.repeat(41)), /CHECK/);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});

test('0021 adds 식사 여부 묻기 as on for every saved event without rewriting a saved row or answer', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    db.exec(sources[files[0]]);
    db.exec(sources[files[1]]);
    seedSingleClub(db);
    const migration = '0021_meal_vote.sql';
    for (const file of files.slice(2, files.indexOf(migration))) db.exec(sources[file]);
    db.prepare('UPDATE votes SET lunch = 1 WHERE rowid IN (SELECT rowid FROM votes LIMIT 1)').run();
    const saved = snapshot(db);
    assert.ok(saved.events.length >= 1 && saved.votes.some(vote => vote.lunch === 1), 'events and a 점심 answer are seeded');
    db.exec(sources[migration]);
    const current = snapshot(db);
    assert.deepEqual(current.events.map(({ meal_vote, ...row }) => {
      assert.equal(meal_vote, 1, 'a saved event still asks, so its answers show as before');
      return row;
    }), saved.events);
    for (const table of tables.filter(table => table !== 'events')) assert.deepEqual(current[table], saved[table], table);
    assert.throws(() => db.prepare('UPDATE events SET meal_vote = 2').run(), /CHECK/);
    assert.throws(() => db.prepare('UPDATE events SET meal_vote = NULL').run(), /NOT NULL/);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});

// 투표 선택지 (환씨 결정 2026-12-09, FLOW.md 17): 선발·후발 become the event's first two 참석 선택지, and every answer
// moves with them (early → o1, late → o2, no stays), keeping its rowid and 정원 order, and the 0012 triggers still work.
test('0022 moves 선발·후발 into vote options and each answer onto its option without losing order', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    db.exec(sources[files[0]]);
    db.exec(sources[files[1]]);
    seedSingleClub(db);
    const migration = '0022_vote_options.sql';
    for (const file of files.slice(2, files.indexOf(migration))) db.exec(sources[file]);
    db.prepare("UPDATE votes SET signup_order = 7 WHERE event_id = 'e1' AND member_id = 'm2'").run();
    const saved = snapshot(db);
    db.exec(sources[migration]);
    const current = snapshot(db);
    const moved = { early: 'o1', late: 'o2', no: 'no' };
    assert.deepEqual(current.votes, saved.votes.map(vote => ({ ...vote, slot: moved[vote.slot] })), 'same rows, rowids and order');
    assert.deepEqual(current.events.map(({ vote_enabled, vote_options, ...row }) => {
      assert.equal(vote_enabled, 1);
      assert.deepEqual(JSON.parse(vote_options), [{ key: 'o1', label: '선발', time: row.early_time }, { key: 'o2', label: '후발', time: row.late_time }]);
      return row;
    }), saved.events, 'the rest of each event, early_time and late_time included, stays');
    for (const table of tables.filter(table => !['events', 'votes'].includes(table))) assert.deepEqual(current[table], saved[table], table);
    assert.throws(() => db.prepare("UPDATE votes SET slot = 'early'").run(), /CHECK/);
    assert.throws(() => db.prepare("UPDATE events SET vote_options = 'not json'").run(), /CHECK/);
    // 0012 still numbers a new 참석 answer after the others and drops an inactive one when a 정원 is set.
    db.prepare("INSERT INTO roster VALUES ('e2', 'm3')").run();
    db.prepare("INSERT INTO votes (event_id, member_id, slot, lunch) VALUES ('e2', 'm2', 'o3', 0)").run();
    assert.ok(db.prepare("SELECT signup_order FROM votes WHERE event_id = 'e2' AND member_id = 'm2'").get().signup_order > 0, 'numbered by the trigger');
    db.prepare("INSERT INTO votes (event_id, member_id, slot, lunch) VALUES ('e2', 'm3', 'o1', 0)").run();
    db.prepare("UPDATE events SET date = '2999-01-01', capacity = 5 WHERE id = 'e2'").run();
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM votes WHERE event_id = 'e2' AND member_id = 'm3'").get().n, 0, 'inactive signup removed');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  } finally {
    db.close();
  }
});

// 기본 신청 정원 (환씨 결정 2026-12-10, FLOW.md 19): one column on clubs, 20 for every club already there, NULL for 정원 없이
// 받기, and the same 1 to 10000 as an event's 정원. No other row changes.
test('0023 gives every club a 기본 신청 정원 of 20 and changes nothing else', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    db.exec(sources[files[0]]);
    db.exec(sources[files[1]]);
    seedSingleClub(db);
    const migration = '0023_default_capacity.sql';
    for (const file of files.slice(2, files.indexOf(migration))) db.exec(sources[file]);
    const saved = snapshot(db);
    const clubs = db.prepare('SELECT * FROM clubs ORDER BY id').all().map(row => ({ ...row }));
    assert.ok(clubs.length >= 1, 'a club is there');
    db.exec(sources[migration]);
    assert.deepEqual(snapshot(db), saved, 'every table keeps its rows');
    assert.deepEqual(db.prepare('SELECT * FROM clubs ORDER BY id').all().map(({ default_capacity, ...row }) => {
      assert.equal(default_capacity, 20);
      return row;
    }), clubs, 'clubs keep every other field');
    db.prepare('UPDATE clubs SET default_capacity = NULL').run();
    db.prepare('UPDATE clubs SET default_capacity = 10000').run();
    assert.throws(() => db.prepare('UPDATE clubs SET default_capacity = 0').run(), /CHECK/);
    assert.throws(() => db.prepare('UPDATE clubs SET default_capacity = 10001').run(), /CHECK/);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});

// 출석 체크 옵션 (환씨 결정 2026-12-11, FLOW.md 21): one column on events, on (1) for every event already there; 0 or 1 only.
// No other row changes.
test('0024 keeps 출석 체크 on for every event and changes nothing else', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  try {
    db.exec(sources[files[0]]);
    db.exec(sources[files[1]]);
    seedSingleClub(db);
    const migration = '0024_attendance_option.sql';
    for (const file of files.slice(2, files.indexOf(migration))) db.exec(sources[file]);
    const saved = snapshot(db);
    const events = db.prepare('SELECT * FROM events ORDER BY id').all().map(row => ({ ...row }));
    assert.ok(events.length >= 1, 'an event is there');
    db.exec(sources[migration]);
    const after = snapshot(db);
    after.events = after.events.map(({ attendance_enabled: _on, ...row }) => row);
    assert.deepEqual(after, saved, 'every table keeps its rows');
    assert.deepEqual(db.prepare('SELECT * FROM events ORDER BY id').all().map(({ attendance_enabled, ...row }) => {
      assert.equal(attendance_enabled, 1);
      return row;
    }), events, 'events keep every other field');
    db.prepare('UPDATE events SET attendance_enabled = 0').run();
    assert.throws(() => db.prepare('UPDATE events SET attendance_enabled = 2').run(), /CHECK/);
    assert.throws(() => db.prepare('UPDATE events SET attendance_enabled = NULL').run(), /NOT NULL/);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});
