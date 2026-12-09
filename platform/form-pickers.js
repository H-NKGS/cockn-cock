(() => {
  // Keep the native control as the source of truth for form values and constraints.
  const selector = 'select, input:is([type=date], [type=time], [type=datetime-local])';
  if (!HTMLElement.prototype.showPopover) return;

  const repositioners = new WeakMap();
  function repositionOpen(event) {
    const popup = document.querySelector('.picker-popup:popover-open');
    if (popup && (!(event.target instanceof Node) || !popup.contains(event.target))) repositioners.get(popup)?.();
  }
  window.addEventListener('resize', repositionOpen);
  document.addEventListener('scroll', repositionOpen, true);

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
    const now = () => demo ? window.clubModel.demoNow
      : new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(new Date()).replace(' ', 'T');
    // 새 일정은 지금 이후로만 (사용자 결정 2026-11-29): its date and start time. 일정 수정 (data-id) keeps past records editable.
    if (['date', 'time'].includes(field.name)) return form.dataset.id ? '' : now();
    if (!['deadline', 'deadlineTime'].includes(field.name)) return '';
    if (!(demo ?? form.elements.namedItem('open'))?.checked) return '';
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

  function clockChoices(label, count, step, selected, onPick) {
    const group = make('div', '', { class: 'picker-clock-group' });
    const options = make('div', '', { class: 'picker-clock-options', role: 'group', 'aria-label': label });
    group.append(make('strong', label), options);
    // The steps, plus a value already saved off them (23:59 from before the pickers), so keeping it needs no change.
    const values = Array.from({ length: count }, (_, index) => two(index * step));
    if (selected && !values.includes(selected)) values.push(selected);
    for (const value of values.sort()) {
      const choice = button(value, { 'aria-label': value + label, 'aria-pressed': String(value === selected) });
      choice.addEventListener('click', () => {
        options.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
        choice.setAttribute('aria-pressed', 'true');
        onPick(value);
      });
      options.append(choice);
    }
    return group;
  }

  function positionPopup(popup, trigger, wrapper) {
    const field = trigger.getBoundingClientRect();
    const viewport = document.documentElement;
    const height = viewport.clientHeight;
    const below = height - field.bottom - 8;
    const above = field.top - 8;
    // As wide as the field, but never narrower than 240px (a narrow trigger made a column one letter wide, 2026-11-29)
    // and kept inside the screen: a popup wider than its trigger is pulled left from the right edge.
    const width = Math.min(Math.max(field.width, 240), viewport.clientWidth - 16);
    popup.style.width = width + 'px';
    popup.style.maxHeight = '';
    const naturalHeight = popup.offsetHeight;
    const flip = below < naturalHeight && above > below;
    // The list floats 4px off the field as a box of its own (그리팅 방식, 입력칸 시안 3차): the field keeps its edge and the
    // list lifts on a faint ring and soft shadows (styles.css), so the open picker is never one dark frame.
    const gap = 4;
    wrapper.dataset.side = flip ? 'above' : 'below';
    popup.style.maxHeight = Math.max(0, Math.min(naturalHeight, (flip ? above : below) - gap)) + 'px';
    popup.style.left = Math.max(8, Math.min(field.left, viewport.clientWidth - width - 8)) + 'px';
    popup.style.top = (flip ? field.top - popup.offsetHeight - gap : field.bottom + gap) + 'px';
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
    const items = [...group.querySelectorAll(days ? 'button' : current.classList.contains('picker-option') ? '.picker-option' : 'button')];
    const index = items.indexOf(current);
    const step = { ArrowDown: days ? 7 : 1, ArrowUp: days ? -7 : -1, ArrowRight: days ? 1 : 0, ArrowLeft: days ? -1 : 0 }[event.key];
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
    if (!(field instanceof HTMLSelectElement) || field.multiple || !field.closest('label.form-field')) return null;
    const choices = [...field.options].filter(option => !option.hidden && !(field.required && option.value === ''));
    const words = choices.map(option => option.label.trim());
    return choices.length >= 2 && choices.length <= 3 && words.every(word => word.length <= 6) && words.join('').length <= 14 ? choices : null;
  }

  // The cells are radios (one tab stop, ←→↑↓ move and choose, Home and End); the select stays the form's value, so saving,
  // its rules and the page's change handlers are as before.
  function segment(field, name, choices) {
    const group = make('span', '', { class: 'form-segment', role: 'radiogroup', 'aria-label': name });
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
    refresh();
  }

  function enhance(field) {
    if (field.nextElementSibling?.classList.contains('form-picker')) return;
    const select = field instanceof HTMLSelectElement;
    const date = field.type !== 'time';
    const time = field.type !== 'date';
    const name = field.getAttribute('aria-label') || field.labels?.[0]?.querySelector('span')?.textContent || '값 선택';
    const choices = segmentChoices(field);
    if (choices) return segment(field, name, choices);
    // 입력칸 시안 v1: the 고르기 칸 is the same box as a text field, its name on the label above and only the value inside (it
    // was "일정 종류 / 정기" on two lines in the 일정 창).
    const trigger = button('', { class: 'picker-trigger', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' });
    const display = trigger;
    const popup = make('div', '', { class: 'picker-popup', popover: 'auto', role: 'dialog', 'aria-label': name });
    const wrapper = make('span', '', { class: 'form-picker' });
    const problem = make('span', '', { class: 'picker-problem', role: 'status' });
    wrapper.append(trigger, problem, popup);
    field.after(wrapper);
    field.classList.add('picker-native');
    field.tabIndex = -1;
    field.setAttribute('aria-hidden', 'true');

    function refresh() {
      const value = (select ? field.selectedOptions[0]?.label : pickedValue(field.value, field.type)) || '선택하세요';
      display.textContent = value;
      trigger.toggleAttribute('data-empty', !field.value && (!select || field.required));
      trigger.setAttribute('aria-label', name + ' ' + value);
      trigger.disabled = field.matches(':disabled') || field.readOnly;
    }
    function commit(value) {
      field.value = value;
      popup.hidePopover();
      trigger.removeAttribute('aria-invalid');
      trigger.removeAttribute('aria-describedby');
      problem.textContent = '';
      refresh();
      trigger.focus({ preventScroll: true });
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    field.addEventListener('focus', () => trigger.focus());
    field.addEventListener('change', refresh);
    const position = () => positionPopup(popup, trigger, wrapper);
    repositioners.set(popup, position);
    popup.addEventListener('beforetoggle', event => {
      trigger.setAttribute('aria-expanded', String(event.newState === 'open'));
    });
    popup.addEventListener('focusout', event => {
      if (event.relatedTarget instanceof Node && !popup.contains(event.relatedTarget) && popup.matches(':popover-open')) popup.hidePopover();
    });
    popup.addEventListener('keydown', moveWithin);
    // Pressing the button of an open picker: the press closes it as a click outside would, so the click that follows must
    // not open it again.
    let openAtPress = false;
    trigger.addEventListener('pointerdown', () => { openAtPress = popup.matches(':popover-open'); });
    trigger.addEventListener('click', () => {
      const wasOpen = openAtPress || popup.matches(':popover-open');
      openAtPress = false;
      if (wasOpen) {
        if (popup.matches(':popover-open')) popup.hidePopover();
        return;
      }
      const close = button('×', { class: 'icon-button picker-close', 'aria-label': '닫기' });
      close.addEventListener('click', () => { popup.hidePopover(); trigger.focus(); });
      const header = make('div', '', { class: 'picker-heading' });
      header.append(make('strong', name), close);
      popup.replaceChildren(header);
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
        if (date) calendar(popup, day, value => {
          day = value;
          refreshClock?.();
          if (!time) commit(day);
        }, minDay, field.max.slice(0, 10));
        if (time) {
          let [hour = '', minute = ''] = (clock || '').split(':');
          const apply = button('선택 적용', { class: 'btn btn-secondary' });
          const error = make('p', '', { role: 'status' });
          const row = make('div', '', { class: 'picker-clock' });
          const hours = clockChoices('시', 24, 1, hour, value => { hour = value; refreshClock(); });
          const minutes = clockChoices('분', 6, 10, minute, value => { minute = value; });
          refreshClock = () => {
            const start = voteStart(field);
            const dateValue = date ? day : dayOf(field);
            for (const choice of hours.querySelectorAll('button')) {
              choice.disabled = Boolean(start && dateValue && `${dateValue}T${choice.textContent}:50` <= start);
            }
            for (const choice of minutes.querySelectorAll('button')) {
              choice.disabled = Boolean(start && dateValue && hour && `${dateValue}T${hour}:${choice.textContent}` <= start);
            }
          };
          row.append(hours, minutes);
          refreshClock();
          popup.append(row, apply, error);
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
      popup.showPopover({ source: trigger });
      position();
      for (const options of popup.querySelectorAll('.picker-clock-options')) {
        const current = options.querySelector('[aria-pressed=true]');
        if (current) options.scrollTop = current.offsetTop - (options.clientHeight - current.offsetHeight) / 2;
      }
      // The chosen value, else the first one that can be chosen (not ×), so ↑↓ and a first letter work at once.
      (popup.querySelector('[aria-pressed=true]:enabled') || popup.querySelector('.picker-option:enabled, .picker-days button:enabled, .picker-clock-options button:enabled')
        || popup.querySelector('button')).focus({ preventScroll: true });
    });
    refresh();
    if (document.activeElement === field) trigger.focus();
  }

  function scan(root) {
    if (!(root instanceof Element)) return;
    if (root.matches(selector)) enhance(root);
    root.querySelectorAll(selector).forEach(enhance);
  }
  scan(document.body);
  new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(scan);
  }).observe(document.body, { childList: true, subtree: true });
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
  function show(field) {
    const note = slot(field, true);
    if (!note) return;
    note.id ||= `field-error-${++serial}`;
    note.textContent = reason(field);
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
    setTimeout(() => { if (shown(field) && field.validity.valid) clear(field); });
  });
  document.addEventListener('change', event => {
    const field = event.target;
    if (inScope(field)) setTimeout(() => { if (shown(field) && field.validity.valid) clear(field); });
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
