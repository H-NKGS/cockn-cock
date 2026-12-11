(function () {
  'use strict';

  function content(kind, id, state) {
    // A notice in 보관 is off the member view and its link, as the live published = 0.
    return (kind === 'vote' ? state.events : state.notices.filter(item => !item.archived)).find(item => item.id === id);
  }

  function summary(kind, item, helpers) {
    if (kind === 'vote') return `${helpers.dateLabel(item.date)} ${item.time}`;
    return item.body.replace(/\s+/g, ' ').trim();
  }

  function mark(helpers) {
    return `<img class="share-brand-mark" width="34" height="34" src="${helpers.escape(helpers.brandAsset ?? 'assets/shuttlecock-icon-96.png')}" alt="">`;
  }

  function decoration() {
    return '<div class="share-art-decoration" aria-hidden="true"><span></span><span></span><span></span></div>';
  }

  function art(kind, item, helpers) {
    const isVote = kind === 'vote';
    const label = isVote ? '참석 투표' : '새 공지';
    const detail = summary(kind, item, helpers);

    return `
      <div class="share-art share-art--${kind}" data-share-image="${kind}" aria-hidden="true">
        <div class="share-art-content">
          <span class="share-art-brand">${mark(helpers)} 썬콕19</span>
          <span class="share-art-label">${label}</span>
          <strong class="share-art-title">${helpers.escape(item.title)}</strong>
          <span class="share-art-detail">${helpers.escape(detail)}</span>
        </div>
        ${decoration()}
      </div>`;
  }

  function linkFor(kind, item) {
    const example = window.clubPublishedShares?.[kind];
    if (!item.cancelled && !item.capacity && example?.href.startsWith('https://') &&
        Object.entries(example.fields).every(([field, value]) => JSON.stringify(item[field]) === JSON.stringify(value))) {
      return { href: example.href, published: true };
    }

    const link = new URL(window.location.href);
    link.hash = `public-${kind}/${item.id}`;
    return { href: link.href, published: false };
  }

  function renderShare(dialog, state, helpers) {
    const { kind, id } = dialog;
    const item = content(kind, id, state);
    if (!item) return '';

    const isVote = kind === 'vote';
    const title = isVote ? '참석 투표 공유' : '공지 공유';
    // 카톡 미리보기 (the live shareSummary, FLOW.md 17): the 참석 선택지 and 불참 the vote asks, or 일정 안내 without a vote.
    const choices = item.voteEnabled === false ? '일정 안내'
      : `${[...window.clubMemberLabel.voteOptions(item).map(option => option.label), '불참'].join('·')} 투표`;
    const description = isVote
      ? `${summary(kind, item, helpers)} · ${item.place} · ${choices}`
      : summary(kind, item, helpers);
    const publicRoute = `public-${kind}/${id}`;
    const link = linkFor(kind, item);
    const linkLabel = link.published ? '카카오톡 공유용 예시 링크' : '이 브라우저 미리보기 링크';
    const linkNote = link.published
      ? '카카오톡에 붙여 넣으면 고정된 예시가 열려요. 편집 내용과 투표 응답은 이 브라우저에만 저장돼요.'
      : '이 링크로는 이 브라우저에 저장된 내용을 확인할 수 있어요. 다른 사람에게 편집 내용이나 카카오톡 미리보기가 전달되지 않아요.';

    return `
      <div class="share-dialog-content">
        <div class="share-dialog-head">
          <h2 id="dialog-title">${title}</h2>
          <button type="button" class="share-close" data-action="close-dialog" aria-label="닫기">&times;</button>
        </div>
        <div class="share-chat">
          <div class="share-chat-head">
            <strong>카카오톡 미리보기</strong>
            <span>예시</span>
          </div>
          <div class="share-chat-thread">
            ${mark(helpers)}
            <div class="share-chat-message">
              ${art(kind, item, helpers)}
              <div class="share-chat-caption">
                <strong>${helpers.escape(item.title)}</strong>
                <span>${helpers.escape(description)}</span>
                <small>썬콕19 일요모임</small>
              </div>
            </div>
          </div>
        </div>
        <label class="share-link-field">
          <span>${linkLabel}</span>
          <input id="share-link" type="text" value="${helpers.escape(link.href)}" readonly>
        </label>
        <div class="share-dialog-actions">
          <button type="button" class="share-button share-button--primary" data-action="copy-share"${link.published ? ' data-published-link' : ''}>링크 복사</button>
          <button type="button" class="share-button share-button--secondary" data-route="${helpers.escape(publicRoute)}">받는 화면 보기</button>
        </div>
        <p class="share-feedback" role="status"></p>
        <p class="share-preview-note aux-note">${linkNote}</p>
      </div>`;
  }

  // Whether the form below is drawn (the live memberVoteScreen's canVote && eligible && signedIn): then the counts sit
  // in its answer rows and the head says how many answered; otherwise countsBlock draws them.
  function answering(event, state, helpers) {
    return !event.cancelled && event.pollOpen && !event.finalized
      && !(helpers.deadlinePassed ? helpers.deadlinePassed(event) : event.deadline < helpers.today)
      && event.roster.some(id => state.members.some(member => member.id === id));
  }

  // One full-width answer row, as the live choiceRow (카카오톡 투표 화면, 사용자 요청 2026-11-29): with counts, a bar of
  // that answer's share and "2명" (투표·공지 화면 규칙 2026-12-09: no percent, no outlined top answer).
  function choiceRow(type, name, value, checked, label, n, total, escape) {
    const bar = total ? `<svg class="choice-bar" viewBox="0 0 ${total} 1" preserveAspectRatio="none" aria-hidden="true"><rect width="${n}" height="1"/></svg>` : '';
    return `<label class="public-choice"><input type="${type}" name="${name}"${value ? ` value="${value}"` : ''}${checked ? ' checked' : ''}${type === 'radio' ? ' required' : ''}><span>${bar}<i class="choice-mark" aria-hidden="true"></i><b>${escape(label)}</b>${total ? `<small>${n}명</small>` : ''}</span></label>`;
  }

  // status: the 마감 한 줄 (the live voteResponse), under the buttons or, with no form, at the foot.
  function voteForm(event, state, helpers, status = '') {
    const foot = status ? `<div class="vote-foot">${status}</div>` : '';
    // 일정 취소 (FLOW.md 10), as the live memberVoteScreen: no form, and the notes above say why.
    if (event.cancelled) {
      return `<p class="public-status"><strong>이 일정은 취소됐어요.</strong>${event.notes ? '위 안내를 확인해 주세요.' : ''}</p>${foot}`;
    }
    if (!event.pollOpen || event.finalized || (helpers.deadlinePassed ? helpers.deadlinePassed(event) : event.deadline < helpers.today)) {
      return `<p class="public-status">현재는 참석 투표를 받고 있지 않아요.</p>${foot}`;
    }

    const names = event.roster.map(id => state.members.find(member => member.id === id)).filter(Boolean);
    if (!names.length) return `<p class="public-status">이 일정에 투표할 멤버가 아직 없습니다.</p>${foot}`;

    const receipt = helpers.publicReceipts?.[event.id];
    const receiptMember = receipt && names.find(member => member.id === receipt.member);
    const {escape} = helpers;
    // 참석 선택지 and 불참 (the live choiceFields; FLOW.md 17).
    const {voteSlots, optionLabel, comingCount} = window.clubMemberLabel;
    const slots = voteSlots(event).map(slot => [slot, optionLabel(event, slot)]);
    const ownVote = receiptMember ? event.votes[receiptMember.id] : null;
    const ownLunch = Boolean(event.mealVote && receiptMember && event.lunch[receiptMember.id]);
    const waiting = receiptMember && window.clubModel.waitingPosition(event, receiptMember.id);
    const counts = window.clubModel.counts(event);
    const total = comingCount(counts) + counts.no;
    // The checked row says one's own answer (2026-12-09: no "○○님의 … 응답입니다" line); only 대기 n번 or 참석 확정 under
    // a 정원 stays, as the live voteResponse.
    const said = waiting ? `대기 ${waiting}번` : event.capacity && ownVote && ownVote !== 'no' ? '참석 확정' : '';
    // 게스트 신청 (the live voteResponse): under 식사 함께해요 (or the answers) once the visitor's own answer is 참석.
    const coming = Boolean(receiptMember && ownVote && ownVote !== 'no');

    // After the visitor's own answer the form shows the result, locked; 다시 투표하기 opens it (the live voteResponse).
    return `
      <form class="public-form vote-form" data-form="public-vote" data-id="${helpers.escape(event.id)}" data-mode="${receiptMember ? 'result' : 'edit'}">
        ${receiptMember ? `${said ? `<p class="public-receipt" role="status"><strong>${said}</strong></p>` : ''}
          <input name="member" type="hidden" value="${escape(receiptMember.id)}">` : `
          <label class="public-field">
            <span>회원</span>
            <select name="member" required>
              <option value="" selected disabled>회원 선택</option>
              ${names.map(member => `<option value="${escape(member.id)}">${escape(member.name)}</option>`).join('')}
            </select>
          </label>
          <label class="public-field">
            <span>체험 번호</span>
            <input name="demoPin" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" aria-describedby="demo-pin-help" required>
          </label>`}
        ${receiptMember ? '' : '<p class="public-form-note" id="demo-pin-help">체험 번호는 190019예요.</p>'}
        ${event.capacity ? '<p class="public-form-note">정원이 차면 참석 응답은 대기로 등록돼요. 자리가 나면 순서대로 확정돼요.</p>' : ''}
        <fieldset class="vote-lock"${receiptMember ? ' disabled' : ''}>
          <fieldset class="public-choices">
            <legend class="sr-only">참석</legend>
            <div class="public-choice-list">
              ${slots.map(([key, label]) => choiceRow('radio', 'vote', key, ownVote === key, label, counts[key], total, escape)).join('')}
            </div>
          </fieldset>
          ${event.mealVote ? `<div class="public-choice-list">${choiceRow('checkbox', 'lunch', '', ownLunch, '식사 함께해요', counts.lunch, total, escape)}</div>` : ''}
        </fieldset>
        ${coming ? window.clubMemberLabel.guestSection(event.id, ownGuests(event, receiptMember.id), state.guestFee, escape) : ''}
        <div class="vote-bar"><button class="share-button vote-submit" type="submit">투표하기</button>
        ${receiptMember ? '<button class="share-button vote-again" type="button" data-action="revote">다시 투표하기</button>' : ''}${status}</div>
        ${receiptMember ? `<button class="vote-cancel" type="button" data-action="cancel-public-vote" data-id="${escape(event.id)}">응답 취소</button>` : ''}
      </form>
      ${coming ? `<form id="vote-guest-form-${escape(event.id)}" data-form="vote-guest" data-id="${escape(event.id)}" hidden></form>` : ''}`;
  }

  // 게스트 신청 (FLOW.md 14), as the live vote screen: the guests this member asked for, not taken back. A guest the
  // organisers added in the 체험 has no state of its own: 도착 once arrived (any guest), else 확정.
  function ownGuests(event, memberId) {
    return (event.guests ?? []).filter(guest => guest.invitedMember === memberId && guest.status !== 'cancelled')
      .map(guest => ({id: guest.id, name: guest.name, level: guest.level ?? '', status: guest.arrived ? 'arrived' : guest.status ?? 'confirmed'}));
  }

  // How many guests come (every state but 취소), for the vote card's 마감 한 줄 and 투표 현황.
  function guestCount(event) {
    return (event.guests ?? []).filter(guest => guest.status !== 'cancelled').length;
  }

  // 응답 현황, as the live countsBlock (worker/public/views.mjs) draws it: counts on the event's roster, never names.
  function countsBlock(event, escape) {
    const counts = window.clubModel.counts(event);
    const coming = window.clubMemberLabel.comingCount(counts);
    if (!coming && !counts.lunch && !counts.no && !counts.waiting) return '<div class="member-counts"><p class="member-counts-head"><strong>응답 현황</strong><span>아직 응답이 없어요</span></p></div>';
    const rows = [...window.clubMemberLabel.voteOptions(event).map(option => [window.clubMemberLabel.optionLabel(event, option.key), counts[option.key] ?? 0, 'slot']), ...(event.mealVote ? [['식사 함께', counts.lunch, 'lunch']] : [])];
    return `<div class="member-counts"><p class="member-counts-head"><strong>응답 현황</strong><span>참석 ${coming}명${counts.waiting ? ` · 대기 ${counts.waiting}명` : ''}${counts.no ? ` · 불참 ${counts.no}명` : ''}</span></p>
    <ul>${rows.map(([label, n, tone]) => `<li><span>${escape(label)}</span><strong>${n}명</strong><svg class="member-count-bar" viewBox="0 0 ${Math.max(coming, counts.lunch, 1)} 1" preserveAspectRatio="none" aria-hidden="true"><rect class="member-count-${tone}" width="${n}" height="1"/></svg></li>`).join('')}</ul></div>`;
  }

  // 회원 보기 (ROLES.md 3단계): the live member screens (worker/public/views.mjs) inside the same shell, one centred column
  // of cards. Links are the shell's own routes, so the demo opens them in place.
  function memberPage(content, helpers, back = null) {
    const { escape } = helpers;
    return `<div class="public-share-page member-page">${back ? `<a class="member-back" href="#${escape(back[0])}" data-route="${escape(back[0])}">${back[1]}</a>` : ''}${content}</div>`;
  }

  // 회원 (회원 보기 네 번째 탭, docs/superpowers/plans/2026-11-29-member-roster.md): the organisers' 회원 관리 list read
  // only (screens.js members in people mode, the live peopleScreen) — no memos, birthdays, 활동 중지 members or edit
  // buttons. A row opens that person's 출석 현황 (#member-people/<id>), the same card as 내 기록.
  // The 가상 체험 has no sign-in, so 표은솔 (m5) stands for "me".
  const demoMe = window.clubModel.demoMe;
  function halfOf(day) {
    const year = Number(day.slice(0, 4));
    const later = Number(day.slice(5, 7)) > 6;
    return { year, later, start: `${year}-${later ? '07' : '01'}-01`, end: later ? `${year + 1}-01-01` : `${year}-07-01` };
  }
  function attendedThisHalf(state, member, day) {
    const { start, end } = halfOf(day);
    return state.events.filter(event => event.finalized && event.date >= start && event.date < end && event.attendance?.[member.id] === 'present').length;
  }
  function peopleList(state, helpers, ui) {
    return window.clubScreens.peopleScreen(state, ui, helpers, { me: demoMe, attended: member => attendedThisHalf(state, member, helpers.flowNow.day) });
  }
  // One person's 출석 현황: name (and 운영진), 급수 · 나이, then the 내 기록 card: 콕 수령, each 구간's 줄서기 인정 against the
  // goal, and this half's 출석. Nothing else of theirs (memo, birthday, number) is in it.
  function personPage(id, state, helpers) {
    const { escape, flowNow } = helpers;
    const member = state.members.find(person => person.id === id && person.status === 'active');
    if (!member) return null;
    const year = Number(flowNow.day.slice(0, 4));
    const credits = window.clubModel.qualification(state, flowNow.day);
    const row = credits.byMember.find(entry => entry.member.id === id) ?? { first: 0, second: 0, met: false };
    const goal = 3;
    const period = (range, count) => `<div><dt>${escape(range)}</dt><dd>줄서기 인정 ${count}/${goal}회 · <strong>${count >= goal ? '목표 달성' : `${goal - count}회 남음`}</strong></dd></div>`;
    const facts = window.clubMemberLabel.memberFacts(member, year);
    return memberPage(`<h1 tabindex="-1" class="member-page-title"><span class="name-row">${escape(member.name)}${member.id === demoMe ? '<span class="me-pill">내 정보</span>' : ''}${member.role === '운영진' ? '<span class="role-pill">운영진</span>' : ''}</span></h1>
      ${facts.length ? `<p class="member-person-facts">${escape(facts.join(' · '))}</p>` : ''}
      <section class="public-share-card member-list member-record-card" aria-labelledby="person-record"><div class="public-share-content">
        <h2 id="person-record" class="sr-only">${escape(credits.period)} 출석 현황</h2>
        <dl class="public-event-facts"><div><dt>콕 수령</dt><dd><strong>${row.met ? '수령 대상' : '미수령'}</strong></dd></div>
          ${period(credits.ranges[0], row.first)}${period(credits.ranges[1], row.second)}
          <div><dt>출석</dt><dd>이번 반기 ${attendedThisHalf(state, member, flowNow.day)}회</dd></div></dl>
        <p class="public-form-note aux-note">${escape(credits.period)} · 확정된 일정의 기록이에요.</p></div></section>`, helpers, ['member-people', '회원']);
  }

  function renderPublic(route, state, helpers) {
    const kind = route.page === 'public-vote' ? 'vote' : 'notice';
    const item = content(kind, route.id, state);
    const escape = helpers.escape;
    const back = kind === 'vote' ? ['member-events', '일정'] : ['member-notices', '공지'];
    if (!item) {
      return memberPage(`<div class="public-share-card"><div class="public-share-content">
        <h1 tabindex="-1">공유 내용을 찾을 수 없어요</h1><p>모임 운영자에게 링크를 다시 받아 주세요.</p></div></div>`, helpers, back);
    }

    if (kind === 'vote') return memberPage(voteArticle(item, state, helpers), helpers, back);
    return memberPage(`
        <article class="public-share-card">
          <header class="public-story-head share-art--notice">
            <span class="sr-only">모임 공지</span>
            <h1 tabindex="-1">${escape(item.title)}</h1>
            <time datetime="${escape(item.date)}">${escape(helpers.dateLabel(item.date))}</time>
            ${decoration()}
          </header>
          <div class="public-share-content">
            <p class="public-share-body">${escape(item.body)}</p>
          </div>
        </article>`, helpers, back);
  }

  // One vote as in 카카오톡 투표 (the live voteCard): the vote screen, and the 홈's first card (home: an h2 that names the
  // card, TODAY before the label on today's event; 사용자 요청 2026-11-29: the home shows the vote, answered in place).
  function voteArticle(item, state, helpers, home = false) {
    const escape = helpers.escape;
    const voteCounts = window.clubModel.counts(item);
    const open = answering(item, state, helpers);
    // 카카오톡 투표의 머리, as the live voteCard: when, then where. 마감 한 줄 (사용자 결정 2026-12-09) is at the card's foot,
    // under the buttons, and opens 투표 현황 (screens.js statusDialog); the 체험's clock stands at helpers.flowNow.
    const voteHead = `<p class="vote-when">${escape(helpers.dateLabel(item.date))} <span class="nowrap">${escape(item.time)}–${escape(item.endTime)}</span></p>
            <p class="vote-when">${escape(item.place)}</p>`;
    const status = window.clubMemberLabel.voteStatusLine(item.id, voteCounts.yes + voteCounts.no + (voteCounts.waiting ?? 0),
      `${item.deadline}T${item.deadlineTime}`, open, Date.parse(`${helpers.flowNow.minute}:00+09:00`), helpers.icon('chevron-right', 16), escape, 'open-status', guestCount(item));
    const description = item.voteEnabled === false ? `${item.notes ? `<p class="public-share-body">${escape(item.notes)}</p>` : ''}
        <div class="public-form"><p class="public-status">${item.cancelled ? '<strong>이 일정은 취소됐어요.</strong>' : noVoteWords}</p></div>`
      : `${item.notes ? `<p class="public-share-body">${escape(item.notes)}</p>` : ''}
        ${item.capacity ? (() => { const c = window.clubModel.counts(item); return `<p class="public-form-note">정원 ${item.capacity}명 · 확정 ${c.yes}명${c.waiting ? ` · 대기 ${c.waiting}명` : ''}</p>`; })() : ''}
        ${voteForm(item, state, helpers, status)}
        ${open ? '' : countsBlock(item, escape)}`;
    // 취소된 일정 is a state and shows; 참석 투표 names the card for reading programs only (the live voteCard).
    const label = item.cancelled ? '취소된 일정' : '';
    const type = home ? `${item.date === helpers.flowNow.day ? '<span class="today-label">TODAY</span>' : ''}${label}${helpers.pinMark(item)}` : label;
    return `
        <article class="public-share-card vote-card"${home ? ' aria-labelledby="member-next-title"' : ''}>
          <header class="public-story-head share-art--vote">
            ${type ? `<span class="public-share-type">${type}</span>` : ''}<span class="sr-only">참석 투표</span>
            ${home ? `<h2 id="member-next-title">${escape(item.title)}</h2>` : `<h1 tabindex="-1">${escape(item.title)}</h1>`}
            ${voteHead}
            ${decoration()}
          </header>
          <div class="public-share-content">
            ${description}
          </div>
        </article>`;
  }

  // The member's events as the live listPublic gives them: upcoming and not wrapped up. The demo has no sign-in, so
  // every open vote waits for the visitor; one they answered here (publicReceipts) reads 응답 완료.
  function memberEvents(state, helpers, onlyDate = '') {
    const now = helpers.flowNow;
    const listed = state.events.filter(event => onlyDate ? event.date === onlyDate : event.date >= now.day && !event.finalized).map(event => ({
      ...event, canVote: event.pollOpen && !event.cancelled && `${event.deadline}T${event.deadlineTime}` > now.minute,
      deadlineDate: event.deadline, deadline: `${event.deadline}T${event.deadlineTime}`, eligible: true,
      mySlot: helpers.publicReceipts?.[event.id]?.vote ?? null,
      myWaitingPosition: window.clubModel.waitingPosition(event, helpers.publicReceipts?.[event.id]?.member),
    }));
    return window.clubFlow.memberOrder(listed, now);
  }

  // 투표 없는 일정 (the live plainCard, FLOW.md 17).
  const noVoteWords = '투표 없이 진행하는 일정이에요. 출석은 현장에서 운영진이 확인해요.';
  const escapeText = text => String(text).replace(/[&<>"']/g, letter => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[letter]);
  // 투표하기 / 응답 변경 / 일정 확인 and the sentence that explains it (the live memberEventState).
  function eventState(event) {
    if (event.cancelled) return { action: '일정 확인', primary: false, row: '취소됨', note: '이 일정은 취소됐어요.' };
    if (event.voteEnabled === false) return { action: '일정 확인', primary: false, row: '일정 안내', note: noVoteWords };
    if (event.myWaitingPosition) return { action: event.canVote ? '응답 변경' : '일정 확인', primary: false, row: `대기 ${event.myWaitingPosition}번`, note: `내 응답 <strong>대기 ${event.myWaitingPosition}번</strong>` };
    if (event.canVote && event.mySlot) return { action: '응답 변경', primary: false, row: '응답 완료', note: `내 응답 <strong>${escapeText(window.clubMemberLabel.optionName(event, event.mySlot))}</strong>` };
    if (event.canVote) return { action: '투표하기', primary: true, row: '투표하기', note: '' };
    return { action: '일정 확인', primary: false, row: '일정 확인', note: event.pollOpen ? '투표가 마감됐어요.' : '현재는 참석 투표를 받고 있지 않아요.' };
  }

  function memberRoutes(helpers) {
    const { escape, dateLabel } = helpers;
    const link = (kind, id) => `href="#public-${kind}/${escape(id)}" data-route="public-${kind}/${escape(id)}"`;
    // 투표·공지 화면 규칙 (사용자 결정 2026-12-09), as the live memberEventRow: the title, when in the one date shape, a
    // grey line of kind · place · where the member stands · 마감 …, and › alone at the end.
    // 회원 일정 줄의 딱지 (the live memberTag, 환씨 결정 2026-12-10, 자리 2026-12-11): only 마감 임박, 투표 중 and 투표 마감,
    // first on the grey line.
    const tag = event => {
      const box = window.clubFlow.memberBox(event, helpers.flowNow);
      return box ? `<span class="record-tag">${window.clubMemberLabel.stageTag(box)}</span>` : '';
    };
    const eventRow = event => {
      const { row } = eventState(event);
      const stands = ['투표하기', '일정 확인'].includes(row) ? '' : row;
      const facts = [helpers.kindPrefix(event).replace(/ · $/, ''), event.place, stands, event.canVote ? `마감 ${window.clubMemberLabel.whenLabel(event.deadlineDate, event.deadline.slice(11))}` : '']
        .filter(Boolean).map(part => `<span>${escape(part)}</span>`).join('');
      const line = tag(event) + facts;
      return `<li class="member-record" data-date="${escape(event.date)}"><a class="member-record-link" ${link('vote', event.id)}>
        <span><strong>${helpers.pinMark(event)}${escape(event.title)}</strong>${window.clubMemberLabel.eventWhen(event.date, event.time)}${line ? `<span class="member-record-meta member-record-parts"><span>${line}</span></span>` : ''}</span>
        <span class="member-record-arrow" aria-hidden="true">${helpers.icon('chevron-right', 18)}</span></a></li>`;
    };
    const noticeRow = notice => `<li class="member-record"><a class="member-record-link" ${link('notice', notice.id)}>
        <span><strong>${helpers.pinMark(notice)}${escape(notice.title)}</strong><time class="member-record-meta" datetime="${escape(notice.date)}">${escape(dateLabel(notice.date))}</time></span>
        <span class="member-record-arrow" aria-hidden="true">${helpers.icon('chevron-right', 18)}</span></a></li>`;
    const listCard = (id, title, rows, empty, heading = 'h2') => `<section class="public-share-card member-list" aria-labelledby="${id}"><div class="public-share-content">
      <${heading} id="${id}"${heading === 'h1' ? ' tabindex="-1"' : ''}>${title}</${heading}>${rows.length ? `<ul class="member-records">${rows.join('')}</ul>` : `<p class="public-form-note">${empty}</p>`}</div></section>`;
    // No event yet: the big card keeps its place (the live noNextCard).
    const noNextCard = () => `<article class="public-share-card member-next" aria-labelledby="member-next-title">
        <header class="public-story-head share-art--vote">${decoration()}<span class="sr-only">다음 일정</span>
          <h2 id="member-next-title" class="public-title">예정된 일정이 없어요.</h2></header></article>`;
    return { eventRow, noticeRow, listCard, noNextCard };
  }

  const noEvents = '게시된 일정이 없어요. 운영진이 일정을 올리면 여기에 보여요.';
  const pinnedFirst = notices => [...notices].sort((a, b) => (a.pinnedAt ?? Infinity) - (b.pinnedAt ?? Infinity) || b.date.localeCompare(a.date));

  // 회원 보기 routes: #member (홈), #member-events (일정), #member-notices (공지), #member-record (내 기록), and the
  // vote and notice they open (#public-vote/<id>, #public-notice/<id>, also what the 카톡 links lead to).
  function renderMember(route, state, helpers) {
    if (route.page === 'public-vote' || route.page === 'public-notice') return renderPublic(route, state, helpers);
    if (route.page === 'member-people') return (route.id && personPage(route.id, state, helpers)) || peopleList(state, helpers, helpers.ui ?? {});
    const { eventRow, noticeRow, listCard, noNextCard } = memberRoutes(helpers);
    const events = memberEvents(state, helpers);
    // 일정: 계획된 일정 n개 with the 달력 button over the rows, in one card (the live memberEventsScreen).
    if (route.page === 'member-events') {
      const rows = events.map(eventRow);
      return memberPage(`<section class="public-share-card member-list" aria-labelledby="member-events"><div class="public-share-content">
        <h1 id="member-events" class="sr-only" tabindex="-1">일정</h1>
        <div class="calendar-other-dates"><header class="list-tools"><h2 id="calendar-list-title">계획된 일정 ${rows.length}개</h2>${window.clubCalendar.calendarButton(helpers.icon)}</header>${rows.length ? `<ul class="member-records">${rows.join('')}</ul>` : `<p class="public-form-note">${noEvents}</p>`}</div></div></section>`, helpers);
    }
    if (route.page === 'member-notices') {
      return memberPage(listCard('member-notices', '공지', pinnedFirst(state.notices.filter(item => !item.archived)).map(noticeRow), '게시된 공지가 없어요.', 'h1'), helpers);
    }
    // 회원 홈 (FLOW.md 4·5): the big card, 응답할 투표 n개, 이후 일정 and 공지 with the pinned first.
    const [next, ...others] = homeOrder(state, helpers);
    const waiting = others.filter(window.clubFlow.awaitingVote);
    const later = others.filter(event => !window.clubFlow.awaitingVote(event));
    const day = helpers.flowNow.day;
    return memberPage(`<h1 class="sr-only" tabindex="-1">썬콕19 모임 홈</h1>
      ${next?.date === day ? '' : window.clubMemberLabel.todayBox(day, state.events.filter(event => event.date === day && !event.cancelled).length, '<a class="today-more" href="#member-events" data-route="member-events">일정 더 보기</a>')}
      ${next ? voteArticle(state.events.find(event => event.id === next.id), state, helpers, true) : noNextCard()}
      ${waiting.length ? listCard('member-waiting', `응답할 투표 ${waiting.length}개`, waiting.map(eventRow), '') : ''}
      ${later.length ? listCard('member-events', '이후 일정', later.map(eventRow), '') : ''}
      ${listCard('member-notices', '공지', pinnedFirst(state.notices.filter(item => !item.archived)).map(noticeRow), '게시된 공지가 없어요.')}`, helpers);
  }

  // The 홈's events in the member order; a vote just answered on the 홈 keeps the first card until the page changes
  // (app.js ui.homeCard, the live homeVote).
  function homeOrder(state, helpers) {
    const events = memberEvents(state, helpers);
    const kept = events.find(event => event.id === helpers.ui?.homeCard);
    return kept ? [kept, ...events.filter(event => event !== kept)] : events;
  }
  // 운영 홈's first card (the live adminHome, 사용자 요청 2026-11-29): the members' vote card; null with no event.
  function homeVoteCard(state, helpers) {
    const [next] = homeOrder(state, helpers);
    return next ? { id: next.id, date: next.date, html: voteArticle(state.events.find(event => event.id === next.id), state, helpers, true) } : null;
  }

  // The 달력 dialog for 회원 보기 (app.js showCalendar): the month and the chosen date's vote rows.
  function calendarBody(state, helpers) {
    const selected = helpers.selectedCalendarDate();
    const rows = selected ? memberEvents(state, helpers, selected).map(memberRoutes(helpers).eventRow) : [];
    return helpers.calendar(state.events) + window.clubCalendar.calendarDayPanel(selected, rows, {listClass:'member-records',
      done:state.events.filter(event => event.date === selected).every(helpers.eventDone)});
  }

  window.clubShare = { renderPublic, renderMember, renderShare, linkFor, homeVoteCard, calendarBody };
})();
