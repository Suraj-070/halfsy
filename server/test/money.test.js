const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/money');

test('equal split never loses a cent', () => {
  assert.deepEqual(M.allocate(100, [1, 1, 1]), [34, 33, 33]);
  for (let t = 1; t < 500; t++) for (let n = 1; n < 7; n++) assert.equal(M.allocate(t, Array(n).fill(1)).reduce((a, b) => a + b), t);
});
test('percent and custom are validated', () => {
  assert.deepEqual(M.buildShares(1000, 'percent', [{ member: 'a', percent: 70 }, { member: 'b', percent: 30 }]).map((s) => s.amount), [700, 300]);
  assert.throws(() => M.buildShares(1000, 'percent', [{ member: 'a', percent: 70 }]), /100/);
  assert.throws(() => M.buildShares(1000, 'custom', [{ member: 'a', amount: 999 }]), /add up/);
});
test('balances stay separate per currency and pending payments do not count', () => {
  const ex = [
    { currency: 'NPR', paidBy: [{ member: 'asha', amount: 900000 }], shares: [{ member: 'asha', amount: 450000 }, { member: 's', amount: 450000 }] },
    { currency: 'AUD', paidBy: [{ member: 's', amount: 4000 }], shares: [{ member: 'asha', amount: 2000 }, { member: 's', amount: 2000 }] },
  ];
  const pay = [{ currency: 'NPR', from: 's', to: 'asha', amount: 450000, status: 'pending' }];
  assert.deepEqual(M.settlements(M.balances(ex, pay)), [
    { currency: 'NPR', from: 's', to: 'asha', amount: 450000 },
    { currency: 'AUD', from: 'asha', to: 's', amount: 2000 },
  ]);
  pay[0].status = 'confirmed';
  assert.equal(M.settlements(M.balances(ex, pay)).length, 1);
});
test('monthly bills keep their day', () => {
  const feb = M.nextDue('2027-01-31T00:00:00Z', 'monthly', 31);
  assert.equal(feb.toISOString().slice(0, 10), '2027-02-28');
  assert.equal(M.nextDue(feb, 'monthly', 31).toISOString().slice(0, 10), '2027-03-31');
  assert.equal(M.nextDue('2026-12-28T00:00:00Z', 'fortnightly').toISOString().slice(0, 10), '2027-01-11');
});
