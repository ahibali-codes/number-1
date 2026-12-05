/**
 * Spendly UI controller.
 *
 * State lives in one place and every render is a pure function of it, so there
 * is no synchronisation to get wrong. All text is written with textContent.
 */
import {
  CATEGORIES,
  createState,
  addExpense,
  updateExpense,
  deleteExpense,
  setBudget,
  expensesInMonth,
  monthlyTotal,
  byCategory,
  budgetStatus,
  monthsWithData,
  toCSV,
  monthKey,
} from '../src/store.js';
import { load, save, isPersistent } from '../src/storage.js';

const $ = (id) => document.getElementById(id);

const el = {
  monthLabel: $('month-label'),
  monthSummary: $('month-summary'),
  prevMonth: $('prev-month'),
  nextMonth: $('next-month'),
  storageNote: $('storage-note'),

  form: $('expense-form'),
  amount: $('amount'),
  category: $('category'),
  date: $('date'),
  note: $('note'),
  submitBtn: $('submit-btn'),
  cancelEdit: $('cancel-edit'),

  list: $('expense-list'),
  emptyState: $('empty-state'),
  countBadge: $('count-badge'),

  chart: $('category-chart'),
  chartEmpty: $('chart-empty'),

  budgetPanel: $('budget-panel'),
  budgetLabel: $('budget-label'),
  budgetPercent: $('budget-percent'),
  budgetBar: $('budget-bar'),
  budgetBarWrap: $('budget-bar-wrap'),
  budgetRemaining: $('budget-remaining'),

  openBudget: $('open-budget'),
  budgetDialog: $('budget-dialog'),
  budgetForm: $('budget-form'),
  budgetInput: $('budget-input'),
  budgetError: $('budget-error'),
  budgetCancel: $('budget-cancel'),

  exportCsv: $('export-csv'),
};

let state = load();
let currentMonth = monthKey(todayISO());
let editingId = null;

function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const money = (value) => currency.format(value ?? 0);

const monthName = (key) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

/* ---------------------------------------------------------------- rendering */

function render() {
  const month = currentMonth;
  const items = expensesInMonth(state, month);
  const total = monthlyTotal(state, month);

  el.monthLabel.textContent = monthName(month);
  el.monthSummary.textContent =
    items.length === 0
      ? 'No spending recorded'
      : `${money(total)} across ${items.length} ${items.length === 1 ? 'expense' : 'expenses'}`;

  renderList(items);
  renderChart(byCategory(state, month));
  renderBudget(budgetStatus(state, month));
  renderStorageNote();
}

function renderStorageNote() {
  if (isPersistent()) {
    el.storageNote.hidden = true;
    return;
  }
  el.storageNote.hidden = false;
  el.storageNote.textContent =
    'Storage is blocked in this browser, so changes are kept only for this session.';
}

function renderList(items) {
  el.countBadge.textContent = String(items.length);
  el.emptyState.hidden = items.length > 0;

  el.list.replaceChildren(
    ...items.map((item) => {
      const li = document.createElement('li');
      li.className = 'expense';

      const main = document.createElement('div');
      main.className = 'expense-main';

      const top = document.createElement('div');
      top.className = 'expense-top';

      const note = document.createElement('span');
      note.className = 'expense-note';
      note.textContent = item.note || item.category;

      const amount = document.createElement('span');
      amount.className = 'expense-amount';
      amount.textContent = money(item.amount);

      top.append(note, amount);

      const meta = document.createElement('div');
      meta.className = 'expense-meta';
      meta.textContent = `${item.category} · ${formatDate(item.date)}`;

      main.append(top, meta);

      const actions = document.createElement('div');
      actions.className = 'expense-actions';

      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'icon-btn small';
      edit.textContent = '✎';
      edit.setAttribute('aria-label', `Edit ${note.textContent}`);
      edit.addEventListener('click', () => startEdit(item));

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-btn small danger';
      remove.textContent = '✕';
      remove.setAttribute('aria-label', `Delete ${note.textContent}`);
      remove.addEventListener('click', () => removeExpense(item.id, note.textContent));

      actions.append(edit, remove);
      li.append(main, actions);
      return li;
    }),
  );
}

function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function renderChart(rows) {
  el.chartEmpty.hidden = rows.length > 0;
  const max = rows.reduce((m, row) => Math.max(m, row.total), 0);

  el.chart.replaceChildren(
    ...rows.map((row) => {
      const li = document.createElement('li');
      li.className = 'chart-row';

      const label = document.createElement('span');
      label.className = 'chart-label';
      label.textContent = row.category;

      const track = document.createElement('div');
      track.className = 'chart-track';
      const fill = document.createElement('div');
      fill.className = 'chart-fill';
      fill.style.width = max === 0 ? '0%' : `${Math.max(2, (row.total / max) * 100)}%`;
      track.append(fill);

      const value = document.createElement('span');
      value.className = 'chart-value';
      value.textContent = money(row.total);

      li.append(label, track, value);
      return li;
    }),
  );
}

function renderBudget(status) {
  if (status.budget === null) {
    el.budgetPanel.hidden = true;
    el.openBudget.textContent = 'Budget';
    return;
  }

  el.budgetPanel.hidden = false;
  el.openBudget.textContent = 'Edit budget';
  el.budgetLabel.textContent = `${money(status.spent)} of ${money(status.budget)}`;
  el.budgetPercent.textContent = `${status.percent}%`;

  const width = Math.min(100, status.percent);
  el.budgetBar.style.width = `${width}%`;
  el.budgetBarWrap.setAttribute('aria-valuenow', String(Math.min(100, status.percent)));
  el.budgetPanel.classList.toggle('over', status.over);

  el.budgetRemaining.textContent = status.over
    ? `${money(Math.abs(status.remaining))} over budget`
    : `${money(status.remaining)} left`;
}

/* ------------------------------------------------------------------ editing */

function readDraft() {
  return {
    amount: el.amount.value,
    category: el.category.value,
    date: el.date.value,
    note: el.note.value,
  };
}

function clearErrors() {
  for (const key of ['amount', 'category', 'date', 'note']) {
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

function resetForm() {
  editingId = null;
  el.form.reset();
  el.date.value = todayISO();
  el.category.value = CATEGORIES[0];
  el.submitBtn.textContent = 'Add expense';
  el.cancelEdit.hidden = true;
  clearErrors();
}

function startEdit(item) {
  editingId = item.id;
  el.amount.value = String(item.amount);
  el.category.value = item.category;
  el.date.value = item.date;
  el.note.value = item.note;
  el.submitBtn.textContent = 'Save changes';
  el.cancelEdit.hidden = false;
  clearErrors();
  el.amount.focus();
  currentMonth = monthKey(item.date);
  render();
}

function removeExpense(id, label) {
  const result = deleteExpense(state, id);
  if (!result.ok) return;
  state = result.state;
  save(state);
  if (editingId === id) resetForm();
  render();
  announce(`Deleted ${label}.`);
}

let announceTimer;
function announce(message) {
  el.monthSummary.setAttribute('aria-live', 'polite');
  const previous = el.monthSummary.textContent;
  el.monthSummary.textContent = message;
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    if (el.monthSummary.textContent === message) render();
  }, 1200);
  return previous;
}

/* ------------------------------------------------------------------- events */

function setupCategories() {
  el.category.replaceChildren(
    ...CATEGORIES.map((name) => {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      return option;
    }),
  );
}

el.form.addEventListener('submit', (event) => {
  event.preventDefault();
  clearErrors();

  const draft = readDraft();
  const result = editingId === null ? addExpense(state, draft) : updateExpense(state, editingId, draft);

  if (!result.ok) {
    showErrors(result.errors);
    const firstKey = Object.keys(result.errors)[0];
    $(`${firstKey}-error`)?.scrollIntoView({ block: 'nearest' });
    return;
  }

  state = result.state;
  save(state);
  currentMonth = monthKey(draft.date);
  const wasEditing = editingId !== null;
  resetForm();
  render();
  announce(wasEditing ? 'Expense updated.' : 'Expense added.');
});

el.cancelEdit.addEventListener('click', () => {
  resetForm();
  render();
});

el.prevMonth.addEventListener('click', () => shiftMonth(-1));
el.nextMonth.addEventListener('click', () => shiftMonth(1));

function shiftMonth(delta) {
  const [y, m] = currentMonth.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1 + delta, 1));
  currentMonth = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  render();
}

el.openBudget.addEventListener('click', () => {
  el.budgetInput.value = state.budget === null ? '' : String(state.budget);
  el.budgetError.textContent = '';
  el.budgetDialog.showModal();
});

el.budgetCancel.addEventListener('click', () => el.budgetDialog.close());

el.budgetForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const result = setBudget(state, el.budgetInput.value);
  if (!result.ok) {
    el.budgetError.textContent = result.errors.budget;
    return;
  }
  state = result.state;
  save(state);
  el.budgetDialog.close();
  render();
});

el.exportCsv.addEventListener('click', () => {
  if (state.expenses.length === 0) {
    announce('Nothing to export yet.');
    return;
  }
  const blob = new Blob([toCSV(state)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `spendly-${todayISO()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
});

// Keyboard shortcuts: n = new expense, arrows = change month.
document.addEventListener('keydown', (event) => {
  const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName);
  if (typing || event.metaKey || event.ctrlKey || event.altKey) return;

  if (event.key === 'n') {
    event.preventDefault();
    resetForm();
    el.amount.focus();
  }
  if (event.key === 'ArrowLeft') shiftMonth(-1);
  if (event.key === 'ArrowRight') shiftMonth(1);
});

/* --------------------------------------------------------------------- init */

setupCategories();
resetForm();

// If data exists in an older month only, open on the newest month with data.
const withData = monthsWithData(state);
const thisMonth = monthKey(todayISO());
if (withData.length > 0 && !withData.includes(thisMonth) && state.expenses.length > 0) {
  currentMonth = withData[0];
}

render();
