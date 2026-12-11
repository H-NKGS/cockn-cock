// 일정 흐름 (FLOW.md): each event's stage, worked out from what is saved, and the order the 운영 홈 shows unfinished
// events in. No imports, so worker/flow.test.mjs runs it as it is and the club UI bundles it (worker/prepare.mjs).
//
// now: { day: 'YYYY-MM-DD', minute: 'YYYY-MM-DDTHH:MM' }, both Korean time, as events store date and deadline.

// draft 준비 (not public) · waiting 투표 대기 (public, closed, before the deadline) · voting 투표 중 · closed 투표 마감
// (deadline passed, before the day) · today 당일 · wrapup 마무리 중 (day passed, 마무리 not confirmed) · done 끝 ·
// cancelled 취소 (left the flow, FLOW.md 10).
export function eventStage(event, now) {
  if (event.cancelled) return 'cancelled';
  if (event.settled) return 'done';
  if (event.date < now.day) return 'wrapup';
  if (event.date === now.day) return 'today';
  if (!event.published) return 'draft';
  if (event.deadline <= now.minute) return 'closed';
  return event.open ? 'voting' : 'waiting';
}

// FLOW.md 4장: 상단 고정(고정한 순서) → 오늘 → 마감 24시간 안의 투표 → 마무리 중(오래된 것부터) → 열린 투표 →
// 비공개 준비 → 그 외 예정. Votes within a rank go by deadline, the rest by date and time.
export function flowOrder(events, now) {
  const pinned = events.filter(event => event.pinnedAt && !finished(event, now))
    .sort((a, b) => a.pinnedAt - b.pinnedAt || a.id.localeCompare(b.id));
  return [...pinned, ...urgencyOrder(events.filter(event => !pinned.includes(event)), now)];
}

// 마감 임박: an open vote whose deadline is within 24 hours of now (Korean time, as event.deadline).
export function soonLimit(now) {
  return new Date(Date.parse(now.minute + ':00Z') + 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

function urgencyOrder(events, now) {
  const soon = soonLimit(now);
  const rank = event => {
    const stage = eventStage(event, now);
    if (stage === 'today') return 0;
    if (stage === 'voting') return event.deadline <= soon ? 1 : 3;
    if (stage === 'wrapup') return 2;
    if (stage === 'draft') return 4;
    return 5;
  };
  const key = event => [1, 3].includes(rank(event)) ? event.deadline : `${event.date}T${event.time}`;
  return events.filter(event => !finished(event, now))
    .sort((a, b) => rank(a) - rank(b) || key(a).localeCompare(key(b)) || a.id.localeCompare(b.id));
}

// 일정 상태 (환씨 결정 2026-12-10, 정리 2026-12-11, FLOW.md 18): each unfinished event has one state, its tag's name —
// 오늘, 마감 임박 (an open vote closing within 24 hours, as flowOrder's), 투표 중, 투표 마감 (deadline passed or closed
// early, before the day), 마무리 중, 비공개 (not public), 투표 대기 (not opened yet) or 투표 없음.
export function eventStatus(event, now) {
  const stage = eventStage(event, now);
  if (stage === 'done' || stage === 'cancelled') return null;
  if (stage === 'today' || stage === 'wrapup' || stage === 'draft') return stage;
  if (event.voteEnabled === false) return 'novote';
  // 운영진이 마감 전에 닫은 투표 (voteClosed) is 투표 마감 like a passed deadline; one never opened is 투표 대기.
  if (stage === 'waiting') return event.voteClosed ? 'closed' : 'waiting';
  if (stage === 'voting') return event.deadline <= soonLimit(now) ? 'soon' : 'voting';
  return 'closed';
}

// 일정 탭 상자 (환씨 결정 2026-12-11): four boxes, in this order — 오늘 → 투표 중 (마감 임박 and 투표 중) → 마무리할 일정
// (마무리 중) → 다가오는 일정 (투표 마감, 비공개, 투표 대기, 투표 없음). Inside a box the nearest date and time come first;
// in 투표 중 the 마감 임박 ones come before the rest. 상단 고정 only marks the row. The 운영 홈 keeps flowOrder.
const statusBox = { today: 'today', soon: 'voting', voting: 'voting', wrapup: 'wrapup', closed: 'upcoming', draft: 'upcoming', waiting: 'upcoming', novote: 'upcoming' };
const boxOrder = ['today', 'voting', 'wrapup', 'upcoming'];

// [[box, events]] for the boxes that hold any, in boxOrder.
export function eventBoxes(events, now) {
  const when = event => `${event.date}T${event.time}`;
  const first = event => eventStatus(event, now) === 'soon' ? 0 : 1;
  return boxOrder.map(box => [box, events.filter(event => statusBox[eventStatus(event, now)] === box)
    .sort((a, b) => first(a) - first(b) || when(a).localeCompare(when(b)) || a.id.localeCompare(b.id))]).filter(([, list]) => list.length);
}

// How many unfinished events are in each state ({ soon: 1, voting: 2, … }): the 운영 홈 tiles, which never count one
// event twice (투표 중 there is the open votes that are not 마감 임박).
export function statusCounts(events, now) {
  const counts = {};
  for (const event of events) {
    const status = eventStatus(event, now);
    if (status) counts[status] = (counts[status] ?? 0) + 1;
  }
  return counts;
}

// The members' rows show a tag only for what they can act on (환씨 결정 2026-12-10): 마감 임박, 투표 중, 투표 마감.
// event: the member listing's (canVote, deadline, date).
export function memberBox(event, now) {
  if (event.cancelled || event.voteEnabled === false || !event.deadline || event.date <= now.day) return null;
  if (event.canVote) return event.deadline <= soonLimit(now) ? 'soon' : 'voting';
  return event.deadline <= now.minute || event.voteClosed ? 'closed' : null;
}

// Finished events leave the 진행 중인 일정: a confirmed 마무리 or a cancel.
export function finished(event, now) {
  return ['done', 'cancelled'].includes(eventStage(event, now));
}

// Korean time now, as eventStage and flowOrder read it.
export function koreanNow(ms = Date.now()) {
  const minute = new Date(ms + 9 * 60 * 60 * 1000).toISOString().slice(0, 16);
  return { day: minute.slice(0, 10), minute };
}

// 회원 홈 (FLOW.md 4): 상단 고정(고정한 순서) → 오늘 → 응답하지 않은 열린 투표(마감 이른 순) → 응답한 열린 투표 →
// 그 외 예정(날짜순) → 취소한 일정(날짜순). The events are the member's own listing (worker/api.mjs listPublic): published and upcoming.
export function awaitingVote(event) {
  return event.canVote && event.eligible && !event.mySlot;
}

export function memberOrder(events, now) {
  const rank = event => event.cancelled ? 4 : event.date === now.day ? 0 : awaitingVote(event) ? 1 : event.canVote ? 2 : 3;
  const key = event => [1, 2].includes(rank(event)) ? event.deadline : `${event.date}T${event.time}`;
  const pinned = events.filter(event => event.pinnedAt).sort((a, b) => a.pinnedAt - b.pinnedAt || a.id.localeCompare(b.id));
  const rest = events.filter(event => !event.pinnedAt)
    .sort((a, b) => rank(a) - rank(b) || key(a).localeCompare(key(b)) || a.id.localeCompare(b.id));
  return [...pinned, ...rest];
}
