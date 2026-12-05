/**
 * Smart Study Planner — the "AI" layer, implemented honestly.
 *
 * This sandbox has no access to LLM APIs, so instead of faking an AI call this
 * module implements real decision logic: a scoring model that ranks tasks by
 * urgency and effort, plus a greedy scheduler that packs tasks into available
 * study windows. Every decision is explainable, which is what makes it
 * defensible as an academic project.
 *
 * It is pure: no DOM, no clock, no randomness.
 */

/** Priority weights. Urgency dominates; effort is a mild tie-breaker. */
export const WEIGHTS = Object.freeze({
  deadline: 0.6,
  priority: 0.3,
  effort: 0.1,
});

export const PRIORITIES = ['low', 'medium', 'high'];
export const MAX_TITLE = 80;
export const MAX_MINUTES = 600;

/**
 * Days between two ISO dates (b - a), floored.
 * @param {string} a @param {string} b
 */
export function daysBetween(a, b) {
  const MS_PER_DAY = 86_400_000;
  const first = Date.parse(`${a}T00:00:00Z`);
  const second = Date.parse(`${b}T00:00:00Z`);
  return Math.round((second - first) / MS_PER_DAY);
}

/**
 * Validate a task draft.
 * @returns {{ok: true, value: object} | {ok: false, errors: Record<string,string>}}
 */
export function validateTask(draft) {
  const errors = {};

  if (typeof draft?.title !== 'string' || draft.title.trim() === '') {
    errors.title = 'Give the task a title.';
  } else if (draft.title.trim().length > MAX_TITLE) {
    errors.title = `Titles are limited to ${MAX_TITLE} characters.`;
  }

  const minutes = Number(draft?.minutes);
  if (!Number.isFinite(minutes) || minutes <= 0) {
    errors.minutes = 'Estimated minutes must be greater than zero.';
  } else if (minutes > MAX_MINUTES) {
    errors.minutes = `Estimates are limited to ${MAX_MINUTES} minutes.`;
  }

  if (!PRIORITIES.includes(draft?.priority)) {
    errors.priority = 'Choose low, medium or high priority.';
  }

  if (typeof draft?.deadline !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(draft.deadline)) {
    errors.deadline = 'Pick a deadline date.';
  } else {
    const [y, m, d] = draft.deadline.split('-').map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    if (
      parsed.getUTCFullYear() !== y ||
      parsed.getUTCMonth() !== m - 1 ||
      parsed.getUTCDate() !== d
    ) {
      errors.deadline = 'That date does not exist.';
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      title: draft.title.trim(),
      minutes: Math.round(minutes),
      priority: draft.priority,
      deadline: draft.deadline,
    },
  };
}

/**
 * Urgency score in 0..1. Overdue tasks score 1, far-future tasks approach 0.
 * @param {string} deadline @param {string} today
 */
export function urgency(deadline, today) {
  const days = daysBetween(today, deadline);
  if (days <= 0) return 1;
  // Every 14 days halves the urgency, so the curve flattens usefully.
  return Number((1 / (1 + days / 14)).toFixed(4));
}

/**
 * Combined score for a task, in 0..1.
 * @param {{priority: string, minutes: number, deadline: string}} task
 * @param {string} today
 */
export function scoreTask(task, today) {
  const priorityIndex = PRIORITIES.indexOf(task.priority);
  const priorityScore = priorityIndex / (PRIORITIES.length - 1);

  // Long tasks are slightly deprioritised: a 5-minute task is easier to clear.
  const effortScore = 1 - Math.min(task.minutes, MAX_MINUTES) / MAX_MINUTES;

  const raw =
    WEIGHTS.deadline * urgency(task.deadline, today) +
    WEIGHTS.priority * priorityScore +
    WEIGHTS.effort * effortScore;

  return Number(raw.toFixed(4));
}

/** Rank tasks best-first, with a stable tie-break on deadline then title. */
export function rankTasks(tasks, today) {
  return tasks
    .map((task) => ({ ...task, score: scoreTask(task, today) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.deadline !== b.deadline) return a.deadline < b.deadline ? -1 : 1;
      return a.title.localeCompare(b.title);
    });
}

/**
 * Pack ranked tasks into sessions of at most `sessionMinutes`.
 *
 * Greedy by rank — the standard approach for this kind of knapsack, and easy to
 * explain. A task that cannot fit the remaining time starts a new session
 * rather than being dropped, so nothing is silently lost.
 *
 * @param {Array} tasks @param {string} today @param {number} sessionMinutes
 */
export function planSessions(tasks, today, sessionMinutes = 60) {
  if (!Number.isFinite(sessionMinutes) || sessionMinutes <= 0) {
    throw new RangeError('sessionMinutes must be a positive number');
  }

  const ranked = rankTasks(tasks, today);
  const sessions = [];
  let current = { index: 1, tasks: [], minutes: 0, score: 0 };

  for (const task of ranked) {
    const wouldBe = current.minutes + task.minutes;
    if (current.tasks.length > 0 && wouldBe > sessionMinutes) {
      sessions.push(current);
      current = { index: sessions.length + 1, tasks: [], minutes: 0, score: 0 };
    }
    current.tasks.push(task);
    current.minutes += task.minutes;
    current.score = Number((current.score + task.score).toFixed(4));
  }

  if (current.tasks.length > 0) sessions.push(current);
  return sessions;
}

/** Aggregate statistics for the current plan. */
export function summarise(tasks, today, sessionMinutes = 60) {
  const sessions = planSessions(tasks, today, sessionMinutes);
  const totalMinutes = tasks.reduce((sum, task) => sum + task.minutes, 0);
  const overdue = tasks.filter((task) => daysBetween(today, task.deadline) < 0).length;

  return {
    taskCount: tasks.length,
    sessionCount: sessions.length,
    totalMinutes,
    totalHours: Number((totalMinutes / 60).toFixed(2)),
    overdue,
    dueSoon: tasks.filter((task) => {
      const days = daysBetween(today, task.deadline);
      return days >= 0 && days <= 3;
    }).length,
    sessions,
  };
}
