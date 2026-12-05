/**
 * Smart Study Planner UI.
 *
 * All state lives in `tasks`. Every render is a pure function of that state, and
 * all text is written with textContent, so task titles can never inject markup.
 */
import {
  validateTask,
  summarise,
  daysBetween,
  urgency,
} from './engine.js';

const SESSION_MINUTES = 60;
const STORAGE_KEY = 'study-planner.tasks.v1';

const $ = (id) => document.getElementById(id);

const el = {
  form: $('task-form'),
  title: $('title'),
  minutes: $('minutes'),
  priority: $('priority'),
  deadline: $('deadline'),
  plan: $('plan'),
  stats: $('stats'),
  empty: $('empty'),
  clearAll: $('clear-all'),
  sessionLength: $('session-length'),
};

/** Today in local time as YYYY-MM-DD. */
function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

let tasks = load();

function load() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Re-validate everything read back, so corrupt storage cannot break render.
    return parsed.map((item) => validateTask(item)).filter((r) => r.ok).map((r) => r.value);
  } catch {
    return [];
  }
}

function save() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    /* storage may be blocked; the plan still works for this session */
  }
}

function clearErrors() {
  for (const key of ['title', 'minutes', 'priority', 'deadline']) {
    const node = $(`${key}-error`);
    if (node) node.textContent = '';
  }
}

function showErrors(errors) {
  for (const [key, message] of Object.entries(errors)) {
    const node = $(`${key}-error`);
    if (node) node.textContent = message;
  }
}

function relativeDeadline(deadline, today) {
  const days = daysBetween(today, deadline);
  if (days < 0) return `overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'}`;
  if (days === 0) return 'due today';
  if (days === 1) return 'due tomorrow';
  return `in ${days} days`;
}

function renderStats(summary) {
  const items = [
    ['Tasks', String(summary.taskCount)],
    ['Sessions', String(summary.sessionCount)],
    ['Total', `${summary.totalHours}h`],
    ['Overdue', String(summary.overdue)],
    ['Due soon', String(summary.dueSoon)],
  ];

  el.stats.replaceChildren(
    ...items.map(([label, value]) => {
      const box = document.createElement('div');
      box.className = 'stat';
      const valueNode = document.createElement('span');
      valueNode.className = 'stat-value';
      valueNode.textContent = value;
      const labelNode = document.createElement('span');
      labelNode.className = 'stat-label';
      labelNode.textContent = label;
      box.append(valueNode, labelNode);
      return box;
    }),
  );
}

function renderPlan(sessions, today) {
  el.empty.hidden = sessions.length > 0;

  el.plan.replaceChildren(
    ...sessions.map((session) => {
      const block = document.createElement('article');
      block.className = 'session';

      const head = document.createElement('header');
      head.className = 'session-head';

      const title = document.createElement('h3');
      title.textContent = `Session ${session.index}`;

      const meta = document.createElement('span');
      meta.className = 'session-meta';
      meta.textContent = `${session.minutes} min · ${session.tasks.length} task${session.tasks.length === 1 ? '' : 's'}`;

      head.append(title, meta);

      const list = document.createElement('ul');
      list.className = 'task-list';

      for (const task of session.tasks) {
        const li = document.createElement('li');
        li.className = `task priority-${task.priority}`;

        const main = document.createElement('div');
        main.className = 'task-main';

        const name = document.createElement('span');
        name.className = 'task-title';
        name.textContent = task.title;

        const detail = document.createElement('span');
        detail.className = 'task-detail';
        detail.textContent = `${relativeDeadline(task.deadline, today)} · ${task.minutes} min`;

        main.append(name, detail);

        const right = document.createElement('div');
        right.className = 'task-right';

        const urgencyBar = document.createElement('span');
        urgencyBar.className = 'urgency';
        urgencyBar.style.width = `${Math.round(urgency(task.deadline, today) * 100)}%`;
        urgencyBar.setAttribute('title', `urgency ${urgency(task.deadline, today).toFixed(2)}`);

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'remove';
        remove.textContent = '✕';
        remove.setAttribute('aria-label', `Remove ${task.title}`);
        remove.addEventListener('click', () => {
          tasks = tasks.filter((item) => item !== task);
          save();
          render();
        });

        right.append(urgencyBar, remove);
        li.append(main, right);
        list.append(li);
      }

      block.append(head, list);
      return block;
    }),
  );
}

function render() {
  const today = todayISO();
  const summary = summarise(tasks, today, SESSION_MINUTES);
  renderStats(summary);
  renderPlan(summary.sessions, today);
}

el.form.addEventListener('submit', (event) => {
  event.preventDefault();
  clearErrors();

  const draft = {
    title: el.title.value,
    minutes: el.minutes.value,
    priority: el.priority.value,
    deadline: el.deadline.value,
  };

  const result = validateTask(draft);
  if (!result.ok) {
    showErrors(result.errors);
    return;
  }

  tasks = [...tasks, result.value];
  save();
  el.form.reset();
  el.deadline.value = todayISO();
  el.priority.value = 'medium';
  render();
  el.title.focus();
});

el.clearAll.addEventListener('click', () => {
  tasks = [];
  save();
  render();
});

el.sessionLength.textContent = String(SESSION_MINUTES);
el.deadline.value = todayISO();
render();
