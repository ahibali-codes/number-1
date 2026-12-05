/**
 * Spendly core logic.
 *
 * Pure functions only: no DOM, no storage, no clock. The UI passes state in and
 * gets a new state out, which is what makes this exhaustively testable.
 */

export const CATEGORIES = [
  'Food',
  'Transport',
  'Bills',
  'Shopping',
  'Health',
  'Fun',
  'Other',
];

export const MAX_AMOUNT = 1_000_000_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** @returns {{ expenses: Array, budget: number|null, version: number }} */
export function createState() {
  return { expenses: [], budget: null, version: 1 };
}

/** Round to whole cents, avoiding float drift like 0.1 + 0.2. */
export function toCents(amount) {
  return Math.round(Number(amount) * 100);
}

export function fromCents(cents) {
  return cents / 100;
}

/**
 * Validate a draft expense.
 * @returns {{ ok: true, value: object } | { ok: false, errors: Record<string,string> }}
 */
export function validateExpense(draft) {
  const errors = {};
  const cents = toCents(draft?.amount);

  if (draft?.amount === '' || draft?.amount === null || draft?.amount === undefined) {
    errors.amount = 'Enter an amount.';
  } else if (!Number.isFinite(Number(draft.amount))) {
    errors.amount = 'Amount must be a number.';
  } else if (cents <= 0) {
    errors.amount = 'Amount must be greater than zero.';
  } else if (cents > MAX_AMOUNT * 100) {
    errors.amount = `Amount cannot exceed ${MAX_AMOUNT.toLocaleString('en-US')}.`;
  }

  if (typeof draft?.category !== 'string' || draft.category.trim() === '') {
    errors.category = 'Pick a category.';
  }

  if (typeof draft?.date !== 'string' || !ISO_DATE.test(draft.date)) {
    errors.date = 'Pick a valid date.';
  } else {
    const [y, m, d] = draft.date.split('-').map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    if (
      parsed.getUTCFullYear() !== y ||
      parsed.getUTCMonth() !== m - 1 ||
      parsed.getUTCDate() !== d
    ) {
      errors.date = 'That date does not exist.';
    }
  }

  if (draft?.note !== undefined && draft.note !== null && typeof draft.note !== 'string') {
    errors.note = 'Note must be text.';
  } else if (draft?.note && draft.note.length > 200) {
    errors.note = 'Note is limited to 200 characters.';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      amount: fromCents(cents),
      category: draft.category.trim(),
      note: (draft.note ?? '').trim(),
      date: draft.date,
    },
  };
}

function nextId(state) {
  const highest = state.expenses.reduce((max, item) => Math.max(max, item.id), 0);
  return highest + 1;
}

/** Add a validated expense, returning a new state. */
export function addExpense(state, draft) {
  const result = validateExpense(draft);
  if (!result.ok) return { ok: false, errors: result.errors, state };

  const expense = { id: nextId(state), ...result.value };
  return {
    ok: true,
    state: { ...state, expenses: [...state.expenses, expense] },
    expense,
  };
}

/** Update an expense by id. Unknown ids are reported, not silently ignored. */
export function updateExpense(state, id, draft) {
  if (!state.expenses.some((item) => item.id === id)) {
    return { ok: false, errors: { id: 'That expense no longer exists.' }, state };
  }

  const result = validateExpense(draft);
  if (!result.ok) return { ok: false, errors: result.errors, state };

  return {
    ok: true,
    state: {
      ...state,
      expenses: state.expenses.map((item) => (item.id === id ? { id, ...result.value } : item)),
    },
  };
}

export function deleteExpense(state, id) {
  const expenses = state.expenses.filter((item) => item.id !== id);
  if (expenses.length === state.expenses.length) return { ok: false, state };
  return { ok: true, state: { ...state, expenses } };
}

export function setBudget(state, amount) {
  if (amount === null || amount === '' || amount === undefined) {
    return { ok: true, state: { ...state, budget: null } };
  }
  const cents = toCents(amount);
  if (!Number.isFinite(cents) || cents < 0) {
    return { ok: false, errors: { budget: 'Budget must be zero or more.' }, state };
  }
  return { ok: true, state: { ...state, budget: fromCents(cents) } };
}

/** `YYYY-MM` key for a date string. */
export function monthKey(date) {
  return String(date).slice(0, 7);
}

/** Expenses in a given `YYYY-MM`, newest first. */
export function expensesInMonth(state, month) {
  return state.expenses
    .filter((item) => monthKey(item.date) === month)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
}

/** Total spent in a month, in cents-safe arithmetic. */
export function monthlyTotal(state, month) {
  const cents = expensesInMonth(state, month).reduce((sum, item) => sum + toCents(item.amount), 0);
  return fromCents(cents);
}

/** Spend per category in a month, largest first, zero categories omitted. */
export function byCategory(state, month) {
  const totals = new Map();
  for (const item of expensesInMonth(state, month)) {
    const current = totals.get(item.category) ?? 0;
    totals.set(item.category, current + toCents(item.amount));
  }
  return [...totals.entries()]
    .map(([category, cents]) => ({ category, total: fromCents(cents) }))
    .sort((a, b) => b.total - a.total);
}

/** Budget status for a month. */
export function budgetStatus(state, month) {
  const spent = monthlyTotal(state, month);
  if (state.budget === null) return { spent, budget: null, remaining: null, percent: null, over: false };

  const remaining = fromCents(toCents(state.budget) - toCents(spent));
  const percent = state.budget === 0 ? 0 : Math.round((spent / state.budget) * 100);
  return { spent, budget: state.budget, remaining, percent, over: remaining < 0 };
}

/** Distinct months with expenses, newest first. */
export function monthsWithData(state) {
  return [...new Set(state.expenses.map((item) => monthKey(item.date)))].sort((a, b) => (a < b ? 1 : -1));
}

/** RFC 4180-safe CSV. */
export function toCSV(state) {
  const escape = (value) => {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };

  const rows = [['Date', 'Category', 'Amount', 'Note']];
  for (const item of [...state.expenses].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    rows.push([item.date, item.category, item.amount.toFixed(2), item.note]);
  }
  return rows.map((row) => row.map(escape).join(',')).join('\n');
}

/** Reject anything that is not a plausible state, so bad localStorage cannot crash the app. */
export function migrateState(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.expenses)) return createState();

  const expenses = raw.expenses
    .filter((item) => item && typeof item === 'object')
    .map((item, index) => ({
      id: Number.isInteger(item.id) ? item.id : index + 1,
      amount: Number.isFinite(item.amount) ? item.amount : 0,
      category: typeof item.category === 'string' ? item.category : 'Other',
      note: typeof item.note === 'string' ? item.note : '',
      date: typeof item.date === 'string' && ISO_DATE.test(item.date) ? item.date : '1970-01-01',
    }))
    .filter((item) => item.amount > 0);

  const budget = Number.isFinite(raw.budget) && raw.budget >= 0 ? raw.budget : null;
  return { expenses, budget, version: 1 };
}
