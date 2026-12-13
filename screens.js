(() => {
  const weekdays = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
  // 정산 개편 (환씨 결정 2026-12-11, FLOW.md 23): 직접 줄서기·대타 are the row's 줄서기 창; 출석 상세 keeps 별도 승인 only.
  const recognitionLabels = {approved: '별도 승인'};

  function makeView(helpers) {
    const { escape: e, icon, dateLabel, today, counts, stats, deadlinePassed, settlement, qualification,
      flowEvents, flowFacts, stageLine, finishedEvents, eventBoxes, boxOf, boxRowLine, statusTag, pinMark, kindPrefix, kindLabels, defaultTab, calendar, selectedCalendarDate, eventDone } = helpers;
    const { genderChoices, gradeChoices, memberFacts, memberNameTag, voteOptions, voteSlots, optionLabel, optionName, attending } = window.clubMemberLabel;

    // 줄서기 줄 (FLOW.md 23, member-label.mjs lineLabel): "줄서기", "대타 · 홍길동 대신" or "별도 승인" under the name.
    function lineOf(event, memberId, state) {
      const substitute = state.members.find(item => item.id === event.substituteFor?.[memberId]);
      return window.clubMemberLabel.lineLabel({recognition: event.recognized[memberId], substituteFor: substitute?.name ?? null});
    }

    function action(text, name, id, options = {}) {
      const { tone = 'secondary', symbol, extra = '' } = options;
      return `<button class="btn btn-${tone}" type="button" data-action="${name}"${id ? ` data-id="${e(id)}"` : ''} ${extra}>${symbol ? icon(symbol) : ''}${text}</button>`;
    }

    // 박스 오른쪽 위 아이콘 (the live iconAction / boxActions, DESIGN.md 5 박스 동작): no border or fill at rest, a filled
    // square on hover; a pressed toggle (상단 고정) is drawn filled. 더보기 goes last.
    function iconAction(glyph, name, id, label, { kind = '', pressed = null, disabled = false } = {}) {
      return `<button class="icon-button box-action" type="button" data-action="${name}"${id ? ` data-id="${e(id)}"` : ''}${kind ? ` data-kind="${kind}"` : ''} aria-label="${e(label)}" title="${e(label)}"${pressed === null ? '' : ` aria-pressed="${pressed}"`}${disabled ? ' disabled' : ''}>${icon(glyph, 20)}</button>`;
    }
    function boxActions(...actions) {
      return `<div class="box-actions">${actions.filter(Boolean).join('')}</div>`;
    }

    // The one create action at the end of a screen's head line (the live pageHead): + and its name.
    function addButton(label, name) {
      return `<button class="btn btn-secondary btn-small" type="button" data-action="${name}">${icon('plus', 17)} ${e(label)}</button>`;
    }

    function routeLink(text, route, tone = 'text', symbol = '') {
      return `<a class="btn btn-${tone}" href="#${e(route)}" data-route="${e(route)}">${symbol ? icon(symbol) : ''}${text}</a>`;
    }

    // The head of a screen (the live pageHead): the top bar already names it, so the h1 is for reading programs; what
    // shows is one quiet line and one action.
    function heading(title, description, actions = '') {
      return `<header class="list-tools"><h1 class="sr-only">${title}</h1>${description ? `<p>${description}</p>` : ''}${actions}</header>`;
    }

    // A part of a screen without a box (단순화 8): a quiet heading line like the 게스트 list, what it holds, a note under it.
    function group(title, content, options = {}) {
      const { note = '', actions = '' } = options;
      return `<section class="home-list"><header class="list-tools"><h2>${title}</h2>${actions}</header>${content}${note ? `<p class="form-note">${note}</p>` : ''}</section>`;
    }

    function empty(message) {
      return `<p class="empty-state">${message}</p>`;
    }

    function table(columns, rows, css = '') {
      return `<div class="data-table-wrap"><table class="data-table${css ? ` ${css}` : ''}"><thead><tr>${columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    }

    function eventPath(event, tab = 'poll') {
      return `event/${encodeURIComponent(event.id)}/${tab}`;
    }

    function eventTime(event) {
      return `${e(event.time)}–${e(event.endTime)}`;
    }

    // One event in the 일정 list: the whole row opens its detail (the live eventLink, FLOW.md 5 운영 일정 화면).
    // 줄 위계 (환씨 결정 2026-12-11): the title, "날짜 시간 · 장소" (member-label.mjs eventWhen, the kind when not 정기), the tag line.
    function eventLink(event, title, detail) {
      const path = eventPath(event, defaultTab(event));
      return `<li data-date="${e(event.date)}"><a class="event-link" href="#${path}" data-route="${path}"><span><strong>${title}</strong>${window.clubMemberLabel.eventWhen(e(event.date), e(event.time), e(event.place ?? ''), e(kindPrefix(event).replace(/ · $/, '')))}${detail ? `<small>${detail}</small>` : ''}</span>${icon('chevron-right', 18)}</a></li>`;
    }

    // One row of a date in the 달력 dialog or of 끝난 일정 (the live eventRow): an unfinished event's third line starts
    // with its state tag (TODAY on the day); a finished one says it was wrapped up or cancelled.
    function eventRow(event) {
      const status = boxOf(event);
      if (status) return eventLink(event, `${pinMark(event)}${e(event.title)}`, statusTag(event, status));
      return eventLink(event, e(event.title), event.cancelled ? '취소' : '정산 완료');
    }

    // One 일정 묶음 (the live eventBoxSection): the words and a grey "n개" on the page, the rows in a white box.
    function eventBoxSection(box, rows) {
      return `<section class="event-group" id="box-${box}" aria-labelledby="box-${box}-title" tabindex="-1"><header class="event-box-head"><h2 id="box-${box}-title">${window.clubMemberLabel.boxTitles[box]}</h2><span class="event-box-count">${rows.length}개</span></header>
        <div class="event-box"><ul class="event-list">${rows.join('')}</ul></div></section>`;
    }

    // 일정 (the live eventList, 환씨 결정 2026-12-11): 계획된 일정 n개 with the 달력 button, the unfinished events in
    // four groups, then the finished ones folded under 끝난 일정.
    function eventList(state) {
      const boxes = eventBoxes();
      const count = boxes.reduce((sum, [, list]) => sum + list.length, 0);
      const past = finishedEvents();
      return `<h1 class="sr-only">일정</h1>
        <div class="calendar-other-dates"><header class="list-tools"><h2 id="calendar-list-title">계획된 일정 ${count}개</h2>${window.clubCalendar.calendarButton(icon)}</header>
        ${count ? boxes.map(([box, list]) => eventBoxSection(box, list.map(event => eventLink(event, `${pinMark(event)}${e(event.title)}`, boxRowLine(event, box))))).join('')
          : '<p class="muted home-empty">진행 중인 일정이 없어요. 새 일정을 만들어 투표를 시작하세요.</p>'}
        ${past.length ? `<details class="event-past"><summary>끝난 일정 ${past.length}개${icon('chevron-right', 16)}</summary><ul class="event-list">${past.map(eventRow).join('')}</ul></details>` : ''}</div>`;
    }

    // The 달력 dialog's body (the live calendarScreen): the month and the chosen date's rows, 일정 추가 from today on.
    function calendarBody(state) {
      const selected = selectedCalendarDate();
      const day = state.events.filter(event => event.date === selected).sort((a, b) => a.time.localeCompare(b.time));
      const add = selected && selected >= today ? action(`${icon('plus', 16)} 일정 추가`, 'new-event', selected, {tone:'text btn-small'}) : '';
      return calendar(state.events) + window.clubCalendar.calendarDayPanel(selected, day.map(eventRow), {action:add, done:day.every(eventDone)});
    }

    // 응답 명단 (the live voteRoster, 사용자 결정 2026-12-09): no names on the page, one quiet line of "미응답 n명 ›",
    // "대기 n명 ›" and "응답한 n명 ›" that each open the names in a dialog (rosterDialog). A name there opens 응답 조정 for
    // that member in the same dialog. A finished event shows the names only.
    const rosterLabels = {silent: '미응답', waiting: '대기', answered: '응답한'};
    function rosterLists(event, state) {
      const members = event.roster.map(id => state.members.find(member => member.id === id)).filter(Boolean);
      // 참석 선택지 in their order, then 불참 (FLOW.md 17).
      const slots = voteSlots(event);
      const order = Object.fromEntries(slots.map((slot, index) => [slot, index]));
      const position = member => window.clubModel.waitingPosition(event, member.id);
      return {members, position,
        silent: members.filter(member => !event.votes[member.id]),
        waiting: members.filter(position).sort((a, b) => position(a) - position(b)),
        answered: members.filter(member => event.votes[member.id] && !position(member)).sort((a, b) => order[event.votes[a.id]] - order[event.votes[b.id]])};
    }
    function rosterLine(event, state) {
      const lists = rosterLists(event, state);
      const open = kind => lists[kind].length ? `<button class="roster-open" type="button" data-action="open-roster" data-id="${e(event.id)}" data-kind="${kind}" aria-haspopup="dialog">${rosterLabels[kind]} ${lists[kind].length}명${icon('chevron-right', 16)}</button>` : '';
      const none = `<p class="muted roster-empty">${lists.members.length ? '모두 응답했어요.' : '이 일정에 등록된 멤버가 없어요.'}</p>`;
      return `<section class="vote-roster" aria-label="응답 명단">${lists.silent.length ? open('silent') : none}${open('waiting')}${open('answered')}</section>`;
    }
    function rosterDialog(dialog, state) {
      const event = state.events.find(item => item.id === dialog.id);
      const kind = rosterLabels[dialog.kind] ? dialog.kind : 'silent';
      if (!event) return '';
      const lists = rosterLists(event, state);
      const chip = (member, note = '') => {
        const body = `${memberNameTag(member, e)}${window.clubMemberLabel.nameNotes(note.split(' · '), e)}`;
        return `<li>${event.finalized ? `<span class="name-chip">${body}</span>`
          : `<button class="name-chip" type="button" data-action="open-vote" data-id="${e(event.id)}" data-kind="${e(member.id)}" aria-label="${e(member.name)}${note ? ` ${e(note)}` : ''} 응답 변경">${body}</button>`}</li>`;
      };
      const {nameBox} = window.clubMemberLabel;
      const chips = items => nameBox('', `<ul class="name-chips">${items.join('')}</ul>`);
      const body = kind === 'answered'
        ? voteSlots(event).map(slot => [slot, optionName(event, slot)])
          .map(([slot, label]) => [label, lists.answered.filter(member => event.votes[member.id] === slot)]).filter(([, people]) => people.length)
          .map(([label, people]) => nameBox(`${e(label)} ${people.length}명`, `<ul class="name-chips">${people.map(member => chip(member, event.mealVote && event.lunch[member.id] ? '식사' : '')).join('')}</ul>`)).join('')
        : kind === 'waiting' ? chips(lists.waiting.map(member => chip(member, `대기 ${lists.position(member)}번`)))
          : chips(lists.silent.map(member => chip(member)));
      return `<header class="dialog-head"><h2 id="dialog-title">${rosterLabels[kind]} ${lists[kind].length}명</h2><button class="icon-btn" type="button" data-action="close-dialog" aria-label="닫기">${icon('x')}</button></header>
        <div class="dialog-body roster-names">${body || '<p class="muted">해당하는 회원이 없어요.</p>'}</div>`;
    }

    // 투표 현황 (사용자 결정 2026-12-09), the live app.mjs vote-status: the vote card's "n명 참여 · 마감 … ›" opens the
    // groups with their names (the 체험 shows its example names as a signed-in member would see them), 투표 미참여 as a
    // number and the exact deadline (member-label.mjs voteStatusBody).
    function statusDialog(dialog, state) {
      const event = state.events.find(item => item.id === dialog.id);
      if (!event) return '';
      const lists = rosterLists(event, state);
      const person = member => ({name: member.name, gender: member.gender, ...(event.mealVote && event.lunch[member.id] && {lunch: true}),
        ...(member.status !== 'active' && {inactive: true}), ...(lists.position(member) && {waitingPosition: lists.position(member)})});
      const group = (slot, people) => ({slot, label: slot === 'waiting' ? '대기' : optionName(event, slot), count: people.length, people: people.map(person)});
      const groups = voteSlots(event).map(slot => group(slot, lists.answered.filter(member => event.votes[member.id] === slot)));
      if (lists.waiting.length) groups.push(group('waiting', lists.waiting));
      const silent = lists.silent.filter(member => member.status === 'active').length;
      return `<header class="dialog-head"><h2 id="dialog-title">투표 현황</h2><button class="icon-btn" type="button" data-action="close-dialog" aria-label="닫기">${icon('x')}</button></header>
        <div class="dialog-body">${window.clubMemberLabel.voteStatusBody({groups, silent, deadline: `${event.deadline}T${event.deadlineTime}`,
          guests: event.guests.filter(guest => guest.status !== 'cancelled').length}, e)}</div>`;
    }

    function eventDetail(route, state) {
      const event = state.events.find(item => item.id === route.id);
      if (!event) return heading('일정', '일정을 찾을 수 없어요.', routeLink('일정 목록', 'events', 'secondary btn-small'));
      const pollAvailable = event.pollOpen && !event.finalized && !deadlinePassed(event);
      // 출석 체크 off (the live eventTabs, FLOW.md 21): no 출석 체크 tab.
      const tabs = [['poll', window.clubMemberLabel.firstTabLabel(event)], ['attendance', '출석 체크'], ['settlement', '정산']].filter(([tab]) => tab !== 'attendance' || event.attendanceEnabled !== false);
      const nav = `<nav class="tabs" aria-label="일정 단계">${tabs.map(([tab, label]) => {
        const path = eventPath(event, tab);
        const active = tab === (route.tab === 'attendance' && event.attendanceEnabled === false ? 'poll' : route.tab);
        return `<a href="#${path}" data-route="${path}"${active ? ' aria-current="page"' : ''}>${label}</a>`;
      }).join('')}</nav>`;
      const members = event.roster.map(id => state.members.find(member => member.id === id)).filter(Boolean);
      const slotLabel = vote => optionLabel(event, vote);

      // 참석 투표 (the live vote box and voteRoster): the numbers (투표 링크 복사 is the 일정 메뉴's first line since
      // 2026-12-09; 마감 안내 복사 stays once closed), then one line that opens who has not answered, who waits and who
      // has answered in a dialog (rosterLine, 2026-12-09).
      function poll() {
        // 투표 없는 일정 (the live eventScreen, FLOW.md 17): no numbers or names; 출석 체크 takes everyone by 현장 참석.
        if (event.voteEnabled === false) return `<section class="vote-box stage-card" aria-label="참석 투표"><p class="vote-total">투표 없음</p>
          <p class="muted">투표 없이 진행하는 일정이에요.${event.attendanceEnabled === false ? '' : ' 출석은 출석 체크에서 현장 참석으로 기록해요.'}</p></section>`;
        const report = counts(event);
        const responded = report.yes + report.no + report.waiting;
        const closed = !event.cancelled && !pollAvailable && (event.voteClosed || deadlinePassed(event) || Object.values(event.votes).some(Boolean));
        // 응답 흰 상자 (the live voteSummary, 환씨 결정 2026-12-10): the numbers, the bar, a grey cell per 선택지, then
        // 미응답 · 응답한 side by side, in one white box.
        const cells = [...voteOptions(event).map(option => [option.label, report[option.key] ?? 0]), ...window.clubMemberLabel.noneCells(event, report.no), ...(event.mealVote ? [['식사', report.lunch]] : [])];
        return `<section class="vote-box stage-card" aria-label="참석 투표 현황"><div id="vote-counts"><div class="vote-box-top"><p class="vote-total">응답 ${responded} / ${report.total}명</p>
            ${event.capacity ? `<p class="muted">정원 ${event.capacity}명 · 확정 ${report.yes}명${report.waiting ? ` · 대기 ${report.waiting}명` : ''}</p>` : ''}</div>
            <svg class="now-meter" viewBox="0 0 ${Math.max(report.total, 1)} 1" preserveAspectRatio="none" role="img" aria-label="응답 ${responded}/${report.total}명"><rect width="${responded}" height="1"/></svg>
            <ul class="vote-cells">${cells.map(([label, count]) => `<li><span>${e(label)}</span><strong>${count}명</strong></li>`).join('')}</ul></div>
            ${rosterLine(event, state)}
            ${closed ? `<div class="now-actions">${action('마감 안내 복사', 'copy-vote-closed', event.id, {tone: 'primary', extra: 'data-kind="vote"'})}</div>` : ''}
</section>`;
      }

      // 당일 출석 (the live attendancePanel): the name, then 출석 · 콕 2개 · 줄서기 of one tap each; the name opens 출석 상세
      // (대타·별도 인정). 출석은 운영진만 체크하고 안 누르면 불참 (사용자 결정 2026-12-09): no 결석, a stored 'absent' reads as
      // not checked in. The 참석 명단 is who said they come and whoever is checked in; the rest fold below with 현장 참석
      // alone. The count stays in sight with 미출석만 보기.
      function attendance() {
        const actionAllowed = event.date <= today && !event.finalized && !event.cancelled;
        const present = member => event.attendance[member.id] === 'present';
        const coming = member => attending(event.votes[member.id]) && !window.clubModel.waitingPosition(event, member.id);
        const listed = member => present(member) || coming(member);
        const answer = member => {
          const waiting = window.clubModel.waitingPosition(event, member.id);
          return [waiting ? `대기 ${waiting}번` : '', event.votes[member.id] ? slotLabel(event.votes[member.id]) : '투표 미참여'].filter(Boolean).join(' · ');
        };
        const row = member => {
          const on = present(member);
          const facts = [answer(member), event.mealVote && event.lunch[member.id] ? '식사' : ''].filter(Boolean).join(' · ');
          const line = lineOf(event, member.id, state);
          const lined = ['direct', 'substitute'].includes(event.recognized[member.id]);
          // 정산 개편 (FLOW.md 23, the live attendanceRow): 출석 and 줄서기 only; 콕 2개 stays in the data, off the screen.
          const marks = listed(member)
            ? [['mark-attendance', '출석', on, on ? '' : 'present'], ['mark-line', '줄서기', lined, '']]
              .map(([act, label, pressed, val]) => `<button class="att-mark" type="button" data-action="${act}" data-id="${e(event.id)}" data-member="${e(member.id)}" data-value="${val}" aria-pressed="${pressed}" aria-label="${e(member.name)} ${label}"${helpers.justChecked() === `${member.id}:${act}` && pressed ? ' data-just' : ''}${actionAllowed ? '' : ' disabled'}><span class="att-check" aria-hidden="true"></span>${label}</button>`).join('')
            : `<button class="att-mark att-walk-in" type="button" data-action="mark-attendance" data-id="${e(event.id)}" data-member="${e(member.id)}" data-value="present" aria-pressed="false" aria-label="${e(member.name)} 현장 참석"${actionAllowed ? '' : ' disabled'}>현장 참석</button>`;
          return `<li data-selected="${on}"><button class="att-name" type="button" data-action="open-attendance" data-id="${e(event.id)}" data-kind="${e(member.id)}" aria-label="${e(member.name)} 출석 상세"${actionAllowed ? '' : ' disabled'}>
            <span>${memberNameTag(member, e)}${line ? `<small class="att-line-label">${e(line)}</small>` : ''}<small>${e(facts)}</small></span>${actionAllowed ? icon('chevron-right', 18) : ''}</button>
            <div class="att-marks${listed(member) ? '' : ' att-marks-one'}">${marks}</div></li>`;
        };
        const list = people => `<ul class="att-list">${people.map(row).join('')}</ul>`;
        const slots = voteSlots(event);
        const order = member => slots.includes(event.votes[member.id]) && attending(event.votes[member.id]) ? slots.indexOf(event.votes[member.id]) : slots.length;
        const going = members.filter(listed).sort((a, b) => order(a) - order(b));
        const others = members.filter(member => !listed(member));
        const here = going.filter(present).length;
        const missing = going.length - here;
        const note = event.finalized ? '확정한 출석 기록이 통계에 반영됐어요.' : actionAllowed ? '' : '일정 당일부터 출석을 기록할 수 있어요.';
        const actions = event.finalized
          ? action('출석 다시 열기', 'reopen-attendance', event.id)
          : actionAllowed ? action('출석·게스트 확정', 'finalize', event.id, {tone: 'primary'}) : '';
        // 일정 단계 화면 공통 뼈대 (the live attendanceSummary): members here of the 참석 명단, as the bar at the bottom
        // (출석 + 미출석); the guests apart in the details.
        const arrived = event.guests.filter(guest => guest.arrived).length;
        const summary = `<section class="vote-box stage-card" id="att-summary" aria-label="출석 현황"><p class="vote-total">출석 ${here} / ${going.length}명</p>
            <p class="muted">미출석 ${missing} · 게스트 도착 ${arrived} / ${event.guests.filter(guest => guest.status !== 'cancelled').length}</p>
            <svg class="now-meter" viewBox="0 0 ${Math.max(going.length, here, 1)} 1" preserveAspectRatio="none" role="img" aria-label="출석 ${here}/${going.length}명"><rect width="${here}" height="1"/></svg></section>`;
        return `<section id="attendance" class="att" aria-label="출석 체크"${helpers.onlyUnmarked() ? ' data-only="unmarked"' : ''}>
            ${summary}
            <div class="stage-card att-card">${note ? `<p class="form-note">${note}</p>` : ''}
            ${members.length ? '' : '<p class="muted home-empty">이 일정에 등록된 멤버가 없어요.</p>'}
            ${going.length ? list(going) : members.length ? `<p class="muted home-empty">${event.voteEnabled === false ? '투표 없는 일정이에요. 온 회원은 아래에서 현장 참석을 눌러 주세요.' : '참석한다고 응답한 회원이 아직 없어요.'}</p>` : ''}</div>
            ${guests()}
            ${others.length ? `<details class="event-past att-others stage-card"${going.length && !helpers.othersOpen() ? '' : ' open'}><summary><span class="stage-title">참석 예정이 아닌 회원 ${others.length}명</span>${icon('chevron-right', 16)}</summary>${list(others)}</details>` : ''}
            <div class="att-foot"><strong id="att-count" role="status">출석 ${here}명 · 미출석 ${missing}명</strong>
              <button class="btn btn-text btn-small" type="button" data-action="att-filter" aria-pressed="${helpers.onlyUnmarked()}">미출석만 보기</button></div>
            ${actions ? `<div class="form-actions att-actions">${actions}</div>` : ''}
          </section>`;
      }

      // 게스트 (the live guestsPanel): rows on the page; the whole row opens 게스트 수정, + 게스트 추가 opens the same window.
      // A member's own request (게스트 신청, FLOW.md 14) reads "신청 · 표은솔 초대 · B급"; the club's 게스트 비용 is under the list.
      function guests() {
        const inviter = guest => state.members.find(member => member.id === guest.invitedMember)?.name;
        const facts = guest => [guest.status === 'cancelled' ? '취소' : guest.arrived ? '도착' : guest.status === 'pending' || event.date > today ? '신청' : '미도착',
          inviter(guest) ? `${inviter(guest)} 초대` : '', {male: '남', female: '여'}[guest.gender] ?? '', guest.level ? `${guest.level}급` : '',
          `비용 ${window.clubMemberLabel.guestPayWord(guest)}`].filter(Boolean).join(' · ');
        const rows = event.guests.map(guest => `<li><button class="event-link" type="button" data-action="open-guest" data-id="${e(event.id)}" data-kind="${e(guest.id)}" aria-label="${e(guest.name)} 게스트 수정"${event.finalized ? ' disabled' : ''}>
          <span><strong>${e(guest.name)}</strong><small>${e(facts(guest))}</small></span>${event.finalized ? '' : icon('chevron-right', 18)}</button></li>`);
        const arrived = event.guests.filter(guest => guest.arrived).length;
        return `<section id="guests" class="home-list guest-list stage-card" aria-labelledby="guests-title"><header class="list-tools"><h2 id="guests-title" class="stage-title">게스트 ${event.guests.length}명${event.guests.length ? `<span class="stage-title-meta"> · 도착 ${arrived}명</span>` : ''}</h2>
            <button class="btn btn-secondary btn-small" type="button" data-action="open-guest" data-id="${e(event.id)}"${event.finalized ? ' disabled' : ''}>${icon('plus', 16)} 게스트 추가</button></header>
          ${rows.length ? `<ul class="event-list">${rows.join('')}</ul>` : ''}${window.clubMemberLabel.guestFeeLine(state.guestFee, e)}</section>`;
      }

      function finish() {
        const report = settlement(event);
        const previous = state.events.filter(item => item.finalized && !item.cancelled
          && `${item.date}T${item.time}/${item.id}` < `${event.date}T${event.time}/${event.id}`
          && settlement(item).recorded).sort((a, b) =>
            `${b.date}T${b.time}/${b.id}`.localeCompare(`${a.date}T${a.time}/${a.id}`))[0];
        // A confirmed record of an earlier form is shown as it was saved; anything else is 이전 잔여콕 + 당일 잔여콕 (FLOW.md 23,
        // member-label.mjs settlementForm as the live settlementPanel), and its 합계 is the next 정산's 이전 잔여콕.
        const shape = window.clubMemberLabel.settlementForm(report.recorded ? {...event.settlement, confirmed: event.finalized} : null,
          previous ? settlement(previous).closingShuttles : null);
        const legacy = shape.kind === 'legacy';
        const added = shape.kind === 'added';
        const carried = !report.recorded && previous;
        const opening = added ? report.openingShuttles : shape.opening;
        const fields = (legacy ? [
          ['이전 이월 (낱개)', 'priorSingles', report.priorSingles], ['이전 이월 (타)', 'priorTubes', report.priorTubes],
          ['당일 잔여 (낱개)', 'remainingSingles', report.remainingSingles]
        ] : added ? [
          ['이전 이월 (개)', 'openingShuttles', opening], ['이번에 추가 (개)', 'addedShuttles', report.addedShuttles],
          ['이번에 사용 (개)', 'usedShuttles', report.usedShuttles]
        ] : [
          ['이전 잔여콕 (개)', 'openingShuttles', opening], ['당일 잔여콕 (개)', 'dayShuttles', shape.day]
        ]).concat([['코트 찬조금 (원)', 'courtDonation', report.courtDonation]]);
        const enabled = event.date <= today && !event.finalized;
        const form = enabled
          ? `<form class="settlement-form form-grid" data-form="settlement" data-id="${e(event.id)}">
              ${fields.map(([label, key, amount]) => field(label, input(key, amount, 'inputmode="numeric" pattern="[0-9]*" maxlength="8" min="0" max="10000000" autocomplete="off" required'))).join('')}
              ${legacy ? '' : added ? `<p class="stock-total form-field-full" aria-live="polite">최종 잔량 <strong data-stock-total>${report.closingShuttles}개</strong></p>`
                : `${carried ? `<p class="form-note aux-note form-field-full">${e(window.clubMemberLabel.whenLabel(carried.date, carried.time))} 정산의 합계를 이전 잔여콕으로 불러왔어요.</p>` : ''}
              <p class="stock-total form-field-full" aria-live="polite">합계 <strong data-stock-total>${opening + shape.day}개</strong></p>`}
              <div class="form-field-full"><button class="btn btn-primary" type="submit">저장하고 글 복사</button></div>
            </form>`
          : '';
        const ready = event.finalized && report.recorded;
        // The bar: who came of those expected (members who said they come, the guests), as 출석 체크's.
        const expected = members.filter(member => attending(event.votes[member.id]) && !window.clubModel.waitingPosition(event, member.id)).length + event.guests.length;
        // 미출석 (the live settlementPanel): on the 참석 명단 and not checked in, now 불참.
        const checked = event.attendanceEnabled !== false;
        const missing = !checked ? 0 : members.filter(member => attending(event.votes[member.id]) && !window.clubModel.waitingPosition(event, member.id) && event.attendance[member.id] !== 'present').length;
        // 게스트 비용 (the live guestPaymentSummary): 이체 · 콕 3개 · 미납 of the guests not cancelled.
        const counted = event.guests.filter(guest => guest.status !== 'cancelled');
        const payCount = choice => counted.filter(guest => window.clubMemberLabel.guestPayOf(guest) === choice).length;
        const paid = counted.length ? `게스트 비용 이체 ${payCount('transfer')} · 콕 3개 ${payCount('shuttles')} · 미납 ${payCount('unpaid')}` : '';
        const note = event.finalized ? (report.recorded ? '' : '출석을 다시 열어 콕과 찬조금 기록을 입력할 수 있어요.')
          : enabled ? '' : '일정 당일부터 정산 기록을 입력할 수 있어요.';
        // The live settlementPanel: the numbers read as one line, as 참석 투표; the form on the page with no box.
        // 시안: in the order it is done — the count, what is missing, the numbers to fill in. 저장하고 글 복사 (사용자 결정
        // 2026-12-09) is the form's one button: it saves, then copies. A finalized event has no form, so its 마무리 글 복사
        // stands alone.
        return `<section id="settlement" class="settle-box" aria-labelledby="settlement-title"><h2 id="settlement-title" class="sr-only">모임 정산</h2>
          <div class="vote-box stage-card">${report.members == null
            // 출석 체크·참석 투표 둘 다 없는 일정 (the live settlementPanel, FLOW.md 21): the members' number stays empty.
            ? `<p class="vote-total">게스트 ${report.arrivals}명</p><p class="muted">출석 체크·참석 투표가 없어 회원 인원은 비워 둬요${event.finalized ? ' · 정산 확정' : ''}${paid ? ` · ${paid}` : ''}</p>`
            : `<p class="vote-total">실제 참여 ${report.total}명</p>
          <p class="muted">회원 ${report.members}명${checked ? '' : '(참석 응답 기준)'} · 게스트 ${report.arrivals}명${report.recorded ? ` · 콕 합계 ${report.closingShuttles}개 · 코트 찬조금 ${report.courtDonation.toLocaleString('ko-KR')}원` : ''}${event.finalized ? ' · 정산 확정' : ''}${paid ? ` · ${paid}` : ''}</p>
          <svg class="now-meter" viewBox="0 0 ${Math.max(expected, report.total, 1)} 1" preserveAspectRatio="none" role="img" aria-label="실제 참여 ${report.total}/${expected}명"><rect width="${report.total}" height="1"/></svg>`}</div>
          ${note || missing || form ? `<div class="stage-card settle-card">${note ? `<p class="form-note">${note}</p>` : ''}
          ${missing ? `<p class="form-note">참석 예정이었는데 출석 안 한 ${missing}명은 불참으로 처리돼요.</p>` : ''}
          ${form}</div>` : ''}
          ${ready ? `<div class="now-actions settle-copy">${action('정산 글 복사', 'copy-settlement', event.id, {tone: 'primary', symbol: 'clipboard'})}</div>` : ''}</section>`;
      }

      // 박스 동작 (DESIGN.md 5), as the live 회차 박스: 상단 고정 and 일정 수정 are icons at the head's top-right with 더보기
      // last (공지 초안, 투표 마감, 응답 조정, 카톡 미리보기, 일정 취소 in actionsDialog); a cancelled event says so with the
      // way back.
      const cancelled = event.cancelled && !event.finalized
        ? `<div class="event-cancelled"><p><strong>취소한 일정이에요.</strong> 이 브라우저에서 취소 상태를 확인할 수 있어요. 받은 응답은 그대로 있어요.</p>${action('취소 안내 복사', 'copy-event-update', event.id, { tone: 'secondary btn-small' })}${action('취소 풀기', 'restore-event', event.id, { tone: 'text btn-small' })}</div>` : '';
      // One 더보기 at the head's top-right holds 상단 고정 and 일정 수정 first (the live 회차 박스, 사용자 요청 2026-11-29);
      // a pinned event shows its mark before the title.
      const open = !event.finalized && !event.cancelled;
      const tools = boxActions(iconAction('more', 'open-actions', event.id, `${event.title} 일정 메뉴`, {kind: 'event'}));
      // The event names the screen (the live event head): its title, one line of when and where, one of where it stands —
      // 시안: the same words as its row in the list (a past event says 마무리 중 · n일 지남, not 공개 중 · 투표 마감), black
      // when it is due.
      // 공개 안내 is what members read with the vote: last on 참석 투표 only, not above every tab.
      const notes = event.notes ? `<section class="event-notes-box stage-card"><header class="list-tools"><h2 class="stage-title">공개 안내</h2></header><p class="event-notes">${e(event.notes)}</p></section>` : '';
      // 일정 상세 머리 (the live eventHead, 환씨 결정 2026-12-10): the tag and ··· on one line, the title, and three icon
      // lines — 날짜·시간, 장소, 마감 with how long is left.
      const box = boxOf(event);
      const tag = box ? window.clubMemberLabel.stageTag(box) : `<span class="stage-tag">${event.cancelled ? '취소' : '정산 완료'}</span>`;
      const deadline = `${event.deadline}T${event.deadlineTime || '23:59'}`;
      const facts = [['calendar', `${kindPrefix(event)}${dateLabel(event.date)} ${event.time}–${event.endTime}`], ['pin', event.place],
        ...(event.voteEnabled === false ? [] : [['clock', window.clubMemberLabel.deadlineFact({open: event.pollOpen, voteClosed: deadlinePassed(event) || event.voteClosed}, deadline, Date.parse(`${helpers.flowNow.minute}:00+09:00`))]])];
      return `<header class="event-head stage-card"><div class="event-head-top">${tag}${tools}</div><h1>${pinMark(event)}${e(event.title)}</h1>
          <ul class="event-facts">${facts.map(([glyph, text]) => `<li>${icon(glyph, 18)}<span>${e(text)}</span></li>`).join('')}</ul></header>${cancelled}`
        + nav
        + (route.tab === 'attendance' && event.attendanceEnabled !== false ? attendance() : route.tab === 'settlement' ? finish() : poll() + guests() + notes);
    }

    function notices(state) {
      // 상단 고정 first, in the order pinned, then the newest (the live noticesScreen).
      const ordered = [...state.notices].sort((a, b) => (a.pinnedAt ?? Infinity) - (b.pinnedAt ?? Infinity) || b.date.localeCompare(a.date));
      // One 더보기 at the notice's top-right holds 링크 복사 · 상단 고정 · 공지 수정 and the rest (the live noticesScreen).
      const item = notice => `<article class="notice-item">
        <div class="box-top"><h2>${pinMark(notice)}${e(notice.title)}</h2>
          ${boxActions(iconAction('more', 'open-actions', notice.id, `${notice.title} 공지 메뉴`, {kind: 'notice'}))}</div>
        <div class="notice-date"><time datetime="${e(notice.date)}">${e(dateLabel(notice.date))}</time></div>
        <p class="preserve-lines">${e(notice.body)}</p>
      </article>`;
      // 보관 folds under the list, off the member view (the live noticesScreen, 사용자 결정 2026-11-29).
      const shown = ordered.filter(notice => !notice.archived);
      const kept = ordered.filter(notice => notice.archived);
      const archive = kept.length ? `<details class="notice-archive"><summary>보관 ${kept.length}개</summary>
        <div class="notice-list">${kept.map(item).join('')}</div></details>` : '';
      return heading('공지', `공지 ${shown.length}개`, addButton('새 공지', 'open-notice'))
        + (shown.length ? `<div class="notice-list">${shown.map(item).join('')}</div>` : '<p class="muted home-empty">등록된 공지가 없어요.</p>') + archive;
    }

    function option(value, label, selected) {
      return `<option value="${e(value)}"${String(value) === String(selected) ? ' selected' : ''}>${e(label)}</option>`;
    }

    // The live membersScreen: one list (운영진 first), small filter chips under a search with + beside it; a long press or
    // right click on a row opens its menu (actionsDialog kind 'member').
    const ageBand = (member, year) => member.birthYear ? String(Math.min(60, Math.floor((year - member.birthYear) / 10) * 10)) : '';
    const ageWord = band => band === '60' ? '60대 이상' : `${band}대`;
    const filterKinds = { affiliation: '소속', gender: '성별', grade: '급수', age: '나이대' };
    function memberFilterChoices(state, kind) {
      const year = Number(today.slice(0, 4));
      if (kind === 'gender') return genderChoices().filter(([value]) => state.members.some(member => member.gender === value));
      if (kind === 'grade') return gradeChoices().filter(([value]) => value && state.members.some(member => member.grade === value));
      if (kind === 'affiliation') return [...new Set(state.members.map(member => member.affiliation ?? '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko-KR')).map(value => [value, value]);
      return [...new Set(state.members.map(member => ageBand(member, year)).filter(Boolean))].sort().map(band => [band, ageWord(band)]);
    }
    // people: the members' 회원 탭 (the live peopleScreen, membersScreen in people mode) — active members only, me first
    // with the lime dot, no + and no 활동 중지, a row opens that person's 출석 현황 and carries this half's 출석.
    function members(state, ui, people = null) {
      const query = ui.memberQuery.trim().toLocaleLowerCase('ko-KR');
      const f = ui.memberFilter;
      const year = Number(today.slice(0, 4));
      const staff = member => member.role === '운영진';
      const rank = member => people && member.id === people.me ? 0 : staff(member) ? 1 : 2;
      const filtered = state.members.filter(member => !people || member.status === 'active').map((member, index) => ({ member, index }))
        .sort((a, b) => rank(a.member) - rank(b.member) || a.index - b.index)
        .map(({ member }) => member)
        .filter(member => (!f.staff || staff(member)) && (people || !f.inactive || member.status !== 'active') && (!f.gender || member.gender === f.gender)
          && (!f.grade || member.grade === f.grade) && (!f.age || ageBand(member, year) === f.age) && (!f.affiliation || member.affiliation === f.affiliation) && member.name.toLocaleLowerCase('ko-KR').includes(query));
      const toggle = (key, label) => `<button type="button" class="filter-chip" data-action="toggle-member-filter" data-id="${key}" aria-pressed="${f[key]}">${label}</button>`;
      const choose = kind => {
        if (!f[kind] && !memberFilterChoices(state, kind).length) return '';
        const picked = f[kind] ? (memberFilterChoices(state, kind).find(([value]) => value === f[kind])?.[1] ?? f[kind]) : filterKinds[kind];
        return `<button type="button" class="filter-chip filter-chip-menu" data-action="open-actions" data-id="${kind}" data-kind="member-filter" aria-pressed="${Boolean(f[kind])}" aria-haspopup="dialog">${e(picked)}</button>`;
      };
      const inactive = !people && state.members.some(member => member.status !== 'active');
      const count = people ? state.members.filter(member => member.status === 'active').length : state.members.length;
      const controls = `<div class="search-add"><label class="search-field">${icon('search')}<input type="search" data-filter="member-query" aria-label="이름 검색" placeholder="이름 검색 · ${count}명" value="${e(ui.memberQuery)}"></label>
        ${people ? '' : `<button class="btn btn-secondary btn-icon" type="button" data-action="open-member" aria-label="회원 추가" title="회원 추가">${icon('plus', 20)}</button>`}</div>
        <div class="filter-chips" role="group" aria-label="회원 걸러 보기">${toggle('staff', '운영진')}${choose('affiliation')}${choose('gender')}${choose('grade')}${choose('age')}${inactive || (!people && f.inactive) ? toggle('inactive', '활동 중지') : ''}</div>`;
      const rows = filtered.map(member => {
        const marks = [...memberFacts(member, year).map(e), member.status === 'active' ? '' : '활동 중지', people ? `이번 반기 출석 ${people.attended(member)}회` : ''].filter(Boolean).join(' · ');
        const open = people ? `class="event-link" type="button" data-route="member-people/${e(member.id)}" aria-label="${e(member.name)} 출석 현황"`
          : `class="event-link member-row" type="button" data-action="open-member" data-id="${e(member.id)}" aria-label="${e(member.name)} 회원 정보"`;
        return `<li><button ${open}><span><span class="name-row">${memberNameTag(member, e)}${people && member.id === people.me ? '<span class="me-pill">나</span>' : ''}${staff(member) ? '<span class="role-pill">운영진</span>' : ''}</span>${marks ? `<small>${marks}</small>` : ''}</span>${icon('chevron-right', 18)}</button></li>`;
      });
      return `<h1 class="sr-only"${people ? ' tabindex="-1"' : ''}>${people ? '회원' : '회원 관리'}</h1><div class="list-search">${controls}</div>`
        + `<div class="member-rows">${rows.length ? `<ul class="event-list">${rows.join('')}</ul>` : '<p class="muted home-empty">조건에 맞는 회원이 없어요.</p>'}</div>`;
    }

    function statistics(state, ui) {
      const matches = member => ui.statsGender === 'all' || (member.gender ?? '') === ui.statsGender;
      const selected = ui.statsGender === 'all' ? null : state.members.filter(matches);
      const report = stats(state, ui.statsMonth, selected);
      const months = [...new Set([today.slice(0, 7), ...state.events.filter(event => event.finalized).map(event => event.date.slice(0, 7))])].sort().reverse();
      const selector = `<select data-filter="stats-month" aria-label="반기 집계 기간">${option('', '전체 기간', ui.statsMonth)}${months.map(month => {
        const [year, monthNumber] = month.split('-');
        return option(month, `${year}년 ${Number(monthNumber)}월`, ui.statsMonth);
      }).join('')}</select>`;
      const genderFilter = `<select data-filter="stats-gender" aria-label="성별 필터">
        ${[['all', '전체 성별'], ...genderChoices()].map(([value, label]) => option(value, label, ui.statsGender)).join('')}
      </select>`;
      const bars = report.byEvent.map(({event, present, total, rate}) => `<div class="bar-item">
        <div class="bar-label"><span>${e(dateLabel(event.date))} · ${e(event.title)}</span><strong>${present}명 / ${total}명</strong></div>
        <div class="bar-track" aria-hidden="true"><div class="bar-fill" style="width: ${rate}%"></div></div>
      </div>`);
      const rows = report.byMember.map(({member, present, total, rate}) => `<tr>
        <td>${memberNameTag(member, e)}</td><td>${present}회</td><td>${total}회</td><td>${rate}%</td>
      </tr>`);
      const credits = qualification(state);
      const creditRows = credits.byMember.filter(({member}) => matches(member)).map(({member, first, second, met}) => `<tr><td>${memberNameTag(member, e)}</td>
        <td>${first} / 3회</td><td>${second} / 3회</td><td>${met ? '<span class="state-word state-due">기준 충족</span>' : '<span class="state-word state-quiet">진행 중</span>'}</td></tr>`);
      return heading('반기 집계', '')
        + `<div class="progress-filters">${selector}${genderFilter}</div>`
        + `<section class="settle-box" aria-label="출석 요약"><p class="vote-total">전체 출석률 ${report.total ? `${report.rate}%` : '—'}</p><p class="muted">일정 ${report.sessions}회 · 누적 출석 ${report.present}회</p></section>`
        + group(`${credits.period} 줄서기 인정`, creditRows.length ? table(['멤버', credits.ranges[0], credits.ranges[1], '예시 3+3 기준'], creditRows) : empty('집계할 회원이 없어요.'))
        + group('일정별 출석', bars.length ? `<div class="bar-chart">${bars.join('')}</div>` : empty('이 기간에 확정된 출석 기록이 없어요.'))
        + group('멤버별 출석', rows.length ? table(['멤버', '출석', '참여 대상 일정', '출석률'], rows) : empty('집계할 출석 기록이 없어요.'));
    }

    function repeat(state) {
      const rule = state.repeat;
      return heading('반복 일정', '',
        action('반복 설정 수정', 'open-repeat', '', {symbol: 'settings'}))
        + group('반복 설정', `<dl class="public-event-facts">
          <div><dt>일정 이름</dt><dd>${e(rule.title)}</dd></div>
          <div><dt>시간</dt><dd>매주 ${weekdays[rule.weekday]} ${eventTime(rule)}</dd></div>
          <div><dt>장소</dt><dd>${e(rule.place)}</dd></div>
          <div><dt>투표 마감</dt><dd>${rule.deadlineDays ? `일정 ${e(rule.deadlineDays)}일 전` : '일정 당일'} ${e(rule.deadlineTime)}</dd></div>
          <div><dt>기본 신청 정원</dt><dd>${state.defaultCapacity == null ? '정원 없이' : `${e(state.defaultCapacity)}명`}</dd></div>
        </dl><div class="form-actions">${action('다음 일정 만들기', 'generate-next', '', {tone: 'primary', symbol: 'plus', extra: rule.enabled ? '' : 'disabled'})}</div>`, {
          actions: rule.enabled ? '<span class="state-word state-due">사용 중</span>' : '<span class="state-word state-quiet">사용 중지</span>'
        });
    }

    // full: true for a whole row, 'pair' for one of two that sit side by side even on a phone (입력칸 시안 v1, 기준 9). What
    // a label ends with in brackets is grey: "(선택)" is 보조 글 (.field-aside; 기준 6: only the optional fields are marked),
    // any other tail, a unit "(낱개)", is part of the label and keeps its size (.field-unit; DESIGN.md 2장).
    function field(label, control, full = false) {
      const name = label.replace(/( \([^()]*\))+$/, tails => tails.replace(/ \(([^()]*)\)/g,
        (_, tail) => ` <span class="${tail === '선택' ? 'field-aside' : 'field-unit'}">(${tail})</span>`));
      return `<label class="form-field${full === 'pair' ? ' form-field-pair' : full ? ' form-field-full' : ''}"><span>${name}</span>${control}</label>`;
    }

    function input(name, value, options = '') {
      return `<input name="${name}" value="${e(value ?? '')}" ${options}>`;
    }

    function check(name, label, on) {
      return `<label class="form-check form-field-full"><input name="${name}" type="checkbox"${on ? ' checked' : ''}> <span>${label}</span></label>`;
    }

    // 반복 설정's 정기 events are 선발·후발 (FLOW.md 17); the 일정 창 has the whole 참석 선택지 list (eventDialog).
    function slotFields(event) {
      return field('선발 모임', input('earlyTime', event.earlyTime, 'type="time" required'), 'pair')
        + field('후발 모임', input('lateTime', event.lateTime, 'type="time" required'), 'pair');
    }

    function form(dialog, title, content, submit = '저장') {
      return `<header class="dialog-head"><h2 id="dialog-title">${title}</h2><button class="icon-btn" type="button" data-action="close-dialog" aria-label="닫기">${icon('x')}</button></header>
        <form data-form="${dialog.type}"${dialog.id ? ` data-id="${e(dialog.id)}"` : ''}>
          <div class="dialog-body form-grid">${content}</div>
          <footer class="dialog-footer form-actions"><button class="btn btn-primary" type="submit">${submit}</button></footer>
        </form>`;
    }

    function eventDialog(dialog, state) {
      // 새 일정은 지금 이후로만 (the live eventDefaults): once today's usual start has passed, the default is tomorrow.
      const firstDay = `${today}T${state.repeat.time}` > window.clubModel.demoNow ? today : helpers.addDays(today, 1);
      const event = state.events.find(event => event.id === dialog.id) || {
        ...state.repeat, title:'', date:firstDay, ...(dialog.onDate && {date:dialog.onDate, deadline:helpers.addDays(dialog.onDate, -1)}),
        // 정원 설정 (환씨 결정 2026-12-13, the live eventDefaults): a new event starts with no 정원; turning it on starts
        // from the demo club's 기본 신청 정원 (반복 설정).
        capacity: null,
        // 옵션 (the live eventDefaults, FLOW.md 21): 일정은 일정만 — 참석 투표 off, 출석 체크 on.
        voteEnabled: false, attendanceEnabled: true
      };
      // 일정 (what and where, when, what members see) and the 투표 묶음, as the live eventForm (FLOW.md 17). A new event
      // starts with the 항목 참석 and 불참 whatever its kind (사용자 결정 2026-12-09, 2026-12-13); an answered row keeps its ×'s reason.
      const on = event.voteEnabled !== false;
      const options = event.voteOptions?.length ? event.voteOptions : window.clubMemberLabel.newVoteOptions();
      const answered = {};
      for (const slot of Object.values(event.votes ?? {})) if (slot) answered[slot] = (answered[slot] ?? 0) + 1;
      const group = (legend, body) => `<fieldset class="form-group"><legend>${legend}</legend><div class="form-grid">${body}</div></fieldset>`;
      return form(dialog, dialog.id ? '일정 수정' : '새 일정',
        group('기본 정보', field('일정 제목', input('title', event.title, 'required maxlength="80"'), true)
          + field('장소', input('place', event.place, 'required maxlength="100"'), true)
          + field('일정 종류', `<select name="kind">${Object.entries(kindLabels).map(([value, label]) => option(value, label, event.kind ?? 'regular')).join('')}</select>`))
        + group('날짜와 시간', field('날짜', input('date', event.date || today, 'type="date" required'), true)
          + field('시작 시간', input('time', event.time, 'type="time" required'), 'pair')
          + field('종료 시간', input('endTime', event.endTime, 'type="time" required'), 'pair'))
        + group('공개 설정', field('안내 메모 (선택)', `<textarea name="notes" rows="3" maxlength="500" placeholder="준비물이나 안내를 적어 주세요">${e(event.notes || '')}</textarea>`, true))
        // 옵션 묶음 (the live eventForm, 환씨 결정 2026-12-11, FLOW.md 21): 참석 투표 and 출석 체크 side by side, the 투표 설정
        // (참석 선택지, 마감, 정원, 식사) under them, hidden and not sent with 참석 투표 off (platform/form-pickers.js).
        + `<fieldset class="form-group"><legend>옵션</legend><div class="option-checks">${check('voteEnabled', '참석 투표', on).replace(' form-field-full', '')}${check('attendanceEnabled', '출석 체크', event.attendanceEnabled !== false).replace(' form-field-full', '')}</div>
          <small class="form-note aux-note vote-off-note"${on ? ' hidden' : ''}>참석 투표를 켜면 방식·마감·정원·식사를 정해요. 공개하면 바로 투표가 열려요.</small>
          <fieldset class="vote-settings" data-vote-settings${on ? '' : ' disabled hidden'}><legend class="sr-only">투표 설정</legend><div class="form-grid">
          ${window.clubMemberLabel.voteOptionsEditor(options, {escape: e, answered, x: icon('x', 18), none: window.clubMemberLabel.noneLabel(event)})}
          ${window.clubMemberLabel.deadlinePicker(dialog.id ? window.clubMemberLabel.deadlinePresetOf(event.date, event.time, `${event.deadline}T${event.deadlineTime}`) : '1440',
            `${event.deadline || today}T${event.deadlineTime}`,
            field('투표 마감일', input('deadline', event.deadline || today, 'type="date" required'), 'pair')
            + field('투표 마감 시간', input('deadlineTime', event.deadlineTime, 'type="time" required'), 'pair'))}
          ${window.clubMemberLabel.capacityStepper({value: event.capacity ?? state.defaultCapacity ?? 20, none: event.capacity == null, help: '정원이 차면 대기로 등록돼요.', waiting: dialog.id && event.capacity ? counts(event).waiting : 0})}</div>
          ${check('mealVote', '식사 여부도 묻기', Boolean(event.mealVote)).replace(' form-field-full', '')}</fieldset></fieldset>`);
    }

    // A member's page (#members/:id), as the live memberDetailScreen: what the club keeps in order first, the form only
    // after 수정 (사용자 요청 2026-11-29). Name and 운영진 pill, 나이 · 급수 · 소속 · 활동 중지, 전화번호 (a tap calls),
    // 생년월일, 성별, 메모, then 수정 and 비밀번호 초기화, and 회원 삭제 last.
    function memberDetail(id, state) {
      const member = state.members.find(item => item.id === id);
      const facts = [...memberFacts(member, Number(today.slice(0, 4))), member.status === 'active' ? '' : '활동 중지'].filter(Boolean);
      const birthday = /^\d{6}$/.test(member.birthday ?? '')
        ? `${member.birthYear ?? `'${member.birthday.slice(0, 2)}`}년 ${Number(member.birthday.slice(2, 4))}월 ${Number(member.birthday.slice(4, 6))}일` : '';
      const info = [
        ['전화번호', member.phone ? `<a class="member-phone" href="tel:${e(member.phone.replace(/[^\d+]/g, ''))}">${e(member.phone)}</a>` : ''],
        ['생년월일', e(birthday)], ['성별', genderChoices().find(([value]) => value === member.gender)?.[1] ?? ''], ['메모', e(member.notes ?? '')],
      ].filter(([, value]) => value);
      return `<a class="member-back" href="#members" data-route="members">회원 관리</a>
        <h1 tabindex="-1" class="member-page-title"><span class="name-row">${e(member.name)}${member.role === '운영진' ? '<span class="role-pill">운영진</span>' : ''}</span></h1>
        ${facts.length ? `<p class="member-person-facts">${e(facts.join(' · '))}</p>` : ''}
        ${info.length ? `<dl class="member-info">${info.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>` : ''}
        <div class="form-actions member-detail-actions"><button class="btn btn-primary" type="button" data-action="edit-member-form" data-id="${e(member.id)}" aria-label="${e(member.name)} 정보 수정">수정</button><button class="btn btn-secondary" type="button" data-action="reset-member" data-id="${e(member.id)}" aria-label="${e(member.name)} 비밀번호 초기화"${member.status === 'active' ? '' : ' disabled'}>비밀번호 초기화</button></div>`
        // 회원 삭제 (the live memberDelete): not for someone with the 운영 역할.
        + (member.role !== '운영진' ? `<section class="member-access" aria-labelledby="member-delete-title"><h3 id="member-delete-title">회원 삭제</h3>
          <button class="btn btn-secondary btn-small" type="button" data-action="delete-member" data-id="${e(member.id)}" aria-label="${e(member.name)} 회원 삭제">회원 삭제</button></section>` : '');
    }

    // 회원 추가 (#members/new) or 정보 수정 (#members/:id/edit), as the live memberScreen: the form alone with 저장, back to
    // the member's page or to 회원 관리; 역할 and 상태 as dropdowns.
    function memberPage(id, state) {
      const found = state.members.find(member => member.id === id);
      const member = found || {role: '회원', status: 'active'};
      return `${found ? `<a class="member-back" href="#members/${e(found.id)}" data-route="members/${e(found.id)}">${e(found.name)}</a>` : '<a class="member-back" href="#members" data-route="members">회원 관리</a>'}
        <h1 tabindex="-1" class="member-page-title">${found ? '정보 수정' : '회원 추가'}</h1>
        <form data-form="member"${found ? ` data-id="${e(found.id)}"` : ''}><div class="form-grid">`
        + field('이름', input('name', member.name, 'required maxlength="40"'), true)
        // 전화번호 (the live memberForm): organisers only, kept as digits with dashes.
        + field('전화번호', input('phone', member.phone ?? '', 'type="tel" inputmode="tel" maxlength="20" autocomplete="off" placeholder="010-1234-5678"'), true)
        + field('역할', `<select name="role">${['회원', '운영진'].map(role => option(role, role, member.role)).join('')}</select>`)
        + field('상태', `<select name="status">${option('active', '활동 중', member.status)}${option('inactive', '활동 중지', member.status)}</select>`)
        + field('가입일', input('joined', member.joined || today, 'type="date" required'), true)
        // 성별: 남성 and 여성 buttons only (the live genderPick).
        + `<fieldset class="form-field gender-pick"><legend>성별</legend><div>${genderChoices().map(([value, label]) =>
          `<label><input type="radio" name="gender" value="${value}"${member.gender === value ? ' checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>`
        + field('급수', `<select name="grade">${gradeChoices().map(([value, label]) => option(value, label, member.grade ?? '')).join('')}</select>`)
        + field('소속', input('affiliation', member.affiliation ?? '', 'maxlength="40" autocomplete="off"'))
        // 생년월일 6자리 in place of 출생연도: the age comes from it, and 비밀번호 초기화 goes back to it.
        + field('생년월일 6자리', input('birthday', member.birthday ?? '', 'inputmode="numeric" pattern="[0-9]{6}([0-9]{2})?" maxlength="8" autocomplete="off"'))
        + field('메모 (운영진만 볼 수 있어요)', `<textarea name="notes" rows="3" maxlength="500">${e(member.notes || '')}</textarea>`, true)
        + `</div><div class="form-actions"><button class="btn btn-primary" type="submit">저장</button></div></form>`;
    }

    // 회원 삭제's second ask (the live delete-member).
    function deleteDialog(dialog, state) {
      const member = state.members.find(item => item.id === dialog.id);
      if (!member) return '';
      return confirm('회원 삭제', `${e(member.name)}님을 삭제할까요?`, '투표·출석·줄서기 인정 기록이 모두 지워지고 되돌릴 수 없어요. 기록을 남기려면 활동 중지로 두세요.', '',
        action('삭제', 'confirm-delete-member', member.id, { tone: 'primary' }));
    }

    function noticeDialog(dialog, state) {
      const notice = state.notices.find(notice => notice.id === dialog.id) || dialog.draft || {};
      return form(dialog, dialog.id ? '공지 수정' : '새 공지',
        field('제목', input('title', notice.title, 'required maxlength="100"'), true)
        + field('내용', `<textarea name="body" rows="6" required maxlength="2000">${e(notice.body || '')}</textarea>`, true),
        dialog.id ? '저장' : '공지 올리기');
    }

    function repeatDialog(dialog, state) {
      const rule = state.repeat;
      return form(dialog, '반복 일정 설정',
        check('enabled', '반복 설정 사용', rule.enabled)
        + field('일정 이름', input('title', rule.title, 'required maxlength="80"'), true)
        + field('반복 요일', `<select name="weekday">${weekdays.map((day, index) => option(index, day, rule.weekday)).join('')}</select>`)
        + field('투표 마감 (며칠 전)', input('deadlineDays', rule.deadlineDays, 'inputmode="numeric" pattern="[0-9]*" maxlength="1" min="0" max="6" autocomplete="off" required'))
        + field('시작 시간', input('time', rule.time, 'type="time" required'), 'pair')
        + field('종료 시간', input('endTime', rule.endTime, 'type="time" required'), 'pair')
        + slotFields(rule)
        + field('투표 마감 시간', input('deadlineTime', rule.deadlineTime, 'type="time" required'))
        + field('장소', input('place', rule.place, 'required maxlength="100"'), true)
        // 기본 신청 정원 (환씨 결정 2026-12-10, FLOW.md 19): the live 모임 규칙's, in the demo's club settings.
        + window.clubMemberLabel.capacityStepper({name: 'defaultCapacity', label: '기본 신청 정원', value: state.defaultCapacity ?? 20, none: state.defaultCapacity == null, help: '새 일정을 만들 때 이 숫자로 시작해요.'}));
    }

    function voteDialog(dialog, state) {
      const event = state.events.find(event => event.id === dialog.id);
      if (!event) return '';
      const members = event.roster.map(id => state.members.find(member => member.id === id)).filter(Boolean);
      return form(dialog, '예시 응답 조정',
        `<p class="form-note aux-note form-field-full">회원의 응답을 정정합니다. 저장하면 기존 응답 한 건이 갱신됩니다.</p>`
        + field('멤버', `<select name="member" required><option value="">선택하세요</option>${members.map(member => option(member.id, member.name, dialog.kind ?? '')).join('')}</select>`, true)
        + field('응답', `<select name="vote" required><option value="">선택하세요</option>${voteSlots(event).map(slot => option(slot, optionLabel(event, slot), '')).join('')}</select>`, true)
        + (event.mealVote ? check('lunch', '식사 함께해요', false) : ''),
        '응답 저장');
    }

    // 게스트 등록·수정 (the live guestForm, on the demo's guest record: 도착 and 비용 as checks).
    function guestDialog(dialog, state) {
      const event = state.events.find(item => item.id === dialog.id);
      if (!event || event.finalized) return '';
      const guest = event.guests.find(item => item.id === dialog.kind) ?? {};
      const pay = window.clubMemberLabel.guestPayOf(guest);
      const inviter = guest.invitedMember && state.members.find(member => member.id === guest.invitedMember)?.name;
      return form(dialog, guest.id ? '게스트 수정' : '게스트 등록',
        (guest.id ? `<input type="hidden" name="guest" value="${e(guest.id)}">` : '')
        + field('이름', input('guestName', guest.name ?? '', 'required maxlength="40" placeholder="게스트 이름"'), true)
        // 50대 사용자 점검 2026-12-09 (the live guestForm): 급수 as the members' choice, and who asked for a member's guest.
        + field('급수 (선택)', `<select name="level">${window.clubMemberLabel.guestLevelChoices(guest.level ?? '').map(([value, label]) => option(value, label, guest.level ?? '')).join('')}</select>`)
        + (inviter ? `<div class="form-field guest-inviter"><span>초대한 회원</span><p>${e(window.clubMemberLabel.guestInviter(inviter))}</p></div>` : '')
        + (guest.status === 'pending' ? check('confirm', '신청을 확정해요', false) : '')
        + (event.date <= today ? check('arrived', '도착을 확인했어요', guest.arrived) : '')
        // 정산 개편 (FLOW.md 23, the live guestForm): 성별 (선택) and 게스트 비용 as one choice — 미납·계좌이체·콕 3개.
        + field('성별 (선택)', `<select name="gender">${window.clubMemberLabel.guestGenderChoices().map(([value, label]) => option(value, label, guest.gender ?? '')).join('')}</select>`)
        + field('게스트 비용', `<select name="pay">${window.clubMemberLabel.guestPayChoices.map(([value, label]) => option(value, label, pay)).join('')}</select>`)
        + '<p class="form-note aux-note form-field-full">계좌이체는 모임 규칙의 게스트 비용으로 기록해요.</p>', guest.id ? '게스트 저장' : '게스트 등록');
    }

    // 출석 상세 (the live attendanceForm): 줄서기 인정 only (사용자 결정 2026-12-09: no 실제 출석 choice); 직접·대타 check the
    // member in too, 별도 승인 needs no 출석.
    function attendanceDialog(dialog, state) {
      const event = state.events.find(item => item.id === dialog.id);
      const member = state.members.find(item => item.id === dialog.kind);
      if (!event || !member) return '';
      const recognition = event.recognized[member.id] ?? '';
      // A 줄서기 already recorded stays one of the choices (by its label), so saving keeps it (the live attendanceForm).
      const line = ['direct', 'substitute'].includes(recognition) ? [[recognition, lineOf(event, member.id, state)]] : [];
      return form(dialog, `${e(member.name)} 출석 상세`,
        `<input type="hidden" name="member" value="${e(member.id)}">`
        + field('별도 인정', `<select name="recognition">${option('', '해당 없음', recognition)}${[...line, ...Object.entries(recognitionLabels)].map(([value, label]) => option(value, label, recognition)).join('')}</select>`)
        + '<p class="form-note aux-note form-field-full">직접 줄서기와 대타는 출석 줄의 줄서기 버튼에서 기록해요.</p>', '기록 저장');
    }

    // 줄서기 창 (FLOW.md 23, member-label.mjs lineForm as the live app): 직접 줄서기 or 대타, and whose turn from this event's
    // members first, then the rest of the club.
    function lineDialog(dialog, state) {
      const event = state.events.find(item => item.id === dialog.id);
      const member = state.members.find(item => item.id === dialog.kind);
      if (!event || !member) return '';
      const byName = (a, b) => a.name.localeCompare(b.name, 'ko');
      const active = state.members.filter(item => item.status === 'active');
      const people = [...active.filter(item => event.roster.includes(item.id)).map(item => ({id: item.id, name: item.name, inEvent: true})).sort(byName),
        ...active.filter(item => !event.roster.includes(item.id)).map(item => ({id: item.id, name: item.name, inEvent: false})).sort(byName)];
      const substitute = state.members.find(item => item.id === event.substituteFor?.[member.id]);
      const person = {id: member.id, recognition: event.recognized[member.id], substituteFor: substitute ? {id: substitute.id, name: substitute.name} : null};
      return `<header class="dialog-head"><h2 id="dialog-title">${e(member.name)} 줄서기</h2><button class="icon-btn" type="button" data-action="close-dialog" aria-label="닫기">${icon('x')}</button></header>
        <div class="dialog-body" data-event="${e(event.id)}">${window.clubMemberLabel.lineForm(person, people, e)}</div>`;
    }

    // 메뉴 창 (일정·공지·회원 메뉴, 회원 필터): the title at the left and the rows; ×, the backdrop and Esc close them.
    function menuDialog(title, body) {
      return `<header class="dialog-head"><h2 id="dialog-title">${title}</h2><button class="icon-btn" type="button" data-action="close-dialog" aria-label="닫기">${icon('x')}</button></header>
        <div class="dialog-body">${body}</div>`;
    }

    // 확인 창 (the live confirmBody, 사용자 결정 2026-12-09): the title for readers only, × alone; the big question, its grey
    // explanation, a 보조 글 note and the one full-width button. ×, the backdrop and Esc close it.
    function confirm(title, question, text, note, button) {
      return `<header class="dialog-head"><h2 id="dialog-title">${title}</h2><button class="icon-btn" type="button" data-action="close-dialog" aria-label="닫기">${icon('x')}</button></header>
        <div class="dialog-body"><div class="confirm"><p class="dialog-hero-title">${question}</p>${text ? `<p class="confirm-text">${text}</p>` : ''}${note ? `<p class="aux-note">${note}</p>` : ''}${button}</div></div>`;
    }

    function pinDialog(dialog, state) {
      const notice = dialog.kind === 'notice';
      const list = notice ? state.notices : state.events;
      const oldest = list.filter(item => item.pinnedAt && !item.finalized && !item.cancelled).sort((a, b) => a.pinnedAt - b.pinnedAt)[0];
      if (!oldest) return '';
      return confirm('상단 고정', '바꿔서 고정할까요?', `"${e(oldest.title)}"의 고정이 풀려요. 상단 고정은 3개까지예요.`, '',
        action('바꿔서 고정하기', 'confirm-pin', dialog.id, { tone: 'primary', extra: `data-kind="${notice ? 'notice' : 'event'}"` }));
    }

    // 비밀번호 재설정's second ask (the live reset-member): back to the member's birthday.
    function resetDialog(dialog, state) {
      const member = state.members.find(item => item.id === dialog.id);
      if (!member || member.status !== 'active') return '';
      return confirm('비밀번호 초기화', `${e(member.name)}님의 비밀번호를 초기화할까요?`, '비밀번호가 생년월일 6자리로 돌아가요.', '',
        action('초기화', 'confirm-reset-member', member.id, { tone: 'primary' }));
    }

    // 체험 처음부터 다시 (the menu's, 환씨 결정 2026-12-11): this browser's saved demo goes and the page starts from the examples.
    function demoResetDialog() {
      return confirm('체험 처음부터 다시', '체험을 처음부터 다시 할까요?', '이 브라우저에서 바꾼 일정·응답·회원·공지가 모두 지워지고 처음 예시로 돌아가요.', '',
        action('처음부터 다시', 'confirm-demo-reset', '', { tone: 'primary' }));
    }

    function cancelDialog(dialog, state) {
      const event = state.events.find(item => item.id === dialog.id);
      if (!event) return '';
      return confirm('일정 취소', '일정을 취소할까요?', `"${e(event.title)}" 투표가 닫혀요. 받은 응답은 남고, 취소 풀기로 되돌릴 수 있어요.`,
        '취소 사유는 일정 수정의 공개 안내에 적으면 회원에게 보여요.', action('일정 취소하기', 'confirm-cancel-event', event.id, { tone: 'primary' }));
    }

    // 회차 메뉴 / 공지 메뉴 (더보기, the live eventMenu / noticeMenu): the rarely used buttons of one event or notice, with
    // the same rules as where they were before.
    function actionsDialog(dialog, state) {
      const buttons = [];
      if (dialog.kind === 'member-filter') {
        const current = dialog.ui?.memberFilter?.[dialog.id] ?? '';
        const choices = [['', '전체'], ...memberFilterChoices(state, dialog.id)];
        return menuDialog(filterKinds[dialog.id], `<div class="menu-actions action-menu">${choices.map(([value, label]) =>
          `<button type="button" class="btn btn-secondary" data-action="set-member-filter" data-id="${dialog.id}:${e(value)}" aria-pressed="${value === current}">${e(label)}</button>`).join('')}</div>`, '');
      }
      if (dialog.kind === 'member') {
        const member = state.members.find(item => item.id === dialog.id);
        if (!member) return '';
        const active = member.status === 'active';
        buttons.push(action('회원 정보', 'open-member', member.id),
          action(member.role === '운영진' ? '운영 권한 끄기' : '운영 권한 켜기', 'toggle-member-role', member.id));
        if (active) buttons.push(action('비밀번호 초기화', 'reset-member', member.id));
        buttons.push(action(active ? '활동 중지' : '활동으로 되돌리기', 'toggle-member-active', member.id, {tone: 'text'}));
        return menuDialog(e(member.name), `<div class="menu-actions action-menu">${buttons.join('')}</div>`, '');
      }
      if (dialog.kind === 'notice') {
        const notice = state.notices.find(item => item.id === dialog.id);
        if (!notice) return '';
        // 링크 복사 · 상단 고정 · 공지 수정 first (the live noticeMenu), then this demo's 텍스트 복사 and 카톡 미리보기, 보관
        // last; a notice in 보관 has 다시 공개 and 공지 수정 only.
        if (notice.archived) buttons.push(action('다시 공개', 'restore-notice', notice.id), action('공지 수정', 'open-notice', notice.id));
        else buttons.push(action('링크 복사', 'copy-link', notice.id, {extra: 'data-kind="notice"'}),
          action(notice.pinnedAt ? '상단 고정 풀기' : '상단 고정', 'toggle-pin', notice.id, {extra: 'data-kind="notice"'}),
          action('공지 수정', 'open-notice', notice.id),
          action('텍스트 복사', 'copy-notice', notice.id),
          action('카톡 미리보기', 'open-share', notice.id, {extra: 'data-kind="notice"'}),
          action('보관', 'archive-notice', notice.id, {tone: 'text'}));
      } else {
        const event = state.events.find(item => item.id === dialog.id);
        if (!event) return '';
        const open = !event.finalized && !event.cancelled;
        // 투표 링크 복사 first (the live eventMenu, 사용자 결정 2026-12-09: as 링크 복사 heads the 공지 메뉴), then 상단 고정
        // and 일정 수정. The demo has no 공개 step, so it is always there.
        buttons.push(action('투표 링크 복사', 'copy-link', event.id, {extra: 'data-kind="vote"'}));
        if (open) buttons.push(action(event.pinnedAt ? '상단 고정 풀기' : '상단 고정', 'toggle-pin', event.id, {extra: 'data-kind="event"'}));
        buttons.push(action('일정 수정', 'open-event', event.id), action('공지 초안 만들기', 'open-event-notice', event.id));
        // 투표 마감 and 투표 다시 열기 (the live eventMenu, FLOW.md 21): a vote opens with the event, so only these two.
        if (open && event.voteEnabled !== false && !deadlinePassed(event)) buttons.push(action(event.pollOpen ? '투표 마감' : '투표 다시 열기', 'toggle-poll', event.id));
        if (!event.finalized && event.roster.length) buttons.push(action('응답 조정', 'open-vote', event.id));
        buttons.push(action('카톡 미리보기', 'open-share', event.id, {extra: 'data-kind="vote"'}));
        if (!event.cancelled) buttons.push(action('변경 안내 복사', 'copy-event-update', event.id));
        if (open) buttons.push(action('일정 취소', 'cancel-event', event.id, {tone: 'text'}));
      }
      return menuDialog(dialog.kind === 'notice' ? '공지 메뉴' : '일정 메뉴', `<div class="menu-actions action-menu">${buttons.join('')}</div>`, '');
    }

    return {eventList, calendarBody, eventDetail, notices, members, memberDetail, memberPage, deleteDialog, statistics, repeat, eventDialog, noticeDialog, repeatDialog, voteDialog, attendanceDialog, lineDialog, guestDialog, pinDialog, cancelDialog, demoResetDialog,
      resetDialog, actionsDialog, rosterDialog, statusDialog};
  }

  window.clubScreens = {
    // The 달력 dialog for the 운영 일정 (app.js showCalendar).
    calendarBody(state, helpers) { return makeView(helpers).calendarBody(state); },
    // The members' 회원 탭 (share.js renderMember): the same list as 회원 관리, read only.
    peopleScreen(state, ui, helpers, people) {
      return `<div class="plain-page">${makeView(helpers).members(state, ui, people)}</div>`;
    },
    renderScreen(route, state, ui, helpers) {
      const view = makeView(helpers);
      const content = {
        events: () => view.eventList(state),
        event: () => view.eventDetail(route, state),
        notices: () => view.notices(state),
        // An address naming no member opens the list, as the live loadMember does.
        members: () => route.id === 'new' || (route.tab === 'edit' && state.members.some(member => member.id === route.id)) ? view.memberPage(route.id, state)
          : state.members.some(member => member.id === route.id) ? view.memberDetail(route.id, state) : view.members(state, ui),
        stats: () => view.statistics(state, ui),
        repeat: () => view.repeat(state)
      }[route.page]?.();
      // Every screen is a single column, as the 운영 홈 (styles.css .event-page, .plain-page).
      const css = { events: 'event-page', event: 'event-page event-detail' }[route.page] ?? 'plain-page';
      return content ? `<div class="${css}">${content}</div>` : '';
    },
    renderDialog(dialog, state, helpers) {
      const view = makeView(helpers);
      const render = {
        event: view.eventDialog,
        notice: view.noticeDialog,
        repeat: view.repeatDialog,
        vote: view.voteDialog,
        attendance: view.attendanceDialog,
        line: view.lineDialog,
        guest: view.guestDialog,
        pin: view.pinDialog,
        cancel: view.cancelDialog,
        'demo-reset': view.demoResetDialog,
        reset: view.resetDialog,
        'delete-member': view.deleteDialog,
        actions: view.actionsDialog,
        roster: view.rosterDialog,
        status: view.statusDialog
      }[dialog.type];
      return render ? render(dialog, state) : '';
    }
  };
})();
