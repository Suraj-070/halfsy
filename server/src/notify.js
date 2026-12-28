const { Activity, User } = require('./models');

const money = (a, c) => `${c} ${(a / 100).toFixed(2)}`;
const TEXT = {
  expense_added: (n) => `${n.actor} added ${n.title}: ${money(n.amount, n.currency)}`,
  payment_recorded: (n) => `${n.actor} says they paid you ${money(n.amount, n.currency)}. Please confirm.`,
  payment_confirmed: (n) => `${n.actor} confirmed your payment of ${money(n.amount, n.currency)}`,
  bill_added: (n) => `${n.actor} added the bill ${n.title}: ${money(n.amount, n.currency)}`,
  bill_paid: (n) => `${n.actor} paid ${n.title}: ${money(n.amount, n.currency)}`,
  joined: (n) => `${n.actor} joined the room`,
  comment: (n) => `${n.actor} commented on ${n.title}`,
};

// Saves the event for the in-app list, then sends a phone push to anyone who registered one.
async function notify(room, user, type, info = {}, to = null) {
  const item = { room: room._id, by: user._id, to, type, actor: user.name, ...info };
  await Activity.create(item);
  const ids = to ? [to] : room.members.filter((m) => m.user && String(m.user) !== String(user._id)).map((m) => m.user);
  const users = await User.find({ _id: { $in: ids } }).lean();
  const messages = users.flatMap((u) => u.pushTokens || []).map((token) => ({ to: token, title: room.name, body: TEXT[type](item), sound: 'default' }));
  if (!messages.length) return;
  // Not awaited: a slow push service must not slow down saving.
  fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(messages), signal: AbortSignal.timeout(10000),
  }).catch((e) => console.warn('Push not sent:', e.message));
}
module.exports = { notify };
