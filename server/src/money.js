// All amounts are whole minor units (cents / paisa). No floats are ever stored.
const CURRENCIES = ['AUD', 'NPR', 'USD', 'INR'];
const bad = (m) => Object.assign(new Error(m), { status: 400 });

// Split `total` by weights; leftover cents go to the largest remainders, so parts always add up.
function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) throw bad('Split needs at least one person');
  const parts = weights.map((w, i) => ({ i, v: Math.floor((total * w) / sum), r: (total * w) % sum }));
  let left = total - parts.reduce((a, p) => a + p.v, 0);
  [...parts].sort((a, b) => b.r - a.r || a.i - b.i).forEach((p) => { if (left > 0) { p.v += 1; left -= 1; } });
  return parts.map((p) => p.v);
}

const isAmount = (n) => Number.isInteger(n) && n > 0 && n <= 1e11;

// splitType: equal -> [{member}], custom -> [{member, amount}], percent -> [{member, percent}]
function buildShares(total, splitType, people) {
  if (!Array.isArray(people) || !people.length) throw bad('Pick who is sharing');
  const ids = people.map((p) => String(p.member));
  if (new Set(ids).size !== ids.length) throw bad('A member is listed twice');
  if (splitType === 'custom') {
    if (people.some((p) => !Number.isInteger(p.amount) || p.amount < 0)) throw bad('Bad share amount');
    if (people.reduce((a, p) => a + p.amount, 0) !== total) throw bad('Shares must add up to the total');
    return people.map((p) => ({ member: p.member, amount: p.amount }));
  }
  let weights = people.map(() => 1);
  if (splitType === 'percent') {
    weights = people.map((p) => Math.round(Number(p.percent) * 100));
    if (weights.some((w) => !(w >= 0)) || weights.reduce((a, b) => a + b, 0) !== 10000) throw bad('Percentages must add up to 100');
  }
  const amounts = allocate(total, weights);
  return people.map((p, i) => ({ member: p.member, amount: amounts[i] }));
}

// Net balance per currency per member. Positive = is owed money.
function balances(expenses, payments) {
  const out = {};
  const add = (c, m, v) => { out[c] ??= {}; out[c][m] = (out[c][m] || 0) + v; };
  for (const e of expenses) {
    for (const p of e.paidBy) add(e.currency, String(p.member), p.amount);
    for (const s of e.shares) add(e.currency, String(s.member), -s.amount);
  }
  for (const p of payments) {
    if (p.status !== 'confirmed') continue;
    add(p.currency, String(p.from), p.amount);
    add(p.currency, String(p.to), -p.amount);
  }
  return out;
}

// Fewest-transfer style settlement (greedy), kept separate for each currency.
function settlements(bal) {
  const list = [];
  for (const [currency, people] of Object.entries(bal)) {
    const owe = [], due = [];
    for (const [member, v] of Object.entries(people)) {
      if (v < 0) owe.push({ member, v: -v }); else if (v > 0) due.push({ member, v });
    }
    owe.sort((a, b) => b.v - a.v); due.sort((a, b) => b.v - a.v);
    let i = 0, j = 0;
    while (i < owe.length && j < due.length) {
      const amount = Math.min(owe[i].v, due[j].v);
      list.push({ currency, from: owe[i].member, to: due[j].member, amount });
      owe[i].v -= amount; due[j].v -= amount;
      if (!owe[i].v) i++;
      if (!due[j].v) j++;
    }
  }
  return list;
}

// Next due date. Monthly keeps the original day, clamped (31 Jan -> 28 Feb -> 31 Mar).
function nextDue(date, every, anchorDay) {
  const d = new Date(date);
  if (every === 'weekly' || every === 'fortnightly') { d.setUTCDate(d.getUTCDate() + (every === 'weekly' ? 7 : 14)); return d; }
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(anchorDay || d.getUTCDate(), last), d.getUTCHours()));
}

module.exports = { CURRENCIES, allocate, buildShares, balances, settlements, nextDue, isAmount, bad };
