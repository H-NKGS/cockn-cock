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
    wrapper.dataset.side = flip ? 'above' : 'below';
    popup.style.maxHeight = Math.max(0, Math.min(naturalHeight, flip ? above : below)) + 'px';
    popup.style.left = Math.max(8, Math.min(field.left, viewport.clientWidth - width - 8)) + 'px';
    popup.style.top = (flip ? field.top - popup.offsetHeight : field.bottom) + 'px';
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
      for (const trigger of document.querySelectorAll('.picker-trigger[aria-invalid=true]')) {
        const wrapper = trigger.closest('.form-picker');
        if (!wrapper?.previousElementSibling?.validity?.valid) continue;
        trigger.removeAttribute('aria-invalid');
        const problem = wrapper.querySelector('.picker-problem');
        if (problem) problem.textContent = '';
      }
    });
  }
  document.addEventListener('input', settle);
  document.addEventListener('change', settle);

  function enhance(field) {
    if (field.nextElementSibling?.classList.contains('form-picker')) return;
    const select = field instanceof HTMLSelectElement;
    const date = field.type !== 'time';
    const time = field.type !== 'date';
    const name = field.getAttribute('aria-label') || field.labels?.[0]?.querySelector('span')?.textContent || '값 선택';
    const trigger = button('', { class: 'picker-trigger', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' });
    const schedule = field.form?.dataset.form === 'event';
    const display = schedule ? make('strong', '', { class: 'picker-value' }) : trigger;
    if (schedule) trigger.append(make('span', name, { class: 'picker-caption' }), display);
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
      trigger.setAttribute('aria-label', name + ' ' + value);
      trigger.disabled = field.matches(':disabled') || field.readOnly;
    }
    function commit(value) {
      field.value = value;
      popup.hidePopover();
      trigger.removeAttribute('aria-invalid');
      problem.textContent = '';
      refresh();
      trigger.focus({ preventScroll: true });
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    field.addEventListener('focus', () => trigger.focus());
    field.addEventListener('change', refresh);
    field.addEventListener('invalid', event => {
      event.preventDefault();
      trigger.setAttribute('aria-invalid', 'true');
      problem.textContent = field.validationMessage;
      trigger.focus();
    });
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
