/*
 * app.js
 * Everything the visitor sees and does: drawing the page and reacting to
 * clicks, typing and the keyboard. The task data itself lives in tasks.js.
 */
(function () {
  'use strict';

  const Tasks = window.Tasks;

  /* ---------- Things you may want to change ---------- */

  const LOCALE = 'en-GB';   // how the names of days and months are written
  const UNDO_SECONDS = 8;   // how long "Undo" stays on screen
  const STATUS_NAMES = { todo: 'To do', doing: 'In progress', done: 'Done' };

  /* ---------- Page elements and state ---------- */

  const byId = (id) => document.getElementById(id);
  const page = {
    summary: byId('summary'),
    notice: byId('notice'),
    search: byId('search'),
    week: byId('week'),
    addForm: byId('add-form'),
    more: byId('more'),
    list: byId('list'),
    scope: byId('scope'),
    filters: byId('filters'),
    groups: byId('groups'),
    toast: byId('toast'),
    announcer: byId('announcer')
  };

  let tasks = [];

  // What the visitor is looking at. "editing" holds what they have typed so far.
  const view = { status: 'all', query: '', day: '', editing: null };

  /* ---------- Small helpers ---------- */

  // Builds an element. Text is always added as text, never as HTML.
  function el(tag, attributes = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
      if (value !== false) node.setAttribute(name, value === true ? '' : value);
    }
    node.append(...children.filter(Boolean));
    return node;
  }

  function count(number, word) {
    return `${number} ${word}${number === 1 ? '' : 's'}`;
  }

  // "Tue 29 Dec", or "Tuesday 29 December". The year appears for far-away dates.
  function formatDate(iso, style = 'short') {
    const date = Tasks.fromISO(iso);
    const part = (name) => date.toLocaleDateString(LOCALE, { [name]: style });
    const daysAway = Math.abs(date - Tasks.fromISO(Tasks.today())) / 86400000;
    const text = `${part('weekday')} ${date.getDate()} ${part('month')}`;
    return daysAway > 180 ? `${text} ${date.getFullYear()}` : text;
  }

  // Interactive elements carry a data-key, so focus can return to them after a redraw.
  function focusOn(key) {
    const target = document.querySelector(`[data-key="${CSS.escape(key)}"]`) || page.list;
    target.focus({ preventScroll: true });
    return target;
  }

  /* ---------- Drawing the page ---------- */

  function render() {
    clearTimeout(finishTimer);
    const active = document.activeElement;
    const key = active.dataset.key;
    const caret = key ? active.selectionStart : null;

    renderSummary();
    renderWeek();
    renderFilters();
    renderScope();
    renderGroups();

    if (key && !active.isConnected) {
      const target = focusOn(key);
      if (Number.isInteger(caret) && target.dataset.key === key) target.setSelectionRange(caret, caret);
    }
  }

  function renderSummary() {
    const now = Tasks.today();
    const open = tasks.filter((task) => task.status !== 'done');
    const due = open.filter((task) => task.due === now).length;
    const late = open.filter((task) => task.due && task.due < now).length;
    let text = 'Nothing due today';
    if (due) text = `${count(due, 'task')} due today` + (late ? `, ${late} overdue` : '');
    else if (late) text = `${count(late, 'task')} overdue`;
    page.summary.textContent = `${formatDate(now, 'long')}. ${text}.`;
  }

  let drawnCounts = {};

  function renderWeek() {
    const now = Tasks.today();
    const counts = {};
    const cells = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const day = Tasks.addDays(now, offset);
      const date = Tasks.fromISO(day);
      const open = tasks.filter((task) => task.status !== 'done' && task.due === day).length;
      const name = offset === 0 ? 'Today' : date.toLocaleDateString(LOCALE, { weekday: 'short' });
      counts[day] = open;
      cells.push(el('li', {},
        el('button', {
          type: 'button',
          class: offset === 0 ? 'day is-today' : 'day',
          'data-day': day,
          'data-key': `day:${day}`,
          'aria-pressed': String(view.day === day),
          'aria-label': `${formatDate(day, 'long')}, ${count(open, 'open task')}`
        },
        el('span', { class: 'day-name' }, name),
        el('span', { class: 'day-number' }, String(date.getDate())),
        tally(open, drawnCounts[day]))));
    }
    page.week.replaceChildren(...cells);
    drawnCounts = counts;
  }

  // Tally marks: four strokes, then a fifth that crosses them.
  // Strokes added since the last redraw are drawn in with a short animation.
  function tally(number, before = number) {
    if (number === 0) return null;
    if (number > 10) return el('span', { class: 'tally-number' }, count(number, 'task'));
    const strokes = ['M3 2.5 2.4 16', 'M8.2 1.8 7.8 15.6', 'M13 2.4 13.3 16.2', 'M18.2 2 17.8 15.8', 'M.8 12.6 20.8 5'];
    const widths = [-4, 5.5, 10.5, 15.5, 20.5];
    const width = Math.floor(number / 5) * 26 + widths[number % 5];
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'tally');
    svg.setAttribute('viewBox', `0 0 ${width} 18`);
    svg.setAttribute('width', width);
    svg.setAttribute('height', 18);
    svg.setAttribute('aria-hidden', 'true');
    for (let index = 0; index < number; index += 1) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', strokes[index % 5]);
      path.setAttribute('transform', `translate(${Math.floor(index / 5) * 26} 0)`);
      path.setAttribute('pathLength', '1');
      if (index >= before) path.setAttribute('class', 'is-new');
      svg.append(path);
    }
    return svg;
  }

  function renderFilters() {
    const { query, day } = view;
    const inView = tasks.filter((task) => Tasks.matches(task, { query, day }));
    page.filters.replaceChildren(...['all', ...Tasks.STATUSES].map((status) => {
      const number = inView.filter((task) => Tasks.matches(task, { status })).length;
      return el('button', {
        type: 'button',
        class: 'filter',
        'data-status': status,
        'data-key': `filter:${status}`,
        'aria-pressed': String(view.status === status)
      },
      status === 'all' ? 'All' : STATUS_NAMES[status], ' ',
      el('span', { class: 'filter-count' }, String(number)));
    }));
  }

  function renderScope() {
    page.scope.hidden = !view.day;
    page.scope.replaceChildren(...(view.day ? [
      el('p', {}, `Due ${formatDate(view.day, 'long')}`),
      el('button', { type: 'button', class: 'text-button', 'data-action': 'all-days' }, 'Show all days')
    ] : []));
  }

  function renderGroups() {
    const editingId = view.editing ? view.editing.id : '';
    const visible = tasks.filter((task) => task.id === editingId || Tasks.matches(task, view));
    if (visible.length === 0) {
      page.groups.replaceChildren(emptyMessage());
      return;
    }
    page.groups.replaceChildren(...Tasks.group(visible).map((group) =>
      el('section', { class: `group group-${group.id}`, 'aria-labelledby': `group-${group.id}` },
        el('div', { class: 'group-head' },
          el('h3', { id: `group-${group.id}` }, el('span', {}, group.name)),
          group.id === 'done' && el('button', {
            type: 'button', class: 'text-button', 'data-action': 'delete-done'
          }, `Delete ${count(group.tasks.length, 'done task')}`)),
        el('ul', {}, ...group.tasks.map((task) =>
          (task.id === editingId ? editRow(task) : taskRow(task)))))));
  }

  function statusSelect(attributes, value) {
    const select = el('select', attributes,
      ...Tasks.STATUSES.map((status) => el('option', { value: status }, STATUS_NAMES[status])));
    select.value = value;
    return select;
  }

  function taskRow(task) {
    const box = el('input', {
      type: 'checkbox', 'data-action': 'toggle', 'data-key': `toggle:${task.id}`, 'aria-label': `Done: ${task.title}`
    });
    box.checked = task.status === 'done';
    box.indeterminate = task.status === 'doing';

    return el('li', { class: `task is-${task.status}`, 'data-id': task.id },
      el('label', { class: 'task-check' }, box),
      el('div', { class: 'task-text' },
        el('p', { class: 'task-title', dir: 'auto' }, el('span', {}, task.title)),
        task.note && el('p', { class: 'task-note', dir: 'auto' }, task.note)),
      el('div', { class: 'task-meta' },
        task.due
          ? el('time', { class: 'task-date', datetime: task.due }, formatDate(task.due))
          : el('span', { class: 'task-date is-empty' }),
        statusSelect({
          class: 'task-status', 'data-action': 'status', 'data-key': `status:${task.id}`, 'aria-label': `Status of ${task.title}`
        }, task.status),
        el('button', {
          type: 'button', class: 'text-button', 'data-action': 'edit', 'data-key': `edit:${task.id}`, 'aria-label': `Edit ${task.title}`
        }, 'Edit'),
        el('button', {
          type: 'button', class: 'text-button', 'data-action': 'delete', 'data-key': `delete:${task.id}`, 'aria-label': `Delete ${task.title}`
        }, 'Delete')));
  }

  function editRow(task) {
    const draft = view.editing;
    const field = (name, label, control) => el('div', { class: `field field-${name}` },
      el('label', { for: `edit-${name}` }, label),
      control,
      el('p', { id: `edit-${name}-error`, class: 'field-error', hidden: true }));
    const shared = (name) => ({
      id: `edit-${name}`, name, 'data-key': `edit-${name}`, 'aria-describedby': `edit-${name}-error`
    });

    return el('li', { class: 'task is-editing', 'data-id': task.id },
      el('form', { class: 'edit', 'aria-label': `Edit ${task.title}`, novalidate: true },
        field('title', 'Task', el('input', {
          ...shared('title'), type: 'text', value: draft.title, maxlength: 120, autocomplete: 'off', dir: 'auto'
        })),
        field('due', 'Due date', el('input', {
          ...shared('due'), type: 'date', value: draft.due, max: '9999-12-31'
        })),
        field('status', 'Status', statusSelect(shared('status'), draft.status)),
        field('note', 'Note', el('textarea', {
          ...shared('note'), rows: 2, maxlength: 500, dir: 'auto'
        }, draft.note)),
        el('div', { class: 'edit-buttons' },
          el('button', { type: 'submit', class: 'button', 'data-key': 'edit-save' }, 'Save changes'),
          el('button', { type: 'button', class: 'button button-quiet', 'data-action': 'cancel', 'data-key': 'edit-cancel' }, 'Cancel'))));
  }

  function emptyMessage() {
    const { status, query, day } = view;
    const what = { all: 'tasks', todo: 'tasks to do', doing: 'tasks in progress', done: 'finished tasks' }[status];
    let text;
    if (tasks.length === 0) text = 'No tasks yet. Add your first one with the form, or look around with a few samples.';
    else if (query.trim()) text = `No ${what} match “${query.trim()}”.`;
    else if (day) text = `No ${what} due on ${formatDate(day, 'long')}.`;
    else if (status === 'doing') text = 'Nothing in progress. Set a task to “In progress” when you start it.';
    else if (status === 'done') text = 'Nothing finished yet. Tick a task when it is done.';
    else text = 'Nothing left to do.';
    return el('div', { class: 'empty' },
      el('p', {}, text),
      tasks.length === 0
        ? el('button', { type: 'button', class: 'button button-quiet', 'data-action': 'samples' }, 'Load sample tasks')
        : el('button', { type: 'button', class: 'button button-quiet', 'data-action': 'show-all' }, 'Show all tasks'));
  }

  /* ---------- Messages ---------- */

  function showNotice(problem) {
    page.notice.textContent = {
      blocked: 'This browser is not saving your tasks, so they will be gone when you close the page. Leave private browsing, or free some disk space, then reload.',
      unreadable: 'The saved tasks could not be read, so the list starts empty. The old data is still in this browser, under “task-manager.tasks.unreadable”.'
    }[problem] || '';
    page.notice.hidden = !problem;
  }

  let toastTimer;
  let undoAction = null;

  function showToast(message, undo = null) {
    undoAction = undo;
    page.announcer.textContent = message;
    page.toast.replaceChildren(...[
      el('p', { dir: 'auto' }, message),
      undo && el('button', { type: 'button', class: 'text-button', 'data-key': 'undo' }, 'Undo')
    ].filter(Boolean));
    page.toast.hidden = false;
    startToastTimer();
  }

  function startToastTimer() {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, UNDO_SECONDS * 1000);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    undoAction = null;
    page.toast.hidden = true;
  }

  function undo() {
    const action = undoAction;
    hideToast();
    if (!action) return;
    action();
    page.announcer.textContent = 'Undone.';
    page.list.focus({ preventScroll: true });
  }

  /* ---------- Changing tasks ---------- */

  function commit(next, redraw = render) {
    tasks = next;
    showNotice(Tasks.save(tasks) ? '' : 'blocked');
    redraw();
  }

  function addTask(fields) {
    const task = Tasks.clean(fields);
    if (!Tasks.matches(task, view)) showAll();
    commit(tasks.concat(task));
    showToast(`Added “${task.title}”.`);
  }

  let finishTimer;

  function setStatus(id, status) {
    const task = tasks.find((entry) => entry.id === id);
    if (!task || task.status === status) return;
    const next = Tasks.update(tasks, id, { status });
    if (status !== 'done') {
      commit(next);
      return;
    }
    // Strike the title through first, then move the row down to "Done".
    const row = page.groups.querySelector(`[data-id="${CSS.escape(id)}"]`);
    row.classList.add('is-finishing');
    commit(next, () => {
      renderSummary();
      renderWeek();
      renderFilters();
      clearTimeout(finishTimer);
      finishTimer = setTimeout(render, 320);
    });
    showToast(`Done: ${task.title}`, () => commit(Tasks.update(tasks, id, { status: task.status })));
  }

  function removeTasks(ids, message) {
    const removed = tasks.filter((task) => ids.includes(task.id));
    commit(tasks.filter((task) => !ids.includes(task.id)));
    showToast(message, () => {
      const missing = removed.filter((task) => !tasks.some((entry) => entry.id === task.id));
      commit(tasks.concat(missing));
    });
  }

  // The task that takes over the focus when this one leaves its place in the list.
  function neighbourOf(id) {
    const ids = [...page.groups.querySelectorAll('.task')].map((row) => row.dataset.id);
    const index = ids.indexOf(id);
    return ids[index + 1] || ids[index - 1] || '';
  }

  /* ---------- Editing ---------- */

  function startEditing(id) {
    if (view.editing) saveEditing(); // moving on to another task keeps what was typed
    const { title, note, due, status } = tasks.find((task) => task.id === id);
    view.editing = { id, title, note, due, status };
    render();
    const input = focusOn('edit-title');
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function saveEditing() {
    const { id, ...fields } = view.editing;
    view.editing = null;
    commit(Tasks.update(tasks, id, fields));
    focusOn(`edit:${id}`);
  }

  function cancelEditing() {
    const { id } = view.editing;
    view.editing = null;
    render();
    focusOn(`edit:${id}`);
  }

  /* ---------- Forms ---------- */

  function setError(input, message) {
    const box = byId(`${input.id}-error`);
    if (!box) return;
    box.textContent = message;
    box.hidden = !message;
    input.setAttribute('aria-invalid', String(Boolean(message)));
  }

  // True when the form can be saved. Otherwise it points at the first problem.
  function checkForm(form) {
    const { title, due } = form.elements;
    setError(title, title.value.trim() ? '' : 'Write what needs doing.');
    setError(due, due.validity.valid ? '' : 'This date needs a day, a month and a four-digit year.');
    const wrong = [title, due].find((input) => input.getAttribute('aria-invalid') === 'true');
    if (wrong) wrong.focus();
    return !wrong;
  }

  // On small screens the date and note stay folded away until they are needed.
  function showMoreFields(open) {
    page.addForm.classList.toggle('is-open', open);
    page.more.setAttribute('aria-expanded', String(open));
    page.more.textContent = open ? 'Hide date and note' : 'Add date or note';
  }

  /* ---------- What is shown ---------- */

  function showAll() {
    Object.assign(view, { status: 'all', query: '' });
    page.search.value = '';
    selectDay('');
  }

  // Picking a day also fills in that date in the add form, unless another date is there.
  function selectDay(day) {
    const { due } = page.addForm.elements;
    if (!due.value || due.value === view.day) {
      due.value = day;
      if (day) showMoreFields(true);
    }
    view.day = day;
  }

  /* ---------- Reacting to the visitor ---------- */

  page.search.addEventListener('input', () => {
    view.query = page.search.value;
    render();
  });

  page.week.addEventListener('click', (event) => {
    const button = event.target.closest('[data-day]');
    if (!button) return;
    selectDay(view.day === button.dataset.day ? '' : button.dataset.day);
    render();
  });

  page.filters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-status]');
    if (!button) return;
    view.status = button.dataset.status;
    render();
  });

  page.more.addEventListener('click', () => {
    showMoreFields(!page.addForm.classList.contains('is-open'));
  });

  page.addForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!checkForm(page.addForm)) {
      if (page.addForm.elements.due.getAttribute('aria-invalid') === 'true') showMoreFields(true);
      return;
    }
    const { title, due, note } = page.addForm.elements;
    addTask({ title: title.value, due: due.value, note: note.value });
    page.addForm.reset();
    due.value = view.day;
  });

  const listActions = {
    edit: startEditing,
    cancel: cancelEditing,
    delete(id) {
      const { title } = tasks.find((task) => task.id === id);
      const next = neighbourOf(id);
      removeTasks([id], `Deleted “${title}”.`);
      focusOn(`delete:${next}`);
    },
    'delete-done'() {
      const ids = tasks.filter((task) => task.status === 'done' && Tasks.matches(task, view)).map((task) => task.id);
      removeTasks(ids, `Deleted ${count(ids.length, 'done task')}.`);
      page.list.focus({ preventScroll: true });
    },
    'all-days'() {
      selectDay('');
      render();
      page.list.focus({ preventScroll: true });
    },
    'show-all'() {
      showAll();
      render();
      page.list.focus({ preventScroll: true });
    },
    samples() {
      commit(Tasks.samples());
      page.list.focus({ preventScroll: true });
    }
  };

  page.list.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const row = button.closest('.task');
    listActions[button.dataset.action](row ? row.dataset.id : '');
  });

  page.list.addEventListener('change', (event) => {
    const { action } = event.target.dataset;
    if (action !== 'toggle' && action !== 'status') return;
    const { id } = event.target.closest('.task').dataset;
    if (action === 'status') {
      setStatus(id, event.target.value);
    } else if (event.target.checked) {
      const next = neighbourOf(id);
      setStatus(id, 'done');
      focusOn(`toggle:${next}`);
    } else {
      setStatus(id, 'todo');
    }
  });

  page.list.addEventListener('input', (event) => {
    if (view.editing && event.target.closest('.edit')) view.editing[event.target.name] = event.target.value;
  });

  page.list.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!checkForm(event.target)) return;
    const { title } = view.editing;
    saveEditing();
    showToast(`Saved “${title.trim()}”.`);
  });

  // An error message goes away as soon as the field is corrected.
  document.addEventListener('input', (event) => {
    if (event.target.getAttribute('aria-invalid') === 'true') setError(event.target, '');
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && view.editing && event.target.closest('.edit')) cancelEditing();
    const isTyping = event.target.matches('input:not([type="checkbox"]), textarea');
    if (event.key.toLowerCase() === 'z' && (event.ctrlKey || event.metaKey) && !event.shiftKey && !isTyping && undoAction) {
      event.preventDefault();
      undo();
    }
  });

  page.toast.addEventListener('click', (event) => {
    if (event.target.closest('button')) undo();
  });
  // Leave the message up while the visitor is reaching for "Undo".
  page.toast.addEventListener('mouseenter', () => clearTimeout(toastTimer));
  page.toast.addEventListener('mouseleave', startToastTimer);
  page.toast.addEventListener('focusin', () => clearTimeout(toastTimer));
  page.toast.addEventListener('focusout', startToastTimer);

  // Another tab changed the tasks: show the same list here.
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== Tasks.STORAGE_KEY) return;
    tasks = Tasks.load().tasks;
    if (view.editing && !tasks.some((task) => task.id === view.editing.id)) view.editing = null;
    render();
  });

  // Move "Today" along if the page stays open past midnight.
  let shownDay = Tasks.today();
  function checkDay() {
    if (Tasks.today() === shownDay) return;
    shownDay = Tasks.today();
    render();
  }
  setInterval(checkDay, 60000);
  document.addEventListener('visibilitychange', checkDay);

  /* ---------- Start ---------- */

  const saved = Tasks.load();
  tasks = saved.tasks;
  showNotice(saved.problem);
  render();
})();
