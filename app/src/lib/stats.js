import { convert, day, today } from './money';

// Personal money and room money are never added together.
export const personal = (expenses) => expenses.filter((e) => !e.room);
export const shared = (expenses) => expenses.filter((e) => e.room);
// Spending per month in the home currency. Uses the rate saved with each expense.
export function byMonth(expenses, home, rates) {
  const out = {};
  for (const e of expenses) {
    const m = day(e.date).slice(0, 7);
    out[m] ??= { total: 0, cats: {}, missing: false };
    const v = convert(e.myShare, e.currency, home, e.rates || rates);
    if (v === null) { out[m].missing = true; continue; }
    out[m].total += v;
    out[m].cats[e.category] = (out[m].cats[e.category] || 0) + v;
  }
  return out;
}
export function lastMonths(n) {
  const [y, m] = today().split('-').map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - n + i, 1)).toISOString().slice(0, 7));
}
// Budget rows for this month: how much of each limit is used.
export function budgetRows(user, month, home, rates) {
  return Object.entries(user.budgets || {}).map(([key, limit]) => {
    const max = convert(limit, user.budgetCurrency || home, home, rates);
    const used = key === 'total' ? month?.total || 0 : month?.cats[key] || 0;
    return max ? { key, max, used, part: used / max } : null;
  }).filter(Boolean);
}
