(() => {
  // Keep the native control as the source of truth for form values and constraints.
  const selector = 'select, input:is([type=date], [type=time], [type=datetime-local])';

  // Each 고르기 칸's refresh, by its field: a field turned on or off from outside (its fieldset, 참석 투표 켜기·정원 설정)
  // must be read again, or its button stays off as it was made (환씨 실기기 보고 2026-12-11: 항목 시간 stayed dead).
  const refreshers = new WeakMap();
  function refreshWithin(node) {
    if (!(node instanceof Element)) return;
    const fields = node.matches(selector) ? [node] : node.querySelectorAll(selector);
    for (const field of fields) refreshers.get(field)?.();
  }
  // 칸 아래 펼치는 패널 (환씨 실기기 재보고 2026-12-13): the list, calendar or hours and minutes open in the page flow right
  // under the field — no popover. In WebKit (iPhone Safari, Mac Safari 26) a popover=auto inside a modal <dialog> and a
  // <label> came up with every hour and minute disabled and no 적용 button, or shut under the finger before 적용. The panel
  // is outside any <label> (the label becomes a plain box, unlabel below) and closes only on 적용, ×, a choice in a list,
  // opening another field, Esc or a tap outside it — never on focus leaving (iOS gives a tapped button no focus).
  // The panel opens under the whole row its field is in (환씨 실기기 확인 2026-12-13): a 항목 줄's time under that 항목 줄,
  // 시작·종료 side by side under both, at the form's full width (placePanel), so a narrow cell never squeezes it.
  let opened = null;
  document.addEventListener('click', event => {
    if (opened && event.target instanceof Node && !opened.wrapper.contains(event.target) && !opened.popup.contains(event.target)
      && !opened.title?.contains(event.target) && document.contains(opened.wrapper)) opened.close(false);
  }, true);

  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const two = value => String(value).padStart(2, '0');
  const make = (tag, text, attributes = {}) => {
    const element = document.createElement(tag);
    element.textContent = text;
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  };
  const button = (text, attrs) => make('button', text, { type: 'button', ...attrs });

  // The moment a field's choice must come after, 'YYYY-MM-DDTHH:MM' in 한국 시간 (the demo's fixed clock in 가상 체험).
  function voteStart(field) {
    const form = field.form;
    if (form?.dataset.form !== 'event') return '';
    const demo = form.elements.namedItem('pollOpen');
    // The 가상 체험 runs on its own fixed clock (window.clubModel), whatever its form holds.
    const now = () => window.clubModel?.demoNow ? window.clubModel.demoNow
      : new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(new Date()).replace(' ', 'T');
    // 새 일정은 지금 이후로만 (사용자 결정 2026-11-29): its date and start time. 일정 수정 (data-id) keeps past records editable.
    if (['date', 'time'].includes(field.name)) return form.dataset.id ? '' : now();
    if (!['deadline', 'deadlineTime'].includes(field.name)) return '';
    // 마감 that is already gone moves on (fitDeadline): for a new event, or a saved one whose 투표 is open.
    if (form.dataset.id && !(demo ?? form.elements.namedItem('open'))?.checked) return '';
    return now();
  }
  // The date a time-only field's choices fall on: the event's date for its start, the deadline's day for 마감 시간.
  const dayOf = field => field.form?.elements.namedItem(field.name === 'time' ? 'date' : 'deadline')?.value;

  function calendar(panel, date, onPick, min, max) {
    const initialDay = date || today();
    const firstDay = min && initialDay < min ? min : initialDay;
    let [year, month] = firstDay.split('-').map(Number);
    const header = make('div', '', { class: 'picker-month' });
    const previous = button('‹', { 'aria-label': '이전 달' });
    const next = button('›', { 'aria-label': '다음 달' });
    const heading = make('strong', '', { 'aria-live': 'polite' });
    const days = make('div', '', { class: 'picker-days' });
    header.append(previous, heading, next);
    panel.append(header, days);

    function render() {
      const prefix = year + '-' + two(month);
      heading.textContent = year + '년 ' + month + '월';
      days.replaceChildren(...[...'일월화수목금토'].map(day => make('span', day)));
      const start = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
      const end = new Date(Date.UTC(year, month, 0)).getUTCDate();
      for (let blank = 0; blank < start; blank++) days.append(make('span', ''));
      for (let day = 1; day <= end; day++) {
        const value = prefix + '-' + two(day);
        const choice = button(String(day), { 'aria-label': value, 'aria-pressed': String(value === date) });
        choice.disabled = Boolean((min && value < min) || (max && value > max));
        choice.addEventListener('click', () => {
          date = value;
          days.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
          choice.setAttribute('aria-pressed', 'true');
          onPick(value);
        });
        days.append(choice);
      }
    }
    function move(offset) {
      const target = new Date(Date.UTC(year, month - 1 + offset, 1));
      year = target.getUTCFullYear();
      month = target.getUTCMonth() + 1;
      render();
    }
    previous.addEventListener('click', () => move(-1));
    next.addEventListener('click', () => move(1));
    render();
  }

  // 시·분 버튼판 (환씨 결정 2026-12-13): no lists to scroll. 시 in rows of six, 06~23 shown (three rows) and 00~05 behind
  // "새벽 보기" (open from the start when the value is one of them); 분 one row of six, 00~50. A value saved off the steps
  // (23:59 from before the pickers) gets a button of its own, so keeping it needs no change.
  function clockChoices(label, count, step, selected, onPick, early = 0, zeroLast = false) {
    const group = make('div', '', { class: 'picker-clock-group' });
    const head = make('div', '', { class: 'picker-clock-head' });
    const options = make('div', '', { class: 'picker-clock-options', role: 'group', 'aria-label': label });
    head.append(make('strong', label));
    group.append(head, options);
    const values = Array.from({ length: count }, (_, index) => two(index * step));
    if (selected && !values.includes(selected)) values.push(selected);
    const hidden = [];
    // 분은 10·20·30·40·50·00 (환씨 2026-12-13): 00 last, so the minutes read on from the hour. A minute saved off the steps
    // keeps its own place (05 first, 59 before 00); hours stay 00~23. The buttons are in this order, so ←→ follow it too.
    const order = value => (zeroLast && value === '00' ? 60 : Number(value));
    for (const value of values.sort((a, b) => order(a) - order(b))) {
      const choice = button(value, { 'aria-label': value + label, 'aria-pressed': String(value === selected) });
      choice.addEventListener('click', () => {
        options.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
        choice.setAttribute('aria-pressed', 'true');
        onPick(value);
      });
      if (Number(value) < early) hidden.push(choice);
      options.append(choice);
    }
    if (hidden.length) {
      const show = shown => {
        hidden.forEach(choice => { choice.hidden = !shown; });
        toggle.textContent = shown ? '새벽 접기' : '새벽 보기';
        toggle.setAttribute('aria-expanded', String(shown));
      };
      const toggle = button('', { class: 'btn btn-text btn-small picker-early' });
      toggle.addEventListener('click', () => show(toggle.getAttribute('aria-expanded') !== 'true'));
      show(Boolean(selected) && Number(selected) < early);
      head.append(toggle);
    }
    return group;
  }

  // 라벨은 칸 이름만 (2026-12-13): a 고르기 칸 written as <label class="form-field"><span>이름</span><select></label> becomes
  // <div class="form-field"> with the same children, so no tap inside the 고르기 칸 or its panel is a tap on a label (WebKit
  // handed those to the hidden field). The name stays above, tied to the button and the panel by aria-labelledby. A label
  // holding other controls too is left as it is (guardLabel still keeps its taps away from the hidden field).
  let serial = 0;
  function unlabel(field) {
    const label = field.parentElement?.closest('label');
    if (!label || label.querySelectorAll('input, select, textarea, button').length !== 1) return label?.querySelector(':scope > span') ?? null;
    const box = document.createElement('div');
    for (const { name, value } of label.attributes) if (name !== 'for') box.setAttribute(name, value);
    box.append(...label.childNodes);
    label.replaceWith(box);
    return box.querySelector(':scope > span');
  }
  function nameId(title) {
    if (!title) return '';
    title.id ||= `picker-name-${++serial}`;
    return title.id;
  }

  // 날짜는 한 모양 (DESIGN.md 투표·공지 화면 규칙 2, 사용자 결정 2026-12-09, member-label.mjs whenLabel): a chosen date reads
  // "11월 25일 (수)", a time "10:00", both "11월 25일 (수) 10:00" — not "2026년 11월 25일" or "오전 10시 00분".
  function pickedValue(value, type) {
    if (!value) return '';
    if (type === 'time') return value;
    const [day, clock] = value.split('T');
    const [, month, date] = day.split('-');
    if (!date) return value;
    const weekday = '일월화수목금토'[new Date(day + 'T00:00:00Z').getUTCDay()];
    return `${Number(month)}월 ${Number(date)}일 (${weekday})${clock ? ' ' + clock : ''}`;
  }

  // Keys inside an open picker (a select's): ↑↓ through the list or the hours and minutes, ←→↑↓ by day and week in the
  // calendar, Home and End, and a first letter or digit for the next option starting with it. Disabled ones are passed.
  function moveWithin(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const current = document.activeElement;
    if (!(current instanceof HTMLButtonElement)) return;
    const days = current.closest('.picker-days');
    const group = days || current.closest('.picker-clock-options') || (current.classList.contains('picker-option') ? current.parentElement : null);
    if (!group) return;
    const items = [...group.querySelectorAll(days ? 'button' : current.classList.contains('picker-option') ? '.picker-option' : 'button')].filter(item => !item.hidden);
    const index = items.indexOf(current);
    // The 시·분 버튼판 is rows of six: ←→ one, ↑↓ a row.
    const across = days ? 7 : group.classList.contains('picker-clock-options') ? 6 : 1;
    const step = { ArrowDown: across, ArrowUp: -across, ArrowRight: across > 1 ? 1 : 0, ArrowLeft: across > 1 ? -1 : 0 }[event.key];
    let next;
    if (step) {
      for (let at = index + step; at >= 0 && at < items.length; at += step) if (!items[at].disabled) { next = items[at]; break; }
    } else if (event.key === 'Home' || event.key === 'End') {
      next = (event.key === 'Home' ? items : [...items].reverse()).find(item => !item.disabled);
    } else if (!days && event.key.length === 1 && event.key.trim()) {
      const key = event.key.toLocaleLowerCase('ko-KR');
      next = [...items.slice(index + 1), ...items.slice(0, index + 1)]
        .find(item => !item.disabled && item.textContent.trim().toLocaleLowerCase('ko-KR').startsWith(key));
    }
    if (!next || next === current) return;
    event.preventDefault();
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
  }

  // A form clears a cross-field message (종료 시간, 투표 마감) when another field changes; the picker showing it follows on
  // the next turn, after the page's own change handlers ran.
  function settle() {
    setTimeout(() => {
      for (const trigger of document.querySelectorAll('.form-picker > :is(.picker-trigger, .form-segment)[aria-invalid=true]')) {
        const wrapper = trigger.closest('.form-picker');
        if (!wrapper?.previousElementSibling?.validity?.valid) continue;
        trigger.removeAttribute('aria-invalid');
        trigger.removeAttribute('aria-describedby');
        const problem = wrapper.querySelector('.picker-problem');
        if (problem) problem.textContent = '';
      }
    });
  }
  document.addEventListener('input', settle);
  document.addEventListener('change', settle);

  // 둘·셋 중 고르기 (입력칸 시안 v1, 기준 7): a select in a labelled field with two or three short choices (역할, 상태, 실제
  // 출석, 기간) is one box of joined cells, not a list to open. An empty first choice of a required select ("선택하세요") is
  // not a cell. Four or more (종류, 급수, 요일) and longer words (09:30 선발) stay a list.
  function segmentChoices(field) {
    if (!(field instanceof HTMLSelectElement) || field.multiple || !field.closest('.form-field')) return null;
    const choices = [...field.options].filter(option => !option.hidden && !(field.required && option.value === ''));
    const words = choices.map(option => option.label.trim());
    // A select that asks for cells (data-segment) is one whatever its words.
    if (field.hasAttribute('data-segment')) return choices;
    return choices.length >= 2 && choices.length <= 3 && words.every(word => word.length <= 6) && words.join('').length <= 14 ? choices : null;
  }

  // The cells are radios (one tab stop, ←→↑↓ move and choose, Home and End); the select stays the form's value, so saving,
  // its rules and the page's change handlers are as before.
  function segment(field, name, choices, title) {
    const group = make('span', '', { class: 'form-segment', role: 'radiogroup', ...(nameId(title) ? { 'aria-labelledby': nameId(title) } : { 'aria-label': name }) });
    const problem = make('span', '', { class: 'picker-problem', role: 'status' });
    const wrapper = make('span', '', { class: 'form-picker' });
    const cells = choices.map(option => button(option.label, { role: 'radio', 'data-value': option.value }));
    group.append(...cells);
    wrapper.append(group, problem);
    field.after(wrapper);
    field.classList.add('picker-native');
    field.tabIndex = -1;
    field.setAttribute('aria-hidden', 'true');
    function refresh() {
      const current = field.selectedIndex < 0 ? null : cells.find(cell => cell.dataset.value === field.value);
      for (const cell of cells) {
        cell.setAttribute('aria-checked', String(cell === current));
        cell.tabIndex = cell === (current ?? cells[0]) ? 0 : -1;
        cell.disabled = field.matches(':disabled');
      }
    }
    function choose(cell) {
      if (field.value !== cell.dataset.value || field.selectedIndex < 0) {
        field.value = cell.dataset.value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
      }
      refresh();
      cell.focus();
    }
    for (const cell of cells) cell.addEventListener('click', () => choose(cell));
    group.addEventListener('keydown', event => {
      const index = cells.indexOf(document.activeElement);
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (index < 0 || event.ctrlKey || event.metaKey || event.altKey) return;
      const next = step ? cells[(index + step + cells.length) % cells.length]
        : event.key === 'Home' ? cells[0] : event.key === 'End' ? cells.at(-1) : null;
      if (!next) return;
      event.preventDefault();
      choose(next);
    });
    field.addEventListener('focus', () => cells.find(cell => cell.tabIndex === 0)?.focus());
    field.addEventListener('change', refresh);
    refreshers.set(field, refresh);
    guardLabel(field, wrapper, () => cells.find(cell => cell.tabIndex === 0)?.focus());
    refresh();
  }

  // 터치로 고르기 (환씨 실기기 보고 2026-12-11): the hidden select or time field sits in the same <label> as its 고르기 칸.
  // A tap on the label's words was handed to that hidden field (the browser's label behaviour) and nothing opened, and an
  // engine that also hands on a tap made on a button inside the label (WebKit) could re-open or shut the list under the
  // finger. So a press inside the 고르기 칸 (its button, cells and list) never reaches the label, and a press the label
  // hands to the hidden field opens the 고르기 칸 instead, as tapping the name of a text field puts the caret in it.
  function guardLabel(field, wrapper, open) {
    wrapper.addEventListener('click', event => event.preventDefault());
    field.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      open();
    });
  }

  function enhance(field) {
    if (field.nextElementSibling?.classList.contains('form-picker')) return;
    const select = field instanceof HTMLSelectElement;
    const date = field.type !== 'time';
    const time = field.type !== 'date';
    const name = field.getAttribute('aria-label') || field.labels?.[0]?.querySelector('span')?.textContent || field.closest('.form-field')?.querySelector(':scope > span')?.textContent || '값 선택';
    const hadFocus = document.activeElement === field;
    const title = unlabel(field);
    const choices = segmentChoices(field);
    if (choices) return segment(field, name, choices, title);
    // 입력칸 시안 v1: the 고르기 칸 is the same box as a text field, its name above and only the value inside.
    const trigger = button('', { class: 'picker-trigger', 'aria-expanded': 'false' });
    const display = trigger;
    const popup = make('div', '', { class: 'picker-popup', role: 'group', hidden: '' });
    if (nameId(title)) popup.setAttribute('aria-labelledby', nameId(title));
    else popup.setAttribute('aria-label', name);
    popup.id = `picker-panel-${++serial}`;
    trigger.setAttribute('aria-controls', popup.id);
    const wrapper = make('span', '', { class: 'form-picker' });
    const problem = make('span', '', { class: 'picker-problem', role: 'status' });
    wrapper.append(trigger, problem, popup);
    field.after(wrapper);
    field.classList.add('picker-native');
    field.tabIndex = -1;
    field.setAttribute('aria-hidden', 'true');
    const isOpen = () => !popup.hidden;

    function refresh() {
      // An optional time (참석 선택지의 시간) left empty reads 없음, grey.
      const value = (select ? field.selectedOptions[0]?.label : pickedValue(field.value, field.type)) || (field.type === 'time' && !field.required ? '없음' : '선택하세요');
      display.textContent = value;
      trigger.toggleAttribute('data-empty', !field.value && (!select || field.required));
      trigger.setAttribute('aria-label', name + ' ' + value);
      trigger.disabled = field.matches(':disabled') || field.readOnly;
      if (trigger.disabled && isOpen()) close(false);
    }
    // Under the row the field is in, as wide as the form: a 항목 줄 takes it as its own last line (grid-column 1 / -1); any
    // other field puts it after the last cell beside it (시작·종료), as a row of the grid or the page of its own.
    function placePanel() {
      const row = field.closest('.vote-option');
      if (row) { row.append(popup); return; }
      const cell = wrapper.closest('.form-field') ?? wrapper;
      const top = cell.getBoundingClientRect().top;
      let last = cell;
      for (let next = cell.nextElementSibling; next; next = next.nextElementSibling) {
        if (next === popup || next.hidden || getComputedStyle(next).display === 'none') continue;
        if (Math.abs(next.getBoundingClientRect().top - top) > 1) break;
        last = next;
      }
      last.after(popup);
    }
    // The panel's title on one line, short: a 항목's time is "<항목 이름> 시간" ("참석 시간"), any other its field's name.
    function heading() {
      const row = field.closest('.vote-option');
      const label = row?.querySelector('[data-option-label]')?.value.trim();
      if (row) return `${label || name.replace(/ 시간.*$/, '')} 시간`;
      return name.replace(/\s*\(선택\)$/, '');
    }
    function close(focus = true) {
      if (!isOpen()) return;
      popup.hidden = true;
      popup.replaceChildren();
      trigger.setAttribute('aria-expanded', 'false');
      if (opened?.wrapper === wrapper) opened = null;
      if (focus) trigger.focus({ preventScroll: true });
    }
    function commit(value) {
      field.value = value;
      close();
      trigger.removeAttribute('aria-invalid');
      trigger.removeAttribute('aria-describedby');
      problem.textContent = '';
      refresh();
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    field.addEventListener('focus', () => trigger.focus());
    field.addEventListener('change', refresh);
    refreshers.set(field, refresh);
    guardLabel(field, wrapper, () => {
      if (trigger.disabled) return;
      if (isOpen()) return trigger.focus();
      open();
    });
    // Esc closes the panel only (not the 창 around it) and gives the button back its focus.
    popup.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return moveWithin(event);
      event.preventDefault();
      event.stopPropagation();
      close();
    });
    trigger.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !isOpen()) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    });
    trigger.addEventListener('click', () => (isOpen() ? close() : open()));
    // Its name above it opens it too (a tap on a text field's name puts the caret in it), now that the name is no label.
    if (title && !title.closest('label')) title.addEventListener('click', () => {
      if (trigger.disabled) return;
      if (isOpen()) return trigger.focus();
      open();
    });

    function open() {
      if (opened && opened.wrapper !== wrapper) opened.close(false);
      const shut = button('×', { class: 'icon-button picker-close', 'aria-label': '닫기' });
      shut.addEventListener('click', () => close());
      const header = make('div', '', { class: 'picker-heading' });
      header.append(make('strong', heading()), shut);
      popup.replaceChildren(header);
      popup.classList.toggle('picker-list', select);
      if (select) {
        for (const option of field.options) {
          const choice = button(option.label, { class: 'picker-option', 'aria-pressed': String(option.selected) });
          choice.disabled = option.disabled || Boolean(option.closest('optgroup')?.disabled);
          if (option.hidden) continue;
          choice.addEventListener('click', () => commit(option.value));
          popup.append(choice);
        }
      } else {
        let [day, clock] = field.value.split('T');
        if (!date) { clock = day; day = ''; }
        const minDay = [field.min.slice(0, 10), voteStart(field).slice(0, 10)].sort().at(-1);
        let refreshClock;
        // 날짜와 시간을 함께 고르는 칸(실사용 투표 마감, 환씨 결정 2026-12-13): two steps, so the panel fits a phone. The
        // 달력 folds to one line "12월 20일 (일) · 바꾸기" once a day is chosen (or already was), and the 시·분 버튼판 and 적용
        // stand right under it; 바꾸기 opens the 달력 again and hides the 버튼판 until a day is chosen.
        const both = date && time;
        const dateStep = both ? make('div', '', { class: 'picker-date-step' }) : popup;
        const summary = both ? make('div', '', { class: 'picker-date-summary' }) : null;
        const fold = folded => {
          if (!both) return;
          dateStep.hidden = folded;
          summary.hidden = !folded;
          for (const part of popup.querySelectorAll(':scope > :is(.picker-clock, .picker-actions, [role=status])')) part.hidden = !folded;
          if (folded) summary.firstChild.textContent = pickedValue(day, 'date');
        };
        if (both) {
          const change = button('바꾸기', { class: 'btn btn-text btn-small picker-date-change', 'aria-label': '날짜 바꾸기' });
          change.addEventListener('click', () => {
            fold(false);
            (dateStep.querySelector('.picker-days [aria-pressed=true]:enabled') || dateStep.querySelector('.picker-days button:enabled'))?.focus();
          });
          summary.append(make('strong', ''), make('span', '·', { 'aria-hidden': 'true' }), change);
          popup.append(summary, dateStep);
        }
        if (date) calendar(dateStep, day, value => {
          day = value;
          refreshClock?.();
          if (!time) commit(day);
          if (both) {
            fold(true);
            (popup.querySelector('.picker-clock [aria-pressed=true]:enabled') || popup.querySelector('.picker-clock-options button:enabled'))?.focus({ preventScroll: true });
          }
        }, minDay, field.max.slice(0, 10));
        if (time) {
          let [hour = '', minute = ''] = (clock || '').split(':');
          // 적용 is the main button; an optional time (항목 시간, FLOW.md 17) has 시간 없음 beside it, a required one 적용 alone.
          const apply = button('적용', { class: 'btn btn-primary picker-apply' });
          const actions = make('div', '', { class: 'picker-actions' });
          const error = make('p', '', { role: 'status' });
          const row = make('div', '', { class: 'picker-clock' });
          const hours = clockChoices('시', 24, 1, hour, value => { hour = value; error.textContent = ''; refreshClock(); }, 6);
          const minutes = clockChoices('분', 6, 10, minute, value => { minute = value; error.textContent = ''; }, 0, true);
          refreshClock = () => {
            const start = voteStart(field);
            const dateValue = date ? day : dayOf(field);
            for (const choice of hours.querySelectorAll('.picker-clock-options button')) {
              choice.disabled = Boolean(start && dateValue && `${dateValue}T${choice.textContent}:50` <= start);
            }
            for (const choice of minutes.querySelectorAll('.picker-clock-options button')) {
              choice.disabled = Boolean(start && dateValue && hour && `${dateValue}T${hour}:${choice.textContent}` <= start);
            }
          };
          row.append(hours, minutes);
          refreshClock();
          if (!date && !field.required) {
            const none = button('시간 없음', { class: 'btn picker-none' });
            none.addEventListener('click', () => commit(''));
            actions.append(none);
          }
          actions.append(apply);
          popup.append(row, error, actions);
          fold(Boolean(day));
          apply.addEventListener('click', () => {
            if ((date && !day) || !hour || !minute) {
              error.textContent = date ? '날짜와 시간을 골라 주세요.' : '시와 분을 골라 주세요.';
              return;
            }
            const value = (date ? day + 'T' : '') + hour + ':' + minute;
            const start = voteStart(field);
            const deadline = date ? value : `${dayOf(field) ?? ''}T${value}`;
            if (start && deadline <= start) {
              error.textContent = field.name === 'time' ? '일정은 지금 이후 시각으로만 만들 수 있어요.' : '투표 마감은 투표를 여는 시각보다 늦어야 해요.';
              return;
            }
            const check = field.cloneNode();
            check.value = value;
            if (!check.checkValidity()) { error.textContent = '선택할 수 있는 시각을 확인해 주세요.'; return; }
            commit(value);
          });
        }
      }
      placePanel();
      popup.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      opened = { wrapper, popup, close, title };
      // The whole panel in sight (it opens in the page, so a field low in the 창 scrolls up to show it).
      popup.scrollIntoView({ block: 'nearest' });
      // The chosen value, else the first one that can be chosen (not ×), so ↑↓ and a first letter work at once.
      // (Not one in a folded part: the 달력 of a 투표 마감 already chosen, or the 버튼판 before its day.)
      const shown = selector => [...popup.querySelectorAll(selector)].find(choice => !choice.closest('[hidden]'));
      (shown('[aria-pressed=true]:enabled') || shown('.picker-option:enabled, .picker-days button:enabled, .picker-clock-options button:enabled')
        || popup.querySelector('button')).focus({ preventScroll: true });
    }
    refresh();
    if (hadFocus || document.activeElement === field) trigger.focus();
  }

  function scan(root) {
    if (!(root instanceof Element)) return;
    if (root.matches(selector)) enhance(root);
    root.querySelectorAll(selector).forEach(enhance);
  }
  scan(document.body);
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') refreshWithin(record.target);
      else record.addedNodes.forEach(scan);
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'readonly'] });
})();

// 입력칸 오류 문구 (입력칸 시안 v1, 기준 5): a field that fails says why under itself (ⓘ + a reason in --error, styles.css)
// instead of the browser's bubble, and only its edge turns red. When: 저장 (every failing field at once, focus to the first)
// and, for a value typed in the wrong form, leaving the field; an empty required field is called out only at 저장 (2026-12-09
// 검토). The rules themselves (required, min, pattern, the page's own setCustomValidity) are the form's and do not change.
// The 로그인 창 keeps its own messages (app.mjs, live.css).
(() => {
  const inScope = field => field instanceof HTMLElement && field.form && !field.closest('.login-form')
    && (field.classList.contains('picker-native') || field.closest('.form-field, .gender-pick, .rule-choices'));
  const group = field => (field.type === 'radio' || field.type === 'checkbox') && field.closest('.gender-pick, .rule-choices');
  let serial = 0;

  // 을/를 by the last letter (a digit as it is read: 0 영, 1 일, 3 삼, 6 육, 7 칠, 8 팔 end in a consonant).
  function object(word) {
    const code = word.charCodeAt(word.length - 1);
    const closed = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 !== 0 : /[013678]$/.test(word);
    return word + (closed ? '을' : '를');
  }
  function nameOf(field) {
    const box = field.closest('.form-field, .gender-pick, .rule-choices');
    const text = box?.querySelector(':scope > span, :scope > legend')?.textContent || field.getAttribute('aria-label') || '';
    return text.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
  }
  function reason(field) {
    const state = field.validity;
    if (state.customError) return field.validationMessage;
    const name = nameOf(field);
    const chosen = field.matches('select, input:is([type=date], [type=time], [type=datetime-local], [type=radio], [type=checkbox])');
    if (state.valueMissing) return `${name ? object(name) + ' ' : ''}${chosen ? '골라' : '입력해'} 주세요.`;
    if (chosen && (state.rangeUnderflow || state.rangeOverflow)) return '선택할 수 있는 시각을 확인해 주세요.';
    if (state.badInput) return '숫자만 입력해 주세요.';
    if (state.rangeUnderflow || state.rangeOverflow) {
      return field.min && field.max ? `${field.min}부터 ${field.max}까지 입력해 주세요.`
        : state.rangeUnderflow ? `${field.min} 이상으로 입력해 주세요.` : `${field.max} 이하로 입력해 주세요.`;
    }
    if (state.stepMismatch) return '소수점 없이 입력해 주세요.';
    if (state.tooLong) return `${field.maxLength}자까지 입력할 수 있어요.`;
    if (state.tooShort) return `${field.minLength}자 이상 입력해 주세요.`;
    if (state.patternMismatch && /^\[0-9\]\{6\}/.test(field.pattern)) return '숫자 6자리로 입력해 주세요.';
    if (state.patternMismatch || state.typeMismatch) return '형식을 확인해 주세요.';
    return field.validationMessage;
  }
  // What shows the state: the field itself, a picker's button or cells, or every radio of a group.
  function controls(field) {
    if (field.classList.contains('picker-native')) {
      return [field.nextElementSibling?.querySelector(':scope > .picker-trigger, :scope > .form-segment')].filter(Boolean);
    }
    const box = group(field);
    return box ? [...box.querySelectorAll('input')] : [field];
  }
  function slot(field, make) {
    if (field.classList.contains('picker-native')) return field.nextElementSibling?.querySelector(':scope > .picker-problem');
    const box = group(field);
    let note = (box || field.parentElement)?.querySelector(':scope > .field-error');
    if (!note && make) {
      note = Object.assign(document.createElement('small'), { className: 'field-error', id: `field-error-${++serial}` });
      if (box) box.append(note); else field.after(note);
    }
    return note;
  }
  const shown = field => controls(field)[0]?.getAttribute('aria-invalid') === 'true';
  function show(field, text = reason(field)) {
    const note = slot(field, true);
    if (!note) return;
    note.id ||= `field-error-${++serial}`;
    note.textContent = text;
    for (const control of controls(field)) {
      control.setAttribute('aria-invalid', 'true');
      control.setAttribute('aria-describedby', note.id);
    }
  }
  function clear(field) {
    for (const control of controls(field)) {
      control.removeAttribute('aria-invalid');
      control.removeAttribute('aria-describedby');
    }
    const note = slot(field, false);
    if (note?.matches('.field-error')) note.remove();
    else if (note) note.textContent = '';
  }
  // 저장: the browser checks every field before the form's submit and sends invalid to each that fails; all of them show
  // their reason, then the first in the form takes focus (a picker's button, a segment's cell) and scrolls to the middle.
  const waiting = new Set();
  function focusFirst(form) {
    if (waiting.has(form)) return;
    waiting.add(form);
    setTimeout(() => {
      waiting.delete(form);
      const first = [...form.elements].find(element => inScope(element) && shown(element));
      if (!first) return;
      summary(form, reason(first));
      let target = controls(first)[0];
      if (target?.matches('.form-segment')) target = target.querySelector('[tabindex="0"]');
      if (!target) return;
      target.focus({ preventScroll: true });
      center(target);
    });
  }
  // To the middle of what scrolls it (the 일정 창's body, or the page under its fixed bars), never moving the dialog itself.
  function center(target) {
    let box = target.parentElement;
    while (box && box !== document.body && !(/auto|scroll/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight)) box = box.parentElement;
    const place = target.getBoundingClientRect();
    if (box && box !== document.body) {
      const frame = box.getBoundingClientRect();
      box.scrollTop += place.top - frame.top - (frame.height - place.height) / 2;
    } else {
      window.scrollBy(0, place.top - (window.innerHeight - place.height) / 2);
    }
  }
  // 저장이 막힐 때 (50대 사용자 점검, 사용자 결정 2026-12-09): the 일정 창 also says the first reason in one line right above
  // 만들기·저장, where the eye is when the press did nothing; it goes once every field is right again.
  function summary(form, text) {
    if (form.dataset.form !== 'event') return;
    let line = form.querySelector(':scope .form-error-line');
    if (!text) return line?.remove();
    if (!line) {
      line = Object.assign(document.createElement('p'), { className: 'field-error form-error-line' });
      line.setAttribute('role', 'alert');
      form.querySelector('.form-actions')?.before(line);
    }
    line.textContent = text;
  }
  const settled = form => [...form.elements].every(element => !inScope(element) || element.validity.valid);
  // A refusal from the server (or the page's own check) said in the same places: under the field it names and above the
  // button. Returns false when the form is not one that does this, so the caller says it the old way.
  function refused(form, message, name) {
    if (form?.dataset.form !== 'event') return false;
    const field = name && form.elements.namedItem(name);
    if (field instanceof HTMLElement && inScope(field)) {
      show(field, message);
      let target = controls(field)[0];
      if (target?.matches('.form-segment')) target = target.querySelector('[tabindex="0"]');
      target?.focus({ preventScroll: true });
      if (target) center(target);
    }
    summary(form, message);
    return true;
  }
  window.clubFormErrors = { show, clear, shown, refused, summary };
  document.addEventListener('invalid', event => {
    const field = event.target;
    if (!inScope(field)) return;
    event.preventDefault();
    show(field);
    focusFirst(field.form);
  }, true);
  // Typing: a reason goes as soon as the value is right (after the page's own input handlers cleared their message).
  const typed = new WeakSet();
  const typable = field => (field instanceof HTMLInputElement && !['checkbox', 'radio', 'hidden'].includes(field.type)) || field instanceof HTMLTextAreaElement;
  document.addEventListener('input', event => {
    const field = event.target;
    if (!inScope(field)) return;
    if (typable(field)) typed.add(field);
    setTimeout(() => { if (shown(field) && field.validity.valid) clear(field); if (settled(field.form)) summary(field.form, ''); });
  });
  document.addEventListener('change', event => {
    const field = event.target;
    if (inScope(field)) setTimeout(() => { if (shown(field) && field.validity.valid) clear(field); if (settled(field.form)) summary(field.form, ''); });
  });
  // Leaving a field that was typed in: a wrong form shows at once; an empty one waits for 저장 unless it already shows.
  document.addEventListener('focusout', event => {
    const field = event.target;
    if (!inScope(field) || !typable(field) || !typed.has(field)) return;
    if (field.validity.valid) return shown(field) && clear(field);
    if (field.validity.valueMissing && !shown(field)) return;
    show(field);
  });
})();

// 일정 시간이 따라온다 (50대 사용자 점검, 사용자 결정 2026-12-09): one set of rules for the 새 일정·일정 수정 창 of the 가상 체험
// (date + deadline + deadlineTime) and of the live app (date + deadline as datetime-local), and the demo's 반복 설정 (times
// only). The server keeps the same rules (worker/api.mjs validateEvent).
// - 날짜를 바꾸면 투표 마감도 같은 일수만큼 옮긴다. 시작 시간을 바꾸면 종료와 참석 선택지의 시간(선발·후발 …)이 원래
//   간격을 지키며 옮긴다(23:50까지).
// - 선택지 시간은 위에서 아래로 빠른 순서, 모두 시작 시간 이하(환씨 결정 2026-12-09, FLOW.md 17).
// - 투표 마감이 가장 이른 선택지 시간(시간이 없으면 시작 시간)보다 늦거나 이미 지났으면 그 1시간 전으로(그것도 지났으면 지금
//   이후 가장 가까운 10분),
//   그 칸 아래 "마감을 12월 13일 15:30로 맞췄어요".
// - 투표 마감 달력은 일정 날짜 뒤를 고르지 못한다. 저장이 막히면 문제 칸 아래와 버튼 위에 같은 한 줄.
(() => {
  const forms = ['event', 'repeat'];
  const managed = form => forms.includes(form?.dataset.form);
  const two = value => String(value).padStart(2, '0');
  const field = (form, name) => form.elements.namedItem(name);
  const value = (form, name) => field(form, name)?.value ?? '';
  const minutes = clock => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
  const clock = total => `${two(Math.floor(total / 60))}:${two(total % 60)}`;
  // 'YYYY-MM-DDTHH:MM' moved by minutes, as plain numbers (no time zone: every value here is 한국 시간).
  function shift(stamp, delta) {
    const moved = new Date(Date.parse(`${stamp}:00Z`) + delta * 60000).toISOString();
    return moved.slice(0, 16);
  }
  const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
  const dayGap = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
  // The demo's clock is fixed (state.js demoNow); the live one is 한국 시간 now.
  const demo = form => Boolean(field(form, 'deadlineTime'));
  const now = form => demo(form) ? window.clubModel.demoNow
    : new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(new Date()).replace(' ', 'T');
  const openBox = form => field(form, 'pollOpen') ?? field(form, 'open');
  // 투표 마감 as one 'YYYY-MM-DDTHH:MM' whichever shape the form has, and where it is shown.
  function deadline(form) {
    return demo(form) ? (value(form, 'deadline') && value(form, 'deadlineTime') ? `${value(form, 'deadline')}T${value(form, 'deadlineTime')}` : '')
      : value(form, 'deadline');
  }
  const deadlineField = (form, stamp = deadline(form)) => demo(form)
    ? (stamp.slice(0, 10) > value(form, 'date') ? 'deadline' : 'deadlineTime') : 'deadline';
  let setting = false;
  function put(form, name, next) {
    const target = field(form, name);
    if (!target || target.value === next) return;
    target.value = next;
    setting = true;
    try { target.dispatchEvent(new Event('change', { bubbles: true })); } finally { setting = false; }
  }
  function setDeadline(form, stamp) {
    if (demo(form)) {
      put(form, 'deadline', stamp.slice(0, 10));
      put(form, 'deadlineTime', stamp.slice(11, 16));
    } else put(form, 'deadline', stamp);
  }

  // 투표 마감 빠른 선택 (환씨 결정 2026-12-10, FLOW.md 19; the markup is worker/public/member-label.mjs deadlinePicker):
  // 3시간 전·하루 전·이틀 전 put the deadline that far before the start and keep it there as 날짜·시작 시간 move; 직접 shows
  // the fields as before. When a rule has to move the deadline (gone already, or after the first option), the form goes
  // to 직접 with the moved value and its note in view.
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  const presetField = form => form.querySelector('[data-deadline-preset]');
  const preset = form => {
    const select = presetField(form);
    return select && !select.disabled && select.value !== 'custom' ? Number(select.value) : 0;
  };
  const presetStamp = form => value(form, 'date') && value(form, 'time') ? shift(`${value(form, 'date')}T${value(form, 'time')}`, -preset(form)) : '';
  function presetView(form) {
    const select = presetField(form);
    if (!select) return;
    const custom = select.value === 'custom';
    const result = form.querySelector('[data-deadline-result]');
    form.querySelector('[data-deadline-custom]').hidden = !custom;
    const due = deadline(form);
    result.hidden = custom || !due;
    result.textContent = custom || !due ? ''
      : `${Number(due.slice(5, 7))}월 ${Number(due.slice(8, 10))}일 (${weekdays[new Date(`${due.slice(0, 10)}T00:00:00Z`).getUTCDay()]}) ${due.slice(11, 16)}에 마감돼요`;
  }
  // After the rules: a deadline that is no longer the chosen one before the start, or one with a problem to show, is 직접.
  function presetSettle(form, found = {}) {
    const select = presetField(form);
    if (!select) return;
    if (preset(form) && (deadline(form) !== presetStamp(form) || found.deadline || found.deadlineTime)) put(form, 'deadlinePreset', 'custom');
    presetView(form);
  }

  const start = new WeakMap();
  // 투표 (FLOW.md 17): the 참석 선택지' time fields in order (the 일정 창), or 선발·후발 (the demo's 반복 설정); none while
  // 투표 받기 is off (the 투표 묶음 is a disabled fieldset), when 마감 has no rule either.
  const voteOff = form => Boolean(form.querySelector('[data-vote-settings]')?.disabled);
  const slotNames = form => voteOff(form) ? []
    : form.querySelector('[data-option-time]') ? [...form.querySelectorAll('[data-option-time]')].map(input => input.name)
      : ['earlyTime', 'lateTime'].filter(name => field(form, name));
  // How far 종료 and the option times sit from 시작, kept while 시작 moves: one pushed to 23:50 comes back to its place when
  // 시작 does. An option keeps its gap by its key (a row taken out above it does not move it).
  const keyOf = (form, name) => field(form, name)?.closest('.vote-option')?.dataset.row ?? name;
  const gaps = form => Object.fromEntries(['endTime', ...slotNames(form)].filter(name => value(form, name) && value(form, 'time'))
    .map(name => [keyOf(form, name), minutes(value(form, name)) - minutes(value(form, 'time'))]));
  const nameOf = (form, key) => form.querySelector(`.vote-option[data-row="${key}"] [data-option-time]`)?.name ?? key;
  const remember = form => start.set(form, { date: value(form, 'date'), time: value(form, 'time'), saved: times(form), gaps: gaps(form) });
  const times = form => ['date', 'time', 'endTime', ...slotNames(form)].map(name => value(form, name)).join('|') + '|' + deadline(form);
  // A saved event made before these rules (후발 after the start, say) can still have its notes fixed: the rules that came
  // with them apply to a new event, or once a time of it is changed (the server does the same).
  const strict = form => !form.dataset.id || form.dataset.form !== 'event' || start.get(form)?.saved !== times(form);

  // The rules, field by field, in the words of the 점검 (어느 칸인지 구체적으로).
  function problems(form) {
    const found = {};
    const say = (name, text) => { found[name] ??= text; };
    const time = value(form, 'time');
    const end = value(form, 'endTime');
    if (time && end && end <= time) say('endTime', '종료 시간이 시작 시간보다 빨라요.');
    // The server's words (worker/api.mjs validateEvent): order always, the start only for a new or retimed event.
    const timed = slotNames(form).map(name => [name, value(form, name)]).filter(([, clock]) => clock);
    timed.forEach(([name, clock], index) => {
      if (index && clock < timed[index - 1][1]) say(name, '항목 시간은 위에서 아래로 빠른 순서여야 해요.');
      else if (strict(form) && time && clock > time) say(name, '항목 시간은 시작 시간과 같거나 빨라야 해요.');
    });
    const first = timed[0]?.[1] ?? '';
    const date = value(form, 'date');
    const due = form.dataset.form === 'event' && !voteOff(form) ? deadline(form) : '';
    if (due && date) {
      const limit = strict(form) && first ? `${date}T${first}` : `${date}T${time}`;
      if (due > limit) say(deadlineField(form, due), strict(form) && first ? '투표 마감은 첫 항목 시간 전이어야 해요.' : '투표 마감은 시작 시간 전이어야 해요.');
      else if (openBox(form)?.checked && strict(form) && due <= now(form)) say(deadlineField(form, due), '투표 마감이 이미 지났어요. 지금 이후로 정해 주세요.');
    }
    return found;
  }
  const ruled = form => ['endTime', 'earlyTime', 'lateTime', 'deadline', 'deadlineTime', ...[...form.querySelectorAll('[data-option-time]')].map(input => input.name)];
  function check(form) {
    let found = problems(form);
    if (preset(form) && (found.deadline || found.deadlineTime)) {
      presetSettle(form, found);
      found = problems(form);
    } else presetSettle(form);
    for (const name of ruled(form)) {
      const target = field(form, name);
      if (!target) continue;
      const text = found[name] ?? '';
      if (target.validationMessage === text || (!text && !ruledMessage.has(target))) continue;
      target.setCustomValidity(text);
      if (text) ruledMessage.add(target); else ruledMessage.delete(target);
      // Already showing a reason: show the new one (or let the field's own check clear it).
      if (text && window.clubFormErrors?.shown(target)) window.clubFormErrors.show(target, text);
    }
  }
  const ruledMessage = new WeakSet();

  function note(form, text) {
    const anchor = field(form, demo(form) ? 'deadlineTime' : 'deadline')?.closest('label');
    if (!anchor) return;
    let line = anchor.querySelector('[data-deadline-note]');
    if (!text) return line?.remove();
    if (!line) {
      line = Object.assign(document.createElement('small'), { className: 'form-note' });
      line.setAttribute('data-deadline-note', '');
      line.setAttribute('role', 'status');
      anchor.append(line);
    }
    line.textContent = text;
  }
  // 마감 that is after the earliest option time (or the start, with none timed) or already gone moves to an hour before it
  // (or the next 10 minutes from now). Nothing moves when even that would not come before it (an event about to start):
  // the rule then says so at 저장.
  function fitDeadline(form, quiet = false) {
    if (form.dataset.form !== 'event' || !strict(form) || voteOff(form)) return;
    const date = value(form, 'date');
    const first = slotNames(form).map(name => value(form, name)).find(Boolean) || value(form, 'time');
    const due = deadline(form);
    if (!date || !first || !due) return;
    const gate = `${date}T${first}`;
    const current = now(form);
    const passed = due <= current && (!form.dataset.id || openBox(form)?.checked);
    if (due <= gate && !passed) return;
    let next = shift(gate, -60);
    if (next <= current) {
      const ahead = shift(current, 1);
      next = shift(ahead, (10 - Number(ahead.slice(15, 16))) % 10);
    }
    if (next > gate || next === due) return;
    setDeadline(form, next);
    if (!quiet) note(form, `마감을 ${Number(next.slice(5, 7))}월 ${Number(next.slice(8, 10))}일 ${next.slice(11, 16)}로 맞췄어요.`);
  }
  // 투표 마감 달력: no day after the event's.
  function limit(form) {
    const date = value(form, 'date');
    const target = field(form, 'deadline');
    if (form.dataset.form !== 'event' || !target || !date) return;
    target.max = target.type === 'datetime-local' ? `${date}T23:59` : date;
  }

  function follow(event) {
    const form = event.target.form;
    if (setting || !managed(form)) return;
    const name = event.target.name;
    const was = start.get(form) ?? {};
    note(form, '');
    if (preset(form) && ['date', 'time', 'deadlinePreset'].includes(name)) {
      if (presetStamp(form)) setDeadline(form, presetStamp(form));
    } else if (name === 'date' && was.date && value(form, 'date')) {
      const days = dayGap(was.date, value(form, 'date'));
      const due = deadline(form);
      if (days && due) setDeadline(form, `${addDays(due.slice(0, 10), days)}${due.slice(10)}`);
    }
    let kept = name === 'time' ? was.gaps : gaps(form);
    if (name === 'time' && was.time && value(form, 'time') && value(form, 'time') !== was.time) {
      for (const [other, gap] of Object.entries(was.gaps ?? {})) {
        put(form, nameOf(form, other), clock(Math.min(Math.max(minutes(value(form, 'time')) + gap, 0), 23 * 60 + 50)));
      }
    }
    if (!kept || !value(form, 'time')) kept = gaps(form);
    if (['date', 'time', 'endTime', 'earlyTime', 'lateTime', 'deadline', 'deadlineTime', 'pollOpen', 'open', 'voteEnabled', 'deadlinePreset'].includes(name)
      || event.target.matches('[data-option-time]')) fitDeadline(form);
    start.set(form, { date: value(form, 'date'), time: value(form, 'time'), saved: was.saved, gaps: kept });
    limit(form);
    check(form);
  }
  document.addEventListener('change', follow);

  // 투표 선택지 편집 (환씨 결정 2026-12-09, 2026-12-13 단순화, FLOW.md 17; the markup is worker/public/member-label.mjs
  // voteOptionsEditor). 투표 받기 shows or hides (and sends or not) the 투표 묶음: one list of 항목, the 참석 선택지 then the
  // 불참 줄 (data-none). + 항목 추가 up to four 참석 선택지, put in above the 불참 줄; × takes a row out unless it is the last
  // 참석 선택지 or has answers, which say so. The 불참 줄 can go too (+ 불참 넣기 brings it back as 불참). Rows are renumbered
  // (optionLabel-0 …) after each change.
  const editor = form => form.querySelector('[data-vote-options-editor]');
  const rows = form => [...form.querySelectorAll('.vote-option:not([data-none])')];
  const noneRow = form => form.querySelector('.vote-option[data-none]');
  let rowId = 0;
  function renumber(form) {
    const list = rows(form);
    list.forEach((row, index) => {
      row.dataset.row ??= `r${rowId++}`;
      row.querySelector('input[type="hidden"]').name = `optionKey-${index}`;
      row.querySelector('[data-option-label]').name = `optionLabel-${index}`;
      row.querySelector('[data-option-label]').setAttribute('aria-label', `${index + 1}번째 항목 이름`);
      row.querySelector('[data-option-time]').name = `optionTime-${index}`;
      row.querySelector('[data-option-time]').setAttribute('aria-label', `${index + 1}번째 항목 시간 (선택)`);
      row.querySelector('[data-vote-edit="remove"]').setAttribute('aria-label', `${row.querySelector('[data-option-label]').value.trim() ? `${row.querySelector('[data-option-label]').value.trim()} 항목` : `${index + 1}번째 항목`} 빼기`);
      row.querySelector('[data-vote-edit="remove"]').disabled = list.length === 1;
    });
    const none = noneRow(form);
    none?.querySelector('[data-vote-edit="remove"]').setAttribute('aria-label', `${none.querySelector('[data-option-label]').value.trim() || '불참'} 줄 빼기`);
    const add = form.querySelector('[data-vote-edit="add"]');
    if (add) add.hidden = list.length >= 4;
    const back = form.querySelector('[data-vote-edit="add-none"]');
    if (back) back.hidden = Boolean(none);
  }
  function sayVote(form, text) {
    const line = form.querySelector('[data-vote-note]');
    if (!line) return;
    line.textContent = text;
    line.hidden = !text;
  }
  function blank(form) {
    const row = rows(form)[0].cloneNode(true);
    delete row.dataset.row;
    row.dataset.key = '';
    row.dataset.answered = '0';
    row.querySelector('input[type="hidden"]').value = '';
    for (const input of row.querySelectorAll('[data-option-label], [data-option-time]')) {
      input.value = '';
      input.setCustomValidity('');
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
    row.querySelectorAll('.field-problem, .field-error, [data-input-hint]').forEach(node => node.remove());
    // The copied 고르기 칸 has no listeners: it goes, and the time field is made one again as the row is added.
    row.querySelectorAll('.form-picker, .picker-popup').forEach(node => node.remove());
    for (const input of row.querySelectorAll('.picker-native')) {
      input.classList.remove('picker-native');
      input.removeAttribute('tabindex');
      input.removeAttribute('aria-hidden');
    }
    return row;
  }
  function refuse(form, answered) {
    const names = answered.map(row => `"${row.querySelector('[data-option-label]').value.trim() || '이름 없는 항목'}"`).join(', ');
    sayVote(form, `${names}에 응답이 있어 지울 수 없어요. ${answered.some(row => row.hasAttribute('data-none')) ? '이름만' : '이름과 시간만'} 고칠 수 있어요.`);
    return false;
  }
  function voteEdit(event) {
    const form = event.target.form ?? event.target.closest?.('form');
    if (!managed(form) || !editor(form)) return;
    const name = event.target.name ?? '';
    if (name === 'voteEnabled') {
      // 참석 응답이 있는 투표는 끌 수 없다 (적대적 검증 M2; the server refuses it too): the check comes back on and says why.
      if (!event.target.checked && rows(form).some(row => Number(row.dataset.answered) > 0)) {
        event.target.checked = true;
        sayVote(form, '참석 응답이 있어 투표를 끌 수 없어요. 투표를 그만 받으려면 일정 메뉴의 투표 마감을 쓰세요.');
        form.querySelector('[data-vote-note]')?.scrollIntoView({ block: 'nearest' });
        return;
      }
      const settings = form.querySelector('[data-vote-settings]');
      settings.disabled = settings.hidden = !event.target.checked;
      const off = form.querySelector('.vote-off-note');
      if (off) off.hidden = event.target.checked;
      sayVote(form, '');
      // The 마감 cells read the fieldset's state again (segment refresh).
      setting = true;
      try {
        field(form, 'deadlinePreset')?.dispatchEvent(new Event('change', { bubbles: true }));
      } finally { setting = false; }
      if (event.target.checked) {
        if (preset(form) && presetStamp(form)) setDeadline(form, presetStamp(form));
        fitDeadline(form);
        check(form);
      }
      return;
    }
    if (event.target.matches?.('[data-option-label], [data-option-time]') && !setting) {
      sayVote(form, '');
      renumber(form);
    }
  }
  document.addEventListener('change', voteEdit);
  document.addEventListener('click', event => {
    const control = event.target.closest?.('[data-vote-edit]');
    const form = control?.form ?? control?.closest('form');
    if (!control || !managed(form)) return;
    sayVote(form, '');
    const list = form.querySelector('[data-vote-options]');
    if (control.dataset.voteEdit === 'add') {
      if (rows(form).length >= 4) return;
      const row = list.insertBefore(blank(form), noneRow(form));
      renumber(form);
      row.querySelector('[data-option-label]').focus();
      return;
    }
    if (control.dataset.voteEdit === 'add-none') {
      if (noneRow(form)) return;
      list.append(form.querySelector('[data-vote-none-row]').content.firstElementChild.cloneNode(true));
      renumber(form);
      noneRow(form).querySelector('[data-option-label]').focus();
      return;
    }
    const row = control.closest('.vote-option');
    const none = row.hasAttribute('data-none');
    if (!none && rows(form).length === 1) return;
    if (Number(row.dataset.answered) > 0) return refuse(form, [row]);
    const next = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    renumber(form);
    start.set(form, { ...start.get(form), gaps: gaps(form) });
    fitDeadline(form);
    check(form);
    (next?.querySelector('[data-option-label]') ?? form.querySelector(none ? '[data-vote-edit="add-none"]' : '[data-vote-edit="add"]'))?.focus();
  });

  function prepare(form) {
    if (!managed(form) || start.has(form)) return;
    if (editor(form)) renumber(form);
    // A new event starts on 하루 전; when that is already gone (an event for tomorrow morning), on 3시간 전 if that is not.
    if (!form.dataset.id && preset(form) === 1440 && presetStamp(form) && presetStamp(form) <= now(form)) {
      const select = presetField(form);
      select.value = '180';
      if (presetStamp(form) <= now(form)) select.value = '1440';
      setting = true;
      try { select.dispatchEvent(new Event('change', { bubbles: true })); } finally { setting = false; }
    }
    if (preset(form) && presetStamp(form)) setDeadline(form, presetStamp(form));
    remember(form);
    limit(form);
    // A new event opens with a 마감 that fits (the default day-before 15:30 can be gone on a Saturday evening).
    if (!form.dataset.id) fitDeadline(form);
    check(form);
  }
  const scan = root => root instanceof Element && (root.matches('form[data-form]') ? [root] : root.querySelectorAll('form[data-form]')).forEach(prepare);
  scan(document.body);
  new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true });
  // "Now" moves while the window is open: the rules run again as 만들기·저장 is pressed (before the browser's own check).
  document.addEventListener('click', event => {
    const form = event.target.closest?.('button[type="submit"]')?.form;
    if (managed(form)) check(form);
  }, true);

  // A refusal from the server names its field by its words (worker/api.mjs validateEvent and friends).
  const words = [[/출석 체크를 끌 수/, 'attendanceEnabled'], [/투표를 끌 수/, 'voteEnabled'], [/투표 마감/, 'deadline'], [/종료 시간/, 'endTime'], [/항목 시간/, 'optionTime'], [/항목|불참/, 'optionLabel'], [/후발/, 'lateTime'], [/선발/, 'earlyTime'],
    [/지금 이후|시작 시간/, 'time'], [/날짜/, 'date'], [/정원/, 'capacity'], [/제목/, 'title'], [/장소/, 'place'], [/종류/, 'kind']];
  window.clubEventTimes = {
    fieldFor(form, message) {
      const name = words.find(([pattern]) => pattern.test(message))?.[1];
      if (name === 'optionTime') return [...form.querySelectorAll('[data-option-time]')].find(input => input.value)?.name ?? 'time';
      if (name === 'optionLabel') return form.querySelector('[data-option-label]')?.name;
      return name === 'deadline' ? deadlineField(form) : name;
    },
  };
})();

// 입력 도우미 (사용자 요청 2026-11-29, DESIGN.md UX 점검표 18 포스텔의 법칙: 입력은 너그럽게, 결과는 깔끔하게). One listener
// for the club forms of the 가상 체험 and the live app; it only tidies what is typed, the server still checks.
(() => {
  // 전화번호: digits in, dashes put in while typing ("01012345678" → 010-1234-5678), the way the server keeps it
  // (worker/api.mjs memberPhone: 2 digits for 02, 4 for 050x, 3 otherwise, the last 4 apart). "+82 …" is left to the server.
  function phoneText(digits) {
    const head = digits.startsWith('02') ? 2 : /^050\d/.test(digits) ? 4 : 3;
    const rest = digits.slice(head);
    if (!rest) return digits;
    if (rest.length <= 4) return `${digits.slice(0, head)}-${rest}`;
    // 010 is always 3-4-4, so a number half typed does not jump from 3 to 4 in the middle.
    const middle = digits.startsWith('010') ? 4 : rest.length >= 7 ? rest.length - 4 : head === 3 && digits.startsWith('01') ? 4 : 3;
    return [digits.slice(0, head), rest.slice(0, middle), rest.slice(middle)].filter(Boolean).join('-');
  }
  // The caret stays after the same kept letter it was after, wherever dashes came or letters went. drop: what is not kept.
  function rewrite(field, text, drop) {
    if (field.value === text) return;
    const before = field.value.slice(0, field.selectionStart ?? field.value.length).replace(drop, '').length;
    const dropped = new RegExp(drop.source);
    field.value = text;
    let caret = 0;
    for (let seen = 0; caret < text.length && seen < before; caret++) if (!dropped.test(text[caret])) seen++;
    if (document.activeElement === field) field.setSelectionRange(caret, caret);
  }
  // 이름: 한글만 (사용자 요청). Letters, digits, marks and spaces are left out as they are typed, with a line saying so;
  // a name kept before this rule stays as it is until it is typed in again.
  const notHangul = /[^가-힣ㄱ-ㅎㅏ-ㅣ]/g;
  function hint(field, text) {
    let note = field.parentElement.querySelector('[data-input-hint]');
    if (!text) return note?.remove();
    if (!note) {
      note = Object.assign(document.createElement('small'), { className: 'form-note' });
      note.setAttribute('data-input-hint', '');
      note.setAttribute('role', 'status');
      field.after(note);
    }
    note.textContent = text;
  }
  function tidy(field) {
    if (field.matches('input[name="phone"]') && !field.value.includes('+')) {
      rewrite(field, phoneText(field.value.replace(/\D/g, '').slice(0, 11)), /\D/g);
    } else if (field.matches('input[name="birthday"], input[inputmode="numeric"][pattern^="[0-9]{6}"]')) {
      rewrite(field, field.value.replace(/\D/g, ''), /\D/g);
    } else if (field.matches('form[data-form="member"] input[name="name"]')) {
      const kept = field.value.replace(notHangul, '');
      hint(field, kept === field.value ? '' : '이름은 한글로만 적을 수 있어요.');
      rewrite(field, kept, notHangul);
    }
  }
  document.addEventListener('input', event => {
    if (event.target instanceof HTMLInputElement && !event.isComposing) tidy(event.target);
  });
  // A Hangul keyboard sends its last letter when the composing ends.
  document.addEventListener('compositionend', event => {
    if (event.target instanceof HTMLInputElement) tidy(event.target);
  });
  // 생년월일: 8 digits (19900102) are as good as 6; the field keeps the 6 it asks for once it is left.
  document.addEventListener('change', event => {
    const field = event.target;
    if (field instanceof HTMLInputElement && field.matches('input[name="birthday"]') && /^(?:19|20)\d{6}$/.test(field.value)) {
      field.value = field.value.slice(2);
    }
  });
})();

// 신청 정원 버튼 칸 (환씨 결정 2026-12-10, FLOW.md 19; the markup is worker/public/member-label.mjs capacityStepper): −·+
// move the number one by one, never under 1 nor over the server's limit; a typed number is kept in the same range as it is
// left. 정원 설정 (2026-12-13) off hides the number and its buttons and turns them off (a disabled field is not sent: no
// 정원); on shows them again with the number it had (20 when none).
(() => {
  const parts = box => ({ input: box.querySelector('[data-stepper-input]'), buttons: [...box.querySelectorAll('[data-step]')] });
  const fit = (input, number) => Math.min(Math.max(Math.round(number), 1), Number(input.dataset.max) || 10000);
  // − off at 1, + off at the limit, both off while 정원 설정 is off. A button turned off under the finger hands its
  // focus to the number, so the keyboard does not drop to the page.
  function bounds(box) {
    const { input, buttons } = parts(box);
    const number = Number(input.value.trim());
    for (const button of buttons) {
      const off = input.disabled || (/^\d+$/.test(input.value.trim())
        && (Number(button.dataset.step) < 0 ? number <= 1 : number >= (Number(input.dataset.max) || 10000)));
      if (off && document.activeElement === button && !input.disabled) input.focus();
      button.disabled = off;
    }
  }
  function set(input, number) {
    const next = String(fit(input, number));
    if (input.value === next) return;
    input.value = next;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-step]');
    const box = button?.closest('[data-stepper]');
    if (!box || button.disabled) return;
    const { input } = parts(box);
    if (input.disabled) return;
    set(input, (Number(input.value) || 0) + Number(button.dataset.step));
    bounds(box);
  });
  document.addEventListener('input', event => {
    const box = event.target.closest?.('[data-stepper]');
    if (box && event.target.matches('[data-stepper-input]')) bounds(box);
  });
  document.addEventListener('change', event => {
    const target = event.target;
    const box = target.closest?.('[data-stepper]');
    if (!box) return;
    const { input, buttons } = parts(box);
    if (target === input && /^\d+$/.test(input.value.trim())) set(input, Number(input.value.trim()));
    if (target.matches('[data-stepper-on]')) {
      input.disabled = !target.checked;
      const body = box.querySelector('[data-stepper-body]');
      if (body) body.hidden = !target.checked;
      if (target.checked && !/^\d+$/.test(input.value.trim())) input.value = '20';
      const waiting = box.querySelector('[data-stepper-waiting]');
      if (waiting) waiting.hidden = target.checked;
    }
    bounds(box);
  });
})();
