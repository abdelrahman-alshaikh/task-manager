/*
 * tasks.js
 * The task data: creating, filtering, grouping and saving tasks.
 * Nothing in this file touches the page. To change how the site looks
 * or behaves on screen, open app.js and css/styles.css instead.
 *
 * A task looks like this:
 *   { id, title, note, due: "2026-12-29" or "", status: "todo" | "doing" | "done",
 *     createdAt, doneAt }
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'task-manager.tasks';
  const STATUSES = ['todo', 'doing', 'done'];
  const TITLE_MAX = 120;
  const NOTE_MAX = 500;

  /* ---------- Dates ----------
   * Due dates are plain text (year-month-day) in the visitor's own time zone,
   * so a task never moves to another day because of a clock difference.
   */

  function toISO(date) {
    const year = String(date.getFullYear()).padStart(4, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function fromISO(iso) {
    const [year, month, day] = iso.split('-').map(Number);
    const date = new Date(2000, 0, 1, 12); // midday, so daylight saving cannot shift the day
    date.setFullYear(year, month - 1, day);
    return date;
  }

  function today() {
    return toISO(new Date());
  }

  function addDays(iso, days) {
    const date = fromISO(iso);
    date.setDate(date.getDate() + days);
    return toISO(date);
  }

  function isDate(value) {
    return typeof value === 'string'
      && /^\d{4}-\d{2}-\d{2}$/.test(value)
      && toISO(fromISO(value)) === value;
  }

  /* ---------- Creating and checking tasks ---------- */

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // Returns a complete, safe task, or null when there is no title.
  function clean(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title || '').trim().slice(0, TITLE_MAX);
    if (!title) return null;
    return {
      id: String(raw.id || newId()),
      title,
      note: String(raw.note || '').trim().slice(0, NOTE_MAX),
      due: isDate(raw.due) ? raw.due : '',
      status: STATUSES.includes(raw.status) ? raw.status : 'todo',
      createdAt: Number(raw.createdAt) || Date.now(),
      doneAt: Number(raw.doneAt) || 0
    };
  }

  // Returns a new list in which one task has changed.
  function update(tasks, id, changes) {
    return tasks.map((task) => {
      if (task.id !== id) return task;
      const next = clean({ ...task, ...changes }) || task;
      if (next.status === 'done' && task.status !== 'done') next.doneAt = Date.now();
      if (next.status !== 'done') next.doneAt = 0;
      return next;
    });
  }

  /* ---------- Reading and saving ----------
   * Tasks stay in this browser (localStorage). They are not sent anywhere.
   */

  function load() {
    let text;
    try {
      text = localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return { tasks: [], problem: 'blocked' };
    }
    if (!text) return { tasks: [], problem: '' };
    try {
      return { tasks: JSON.parse(text).map(clean).filter(Boolean), problem: '' };
    } catch (error) {
      // Keep the damaged text under another name, so it can still be recovered by hand.
      save(text, STORAGE_KEY + '.unreadable');
      return { tasks: [], problem: 'unreadable' };
    }
  }

  function save(value, key = STORAGE_KEY) {
    try {
      localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  /* ---------- Finding and ordering ---------- */

  // Ignores capitals, accents and Arabic letter variants, so "احمد" finds "أحمد".
  function normalise(text) {
    return text
      .normalize('NFKD')
      .replace(/[\p{M}\u0640]/gu, '')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .toLowerCase();
  }

  function matches(task, { status = 'all', query = '', day = '' }) {
    if (status !== 'all' && task.status !== status) return false;
    if (day && task.due !== day) return false;
    const words = normalise(query).split(/\s+/).filter(Boolean);
    const text = normalise(`${task.title} ${task.note}`);
    return words.every((word) => text.includes(word));
  }

  // Splits a list into the headings shown on the page, leaving out empty ones.
  function group(tasks, now = today()) {
    const tomorrow = addDays(now, 1);
    const lastDay = addDays(now, 6);
    const groups = [
      { id: 'overdue', name: 'Overdue', has: (t) => t.due && t.due < now },
      { id: 'today', name: 'Today', has: (t) => t.due === now },
      { id: 'tomorrow', name: 'Tomorrow', has: (t) => t.due === tomorrow },
      { id: 'soon', name: 'Next few days', has: (t) => t.due > tomorrow && t.due <= lastDay },
      { id: 'later', name: 'Later', has: (t) => t.due > lastDay },
      { id: 'undated', name: 'No due date', has: (t) => !t.due }
    ];
    const open = tasks
      .filter((task) => task.status !== 'done')
      .sort((a, b) => a.due.localeCompare(b.due) || a.createdAt - b.createdAt);
    const done = tasks
      .filter((task) => task.status === 'done')
      .sort((a, b) => b.doneAt - a.doneAt);
    return groups
      .map(({ id, name, has }) => ({ id, name, tasks: open.filter(has) }))
      .concat({ id: 'done', name: 'Done', tasks: done })
      .filter((entry) => entry.tasks.length > 0);
  }

  /* ---------- Sample tasks ----------
   * Offered on the empty page only. Delete this function, and the button that
   * calls it in app.js, if you do not want samples.
   */

  function samples(now = today()) {
    const list = [
      { title: 'Renew the shop licence', note: 'Bring the old licence and two photos.', due: addDays(now, -1) },
      { title: 'Call the printer about the flyers', note: 'Ask for 300 copies and a delivery date.', due: now, status: 'doing' },
      { title: 'Send Mona the new price list', due: now },
      { title: 'Order paper bags', note: '200 medium, 100 large.', due: addDays(now, 1) },
      { title: 'مراجعة فاتورة الكهرباء', due: addDays(now, 1) },
      { title: 'Update the opening hours on the website', due: addDays(now, 3) },
      { title: 'Plan the February offer', note: 'Compare it with last year first.', due: addDays(now, 5), status: 'doing' },
      { title: 'Back up the photo folder' },
      { title: 'Pay the internet bill', due: addDays(now, -2), status: 'done' }
    ];
    const start = Date.now();
    return list.map((task, index) => clean({
      ...task,
      id: newId() + index,
      createdAt: start + index,
      doneAt: task.status === 'done' ? start : 0
    }));
  }

  window.Tasks = {
    STORAGE_KEY, STATUSES,
    today, addDays, fromISO, isDate,
    clean, update, load, save, matches, group, samples
  };
})();
