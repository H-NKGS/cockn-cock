(function () {
  'use strict';

  const today = '2026-11-24';
  const demoNow = `${today}T12:00`;
  const storageKey = 'badminton-club-design-v1';
  const flowExamples = ['e-nov26-flash', 'e-dec20-social'];
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

  function addDays(date, days) {
    const day = new Date(`${date}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + days);
    return day.toISOString().slice(0, 10);
  }

  function dateLabel(date) {
    const day = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(day.getTime())) return '';
    return `${day.getUTCMonth() + 1}월 ${day.getUTCDate()}일 (${weekdays[day.getUTCDay()]})`;
  }

  // Made-up people for the 가상 체험 (사용자 결정 2026-12-09): the demo club shares 썬콕19's name, so these are uncommon
  // pairings, no famous names, matched to demoGenders, every surname once, one two-syllable name (변솔) and one
  // four-syllable 복성 name (제갈윤슬) to check the screens with. Like a real club nearly everyone is 남성 or 여성: one 기타
  // (변솔) and two 미기재 (여한결, 계누리), the neutral names; the two 운영진 and 표은솔 (나) are female, male, female.
  const demoNames = ['진나경', '엄태건', '변솔', '여한결', '표은솔', '길도형', '도하늘', '마지원', '석다솜', '반재욱', '구새봄', '천승호', '육채윤', '소민혁', '국지혁', '맹이안', '제갈윤슬', '금유찬', '염다온', '용시우', '봉예린', '하경모', '피건우', '계누리', '탁보미'];
  const demoGenders = ['female', 'male', 'other', '', 'female', 'male', 'female', 'female', 'female', 'male', 'female', 'male', 'female',
    'male', 'male', 'male', 'female', 'male', 'female', 'male', 'female', 'male', 'male', '', 'female'];
  const demoGuests = ['나도겸', '오세린'];
  // 게스트 신청 (FLOW.md 14): 표은솔 (나, m5) brings one guest to the open 일요 정기 운동, waiting for the organisers (신청).
  const invitedGuest = {id: 'g-invite', name: '편수아', level: 'B', invitedMember: 'm5', status: 'pending', arrived: false, paid: false};
  // 게스트 비용 안내 (모임 규칙 in the live club): made-up, as a club would set it.
  const guestFee = {won: 8000, how: '당일 현장에서 운영진에게'};

  function seed() {
    // Fictional people and events for the design preview.
    const members = Array.from({length: 25}, (_, index) => ({
      id: `m${index + 1}`,
      name: demoNames[index],
      role: index < 2 ? '운영진' : '회원',
      status: index === 24 ? 'inactive' : 'active',
      joined: index === 23 ? '2026-11-22' : addDays('2026-02-07', index * 9),
      gender: demoGenders[index],
      // 급수와 출생연도 (사용자 결정 2026-11-29): made-up values; every seventh member has neither, as an unfilled record.
      grade: index % 7 === 6 ? '' : ['A', 'B', 'C', 'D', 'B', 'C'][index % 6],
      birthYear: index % 7 === 6 ? null : 1958 + (index * 7) % 30,
      // 소속 (0018): made-up clubs, empty on the same unfilled records.
      affiliation: index % 7 === 6 ? '' : ['예시 클럽 가', '예시 클럽 나', '예시 클럽 다'][index % 3],
      notes: ''
    }));
    const roster = members.filter(member => member.status === 'active').map(member => member.id);
    const pastRoster = members.filter(member => member.joined <= '2026-10-31').map(member => member.id);
    const repeat = {
      enabled: true,
      weekday: 0,
      time: '10:00',
      endTime: '13:00',
      earlyTime: '09:30',
      lateTime: '09:50',
      place: '예시 체육관',
      title: '일요 정기 운동',
      deadlineDays: 1,
      deadlineTime: '15:30'
    };

    function regularEvent(id, date, memberIds) {
      return {
        id,
        title: repeat.title,
        date,
        time: repeat.time,
        endTime: repeat.endTime,
        // 투표 선택지 (환씨 결정 2026-12-09, FLOW.md 17): 정기 is 선발·후발 at the 반복 설정's times; 불참 comes by itself.
        voteEnabled: true,
        voteOptions: [{key: 'o1', label: '선발', time: repeat.earlyTime}, {key: 'o2', label: '후발', time: repeat.lateTime}],
        place: repeat.place,
        deadline: addDays(date, -repeat.deadlineDays),
        deadlineTime: repeat.deadlineTime,
        notes: '실내 운동화와 라켓을 챙겨 주세요.',
        pollOpen: false,
        finalized: false,
        // 식사 옵션 (FLOW.md 16): 일요 정기 운동 asks 식사 함께해요; 번개·연습·송년 below do not.
        mealVote: true,
        // 일정 흐름 (FLOW.md): 일정 종류, 상단 고정 시각, 취소 여부.
        kind: 'regular',
        pinnedAt: null,
        cancelled: false,
        roster: [...memberIds],
        votes: {},
        lunch: {},
        attendance: {},
        recognized: {},
        shuttles: {},
        guests: [],
        settlement: {}
      };
    }

    const featured = regularEvent('e-nov28', '2026-11-29', roster);
    featured.pollOpen = true;
    featured.votes = Object.fromEntries(
      roster.slice(0, 20).map((id, index) => [id, index < 10 ? 'o1' : index < 16 ? 'o2' : 'no'])
    );
    featured.lunch = Object.fromEntries(roster.slice(3, 8).map(id => [id, true]));
    featured.guests = [{...invitedGuest}];

    const pastMeetings = [
      ['e-nov21', '2026-11-22', 17, 7],
      ['e-nov14', '2026-11-15', 20, 17],
      ['e-nov07', '2026-11-08', 16, 3],
      ['e-oct31', '2026-11-01', 18, 12],
      ['e-sep27', '2026-09-27', 18, 12],
      ['e-sep13', '2026-09-13', 14, 7],
      ['e-aug30', '2026-08-30', 20, 17]
    ];
    const pastEvents = pastMeetings.map(([id, date, present, startAt]) => {
      const event = regularEvent(id, date, pastRoster);
      const attendance = pastRoster.map((memberId, index) => {
        const slot = (index + startAt) % pastRoster.length;
        return [memberId, slot < present ? 'present' : 'absent'];
      });
      event.finalized = true;
      event.attendance = Object.fromEntries(attendance);
      event.votes = Object.fromEntries(
        pastRoster.slice(0, -1).map((memberId, index) => {
          const slot = (index + startAt + 2) % pastRoster.length;
          return [memberId, slot < present ? (slot % 3 === 0 ? 'o2' : 'o1') : 'no'];
        })
      );
      event.recognized = Object.fromEntries(
        attendance.filter(([id, status]) => status === 'present' && event.votes[id] === 'o1')
          .map(([id]) => [id, 'direct'])
      );
      return event;
    });
    const practice = regularEvent('e-nov23', '2026-11-23', roster);
    practice.title = '연습 모임 · 마무리 예시';
    practice.mealVote = false;
    // Those checked in had said they come (선발 10, 후발 8), so 출석 체크's "출석 n / m명" reads as a real day (2026-12-09).
    practice.votes = Object.fromEntries(roster.slice(0, -2).map((id, index) => [id, index < 10 ? 'o1' : 'o2']));
    practice.attendance = Object.fromEntries(
      roster.slice(0, -2).map((id, index) => [id, index < 16 ? 'present' : 'absent'])
    );
    practice.guests = [
      {id: 'g1', name: demoGuests[0], arrived: true, paid: true},
      {id: 'g2', name: demoGuests[1], arrived: false, paid: false}
    ];
    practice.settlement = {priorSingles: 21, priorTubes: 4, remainingSingles: 6, courtDonation: 3000};

    // 여러 일정이 한 주에 겹치는 흐름 (FLOW.md 7): 마감이 하루 안에 다가오는 평일 번개와, 참석 투표 없이 안내만 하는 송년 모임
    // (환씨 결정 2026-12-11, FLOW.md 21: 일정은 일정만, 투표는 옵션).
    const flash = regularEvent('e-nov26-flash', '2026-11-26', roster);
    // 번개 and 모임 ask 참석 or 불참 (FLOW.md 17: the kind's own method); the 대회 example takes no vote at all.
    Object.assign(flash, {title: '목요 번개', kind: 'flash', time: '19:00', endTime: '21:00', voteOptions: [{key: 'o1', label: '참석', time: ''}],
      deadline: '2026-11-25', deadlineTime: '10:00', notes: '평일 저녁 번개예요. 오실 수 있는 분만 응답해 주세요.', pollOpen: true, mealVote: false});
    flash.votes = Object.fromEntries(roster.slice(0, 6).map((id, index) => [id, index < 4 ? 'o1' : 'no']));
    const yearEnd = regularEvent('e-dec20-social', '2026-12-20', roster);
    Object.assign(yearEnd, {title: '송년 모임', kind: 'social', time: '18:00', endTime: '21:00', voteOptions: [{key: 'o1', label: '참석', time: ''}],
      place: '예시 식당', deadline: '2026-12-20', deadlineTime: '18:00', notes: '운동 없이 저녁만 함께해요.', mealVote: false,
      voteEnabled: false, pollOpen: false});

    return {
      members,
      events: [featured, flash, yearEnd, practice, ...pastEvents],
      flowDemo: true,
      guestDemo: true,
      guestFee: {...guestFee},
      defaultCapacity: 20,
      notices: [
        {
          id: 'n-schedule',
          title: '일요모임 이용 안내',
          body: '일요 정기 운동과 참석 투표를 체험해 보세요. 참석 선택지(선발·후발 등)를 고르고 식사 여부를 따로 알려 주세요.',
          date: '2026-11-20',
          pinnedAt: 1
        },
        {
          id: 'n-shuttle',
          title: '줄서기 인정 안내 · 예시',
          body: '당일 출석과 줄서기 인정은 별도로 기록합니다. 직접 참여, 대타, 별도 인정 여부는 운영진이 확인합니다.',
          date: '2026-11-18',
          pinnedAt: null
        },
        {
          id: 'n-entry',
          title: '게임판 운영 안내 · 예시',
          body: '진행자는 참석 인원, 게임 횟수, 대기 시간, 실력 등을 고려해 편성합니다. 순서나 편성에 의견이 있으면 진행자에게 말씀해 주세요.',
          date: '2026-11-15',
          pinnedAt: null
        }
      ],
      repeat
    };
  }

  function updateSaved(saved) {
    const template = seed();
    const seededEvents = new Map(template.events.map(event => [event.id, event]));
    const pastFixtures = new Set(['e-nov21', 'e-nov14', 'e-nov07', 'e-oct31']);
    if (saved.repeat.weekday === 6 && saved.repeat.title === '토요 정기 운동' &&
        saved.repeat.place === '한빛체육관 2코트' && saved.repeat.time === '19:00' &&
        saved.repeat.endTime === '21:00' && saved.repeat.deadlineDays === 1) {
      const {enabled} = saved.repeat;
      saved.repeat = {...template.repeat, enabled};
    }
    for (const event of saved.events) {
      const sample = seededEvents.get(event.id);
      const oldDate = sample && addDays(sample.date, -1);
      if ((event.id === 'e-nov28' || pastFixtures.has(event.id)) && event.date === oldDate &&
          event.title === '토요 정기 운동' && event.place === '한빛체육관 2코트' &&
          event.time === '19:00' && event.endTime === '21:00' &&
          event.deadline === addDays(oldDate, -1)) {
        Object.assign(event, {title: sample.title, date: sample.date, place: sample.place,
          time: sample.time, endTime: sample.endTime, deadline: sample.deadline});
      }
    }
    const notice = saved.notices.find(item => item.id === 'n-schedule');
    const previousBody = '11월 정기 운동은 매주 토요일 오후 7시부터 9시까지 한빛체육관 2코트에서 진행합니다. 각 일정에서 참석 여부를 알려 주세요.';
    if (notice?.title === '11월 정기 운동 안내' && notice.body === previousBody) {
      const {title, body} = template.notices[0];
      Object.assign(notice, {title, body});
    }
    return saved;
  }

  // 투표 선택지 (FLOW.md 17), as the live 0022 moves a saved club: an event saved before keeps its 선발·후발 as the first and
  // second options, and each answer moves with it (early → o1, late → o2; the old 참석 · 시간 미정 joins o1).
  const legacySlots = {early: 'o1', late: 'o2', yes: 'o1'};
  function voteDefaults(event) {
    const {earlyTime = '09:30', lateTime = '09:50', ...rest} = event;
    const options = Array.isArray(rest.voteOptions) && rest.voteOptions.length ? rest.voteOptions
      : [{key: 'o1', label: '선발', time: earlyTime}, {key: 'o2', label: '후발', time: lateTime}];
    const votes = Object.fromEntries(Object.entries(rest.votes ?? {}).map(([id, slot]) => [id, legacySlots[slot] ?? slot]));
    return {...rest, voteEnabled: rest.voteEnabled ?? true, voteOptions: options, votes};
  }

  function addDefaults(state) {
    const slots = {earlyTime:'09:30', lateTime:'09:50', deadlineTime:'15:30'};
    state.repeat = {...slots, ...state.repeat};
    state.events = state.events.map(event => voteDefaults({
      deadlineTime:'15:30', lunch:{}, recognized:{}, shuttles:{}, guests:[], settlement:{}, kind:'regular', pinnedAt:null, cancelled:false, ...event
    }));
    // 식사 옵션 (FLOW.md 16): a saved demo from before it asks 식사 where the seed does (일요 정기 운동), as saved events
    // keep their 점심 answers in the live 0021; the seeded 번개·연습·송년 and the visitor's own events do not.
    const noMeal = new Set(['e-nov26-flash', 'e-nov23', 'e-dec20-social']);
    for (const event of state.events) if (event.mealVote === undefined) event.mealVote = !noMeal.has(event.id) && event.title === state.repeat.title;
    // 송년 모임 (FLOW.md 21): a saved demo's 송년, its vote never opened and unanswered, becomes an event without a vote.
    for (const event of state.events) {
      if (event.id === 'e-dec20-social' && event.voteEnabled !== false && !event.pollOpen && !Object.values(event.votes ?? {}).some(Boolean)) {
        Object.assign(event, {voteEnabled: false, deadline: event.date, deadlineTime: event.time, capacity: null});
      }
    }
    // The weekday 번개 is on Thursday 11월 26일: a saved demo still named 수요 번개 takes the day's name (2026-12-08).
    for (const event of state.events) {
      if (event.id === 'e-nov26-flash' && event.date === '2026-11-26' && event.title === '수요 번개') event.title = '목요 번개';
    }
    // A saved demo still showing 예시 회원 NN · 예시 게스트 NN, or the first made-up names with 기타·미기재 every four
    // (2026-12-09), takes today's names and genders; a name or gender the visitor changed stays.
    const earlier = {m11: '천은재', m15: '국가온', m23: '피라온'};
    for (const member of state.members) {
      const index = Number(/^m(\d+)$/.exec(member.id)?.[1]) - 1;
      if (!demoNames[index]) continue;
      const seeded = member.name === `예시 회원 ${String(index + 1).padStart(2, '0')}` || member.name === (earlier[member.id] ?? demoNames[index]);
      if (!seeded) continue;
      member.name = demoNames[index];
      if (member.gender === ['female', 'male', 'other', ''][index % 4]) member.gender = demoGenders[index];
    }
    for (const event of state.events) {
      for (const guest of event.guests ?? []) {
        const number = /^예시 게스트 (\d\d)$/.exec(guest.name)?.[1];
        if (number && demoGuests[number - 1]) guest.name = demoGuests[number - 1];
      }
    }
    // 게스트 신청 (FLOW.md 14): a saved demo gets the 게스트 비용 and 표은솔's guest once; what the visitor changed stays.
    state.guestFee ??= {...guestFee};
    // 기본 신청 정원 (FLOW.md 19): a demo saved before it starts at 20, as the live migrations/0023.
    if (!('defaultCapacity' in state)) state.defaultCapacity = 20;
    if (!state.guestDemo) {
      const open = state.events.find(event => event.id === 'e-nov28');
      if (open && !open.guests.some(guest => guest.id === invitedGuest.id)) open.guests.push({...invitedGuest});
      state.guestDemo = true;
    }
    // 상단 고정 by time (FLOW.md): a notice pinned with the old check box keeps its place.
    state.notices = state.notices.map(({pinned, ...notice}) => ({pinnedAt: pinned ? 1 : null, ...notice}));
    // The 일정 흐름 examples join a browser's saved demo once; whatever the visitor changed stays.
    if (!state.flowDemo) {
      const ids = new Set(state.events.map(event => event.id));
      state.events.push(...seed().events.filter(event => flowExamples.includes(event.id) && !ids.has(event.id)));
      state.flowDemo = true;
    }
    return state;
  }

  function load() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey));
      if (saved && Array.isArray(saved.events) && Array.isArray(saved.members) && Array.isArray(saved.notices) && saved.repeat) {
        return addDefaults(saved.version === 2 ? saved : updateSaved(saved));
      }
    } catch {
      // The preview is still usable in memory when browser storage is unavailable.
    }
    return seed();
  }

  function save(state) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({...state, version: 2}));
      return true;
    } catch {
      return false;
    }
  }

  function summarize(roster, records, positive, negative) {
    const summary = { [positive]: 0, [negative]: 0, pending: 0, total: roster.length };
    for (const id of roster) {
      const status = records[id];
      if (status === positive || status === negative) {
        summary[status]++;
      } else {
        summary.pending++;
      }
    }
    return summary;
  }

  // 참석 is any 참석 선택지 (o1~o4), 불참 'no' (FLOW.md 17).
  const optionKeys = ['o1', 'o2', 'o3', 'o4'];
  const participates = slot => Boolean(slot) && slot !== 'no';
  const signupOrder = event => event.signupOrder ?? Object.keys(event.votes).filter(id => participates(event.votes[id]));
  function waitingPosition(event, id) {
    return event.capacity ? Math.max(0, signupOrder(event).indexOf(id) + 1 - event.capacity) : 0;
  }
  function saveResponse(event, id, slot) {
    const order = signupOrder(event);
    if (participates(slot) && !participates(event.votes[id])) order.push(id);
    event.signupOrder = participates(slot) ? order : order.filter(member => member !== id);
    if (slot) event.votes[id] = slot;
    else delete event.votes[id];
  }

  function counts(event) {
    // o1~o4 per option, yes everyone coming, no, pending, lunch and waiting (the live readCounts).
    const report = {o1: 0, o2: 0, o3: 0, o4: 0, yes: 0, no: 0, pending: 0, total: event.roster.length, lunch: 0, waiting: 0};
    for (const id of event.roster) {
      const response = event.votes[id];
      if (waitingPosition(event, id)) { report.waiting++; continue; }
      if (optionKeys.includes(response)) report[response]++;
      if (participates(response)) report.yes++;
      else if (response === 'no') report.no++;
      else report.pending++;
      if (event.mealVote && event.lunch?.[id]) report.lunch++;
    }
    return report;
  }

  function attendanceCounts(event) {
    return summarize(event.roster, event.attendance, 'present', 'absent');
  }

  function deadlinePassed(event) {
    return Boolean(event.deadline && `${event.deadline}T${event.deadlineTime || '23:59'}` <= demoNow);
  }

  function settlement(event) {
    const {priorSingles = 0, priorTubes = 0, remainingSingles = 0, openingShuttles, addedShuttles = 0, usedShuttles = 0, courtDonation = 0} = event.settlement || {};
    const legacy = openingShuttles == null;
    const recorded = (legacy ? ['priorSingles', 'priorTubes', 'remainingSingles', 'courtDonation']
      : ['openingShuttles', 'addedShuttles', 'usedShuttles', 'courtDonation'])
      .every(key => Number.isSafeInteger(event.settlement?.[key]));
    const guests = event.guests || [];
    const paid = guests.filter(guest => guest.paid);
    // 출석 체크 off (the live actualMembers, FLOW.md 21): the 참석 answers (대기 aside) when there is a vote, else no number.
    const members = event.attendanceEnabled !== false ? attendanceCounts(event).present
      : event.voteEnabled === false ? null : counts(event).yes;
    const arrivals = guests.filter(guest => guest.arrived).length;
    return {members, arrivals, total: (members ?? 0) + arrivals, recorded, guestPaid: paid.length,
      transferWon: paid.reduce((sum, guest) => sum + (guest.transferWon ?? 0), 0),
      receivedShuttles: paid.reduce((sum, guest) => sum + (guest.receivedShuttles ?? 0), 0),
      legacy, priorSingles, priorTubes, remainingSingles, courtDonation,
      openingShuttles, addedShuttles, usedShuttles,
      closingShuttles: legacy ? priorSingles + priorTubes * 12 + remainingSingles : openingShuttles + addedShuttles - usedShuttles};
  }

  function qualification(state, day = today) {
    const year = Number(day.slice(0, 4));
    const laterHalf = Number(day.slice(5, 7)) > 6;
    const boundaries = laterHalf
      ? [`${year}-07-01`, `${year}-10-01`, `${year + 1}-01-01`]
      : [`${year}-01-01`, `${year}-04-01`, `${year}-07-01`];
    // 출석 체크를 끈 일정은 반기 집계에 들어가지 않는다 (FLOW.md 21).
    const events = state.events.filter(event => event.finalized && event.attendanceEnabled !== false && event.date >= boundaries[0] && event.date < boundaries[2]);
    const byMember = state.members.filter(member => member.status === 'active').map(member => {
      const halves = [0, 0];
      for (const event of events) {
        if (event.recognized?.[member.id]) halves[event.date >= boundaries[1] ? 1 : 0]++;
      }
      return {member, first:halves[0], second:halves[1], met:halves[0] >= 3 && halves[1] >= 3};
    });
    return {period: `${year}년 ${laterHalf ? '하반기' : '상반기'}`, ranges: laterHalf ? ['7~9월','10~12월'] : ['1~3월','4~6월'], byMember};
  }

  function rate(present, total) {
    return total ? Math.round(100 * present / total) : 0;
  }

  function stats(state, month, selected = null) {
    const events = state.events
      .filter(event => event.finalized && event.attendanceEnabled !== false && (!month || event.date.slice(0, 7) === month))
      .sort((a, b) => a.date.localeCompare(b.date));

    const allowed = selected && new Set(selected.map(member => member.id));
    const byEvent = events.map(event => {
      const roster = allowed ? event.roster.filter(id => allowed.has(id)) : event.roster;
      const { present, total } = summarize(roster, event.attendance, 'present', 'absent');
      return { event, present, total, rate: rate(present, total) };
    }).filter(row => !allowed || row.total > 0);

    const byMember = (selected ?? state.members)
      .map(member => {
        const memberEvents = events.filter(event => event.roster.includes(member.id));
        const present = memberEvents.filter(event => event.attendance[member.id] === 'present').length;
        const total = memberEvents.length;
        return { member, present, total, rate: rate(present, total) };
      })
      .filter(row => row.total > 0)
      .sort((a, b) => b.present - a.present || a.member.name.localeCompare(b.member.name, 'ko'));

    const present = byEvent.reduce((sum, event) => sum + event.present, 0);
    const total = byEvent.reduce((sum, event) => sum + event.total, 0);
    return { sessions: byEvent.length, present, total, rate: rate(present, total), byEvent, byMember };
  }

  window.clubModel = {load, save, counts, voteDefaults, participates, waitingPosition, saveResponse, attendanceCounts, stats, settlement, qualification, deadlinePassed,
    dateLabel, addDays, today, demoNow, storageKey, demoMe: 'm5'};
})();
