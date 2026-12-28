const test = require('node:test');
const assert = require('node:assert/strict');
const { Rate } = require('./memory-db');
const { createApp } = require('../src/app');
const { io } = require('socket.io-client');

test('two members: share, settle, lock, bills and privacy', async (t) => {
  await Rate.create({ key: 'USD', rates: { USD: 1, AUD: 1.5, NPR: 135, INR: 85 }, fetchedAt: new Date() });
  const server = createApp({ secret: 'x'.repeat(40), limit: 100 }).listen(0);
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, token, body) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const reg = async (name) => (await call('POST', '/auth/register', '', { name, email: `${name}@example.test`, password: 'test-password-1' })).body.token;
  const s = await reg('suraj'), a = await reg('asha'), x = await reg('stranger');
  assert.equal((await call('GET', '/expenses', 'junk')).status, 401);

  let room = (await call('POST', '/rooms', s, { name: 'Home' })).body;
  room = (await call('POST', `/rooms/${room._id}/members`, s, { name: 'Asha' })).body;
  const choose = (await call('POST', '/rooms/join', a, { code: room.code })).body.choose;
  room = (await call('POST', '/rooms/join', a, { code: room.code, claim: choose[0]._id })).body;
  assert.equal(room.members.length, 2);
  const [sm, am] = room.members.map((m) => m._id);

  const rent = await call('POST', '/expenses', a, { title: 'Rent', amount: 900000, currency: 'NPR', room: room._id });
  assert.equal(rent.status, 201);
  const mine = (await call('POST', '/expenses', s, { title: 'Lunch', amount: 1200, currency: 'AUD' })).body;
  assert.equal((await call('GET', '/expenses', s)).body.find((e) => e.title === 'Rent').myShare, 450000);
  assert.ok(!(await call('GET', '/expenses', a)).body.some((e) => e.title === 'Lunch'), 'personal stays private');
  assert.equal((await call('GET', `/rooms/${room._id}`, x)).status, 404);
  assert.equal((await call('DELETE', `/expenses/${mine._id}`, a)).status, 404);
  assert.equal((await call('DELETE', `/expenses/${rent.body._id}`, s)).status, 403);

  // share a personal expense into the room, then take it back
  const body = { title: 'Lunch', amount: 1200, currency: 'AUD', room: room._id };
  assert.equal((await call('PUT', `/expenses/${mine._id}`, s, body)).body.shares.length, 2);
  assert.equal((await call('PUT', `/expenses/${mine._id}`, s, { ...body, room: null })).body.shares.length, 0);

  assert.equal((await call('POST', `/rooms/${room._id}/leave`, s)).status, 409);
  const pay = { from: sm, to: am, amount: 450000, currency: 'NPR', sent: 'A$51' };
  assert.equal((await call('POST', `/rooms/${room._id}/payments`, s, { ...pay, amount: 450001 })).status, 400);
  const p = (await call('POST', `/rooms/${room._id}/payments`, s, pay)).body;
  assert.equal(p.status, 'pending');
  assert.equal((await call('POST', `/payments/${p._id}/confirm`, s)).status, 403);
  assert.equal((await call('POST', `/payments/${p._id}/confirm`, a)).status, 200);
  assert.equal((await call('GET', `/rooms/${room._id}`, s)).body.settlements.length, 0);
  assert.equal((await call('DELETE', `/expenses/${rent.body._id}`, a)).status, 409);

  const bill = (await call('POST', '/bills', s, { title: 'Power', amount: 4000, currency: 'AUD', every: 'monthly', nextDue: '2027-01-31T09:00:00Z', room: room._id })).body;
  assert.equal((await call('POST', `/bills/${bill._id}/paid`, s)).status, 200);
  assert.equal((await call('GET', '/bills', s)).body[0].nextDue.slice(0, 10), '2027-02-28');
  assert.equal((await call('GET', `/rooms/${room._id}`, s)).body.settlements[0].amount, 2000);

  // shared without splitting: visible to the room, no new debt, also for bills
  const seen = await call('POST', '/expenses', s, { title: 'Snacks', amount: 700, currency: 'AUD', room: room._id, splitType: 'none' });
  assert.equal(seen.body.shares.length, 1);
  const quiet = (await call('POST', '/bills', s, { title: 'Net', amount: 5000, currency: 'AUD', every: 'weekly', nextDue: '2027-01-04T09:00:00Z', room: room._id, splitType: 'none' })).body;
  await call('POST', `/bills/${quiet._id}/paid`, s);
  assert.equal((await call('GET', `/rooms/${room._id}`, s)).body.settlements[0].amount, 2000);
  const list = (await call('GET', '/rooms', s)).body;
  assert.deepEqual(list[0].balance, { AUD: 2000 });
  assert.equal(list[0].count, 4);
});

test('shared turns, undo, activity, budgets, password reset, account deletion', async (t) => {
  let code;
  const server = createApp({ secret: 'y'.repeat(40), limit: 100, sendCode: async (_, c) => { code = c; } }).listen(0);
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, token, body) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const reg = async (name) => (await call('POST', '/auth/register', '', { name, email: `${name}@two.test`, password: 'test-password-1' })).body.token;
  const s = await reg('sam'), a = await reg('ana');
  let room = (await call('POST', '/rooms', s, { name: 'Flat' })).body;
  room = (await call('POST', '/rooms/join', a, { code: room.code })).body;
  const [sm, am] = room.members.map((m) => m._id);

  // turns
  await call('POST', '/bills', s, { title: 'Rent', amount: 1000, currency: 'AUD', every: 'monthly', nextDue: '2027-01-05T12:00:00Z', room: room._id, rotate: true });
  let bill = (await call('GET', '/bills', a)).body[0];
  assert.equal(bill.turnName, 'sam');
  assert.equal((await call('DELETE', `/bills/${bill._id}`, a)).status, 403);
  assert.equal((await call('POST', `/bills/${bill._id}/paid`, s, { due: bill.nextDue })).status, 200);
  assert.equal((await call('POST', `/bills/${bill._id}/paid`, a, { due: bill.nextDue })).status, 409);
  bill = (await call('GET', '/bills', a)).body[0];
  assert.equal(bill.myTurn, true);
  assert.equal(String(bill.turn), am);
  assert.equal(bill.history[0].name, 'sam');

  const types = (await call('GET', '/activity', a)).body.map((x) => x.type);
  assert.ok(types.includes('bill_paid') && types.includes('bill_added'));

  // undo
  const e = (await call('POST', '/expenses', s, { title: 'Milk', amount: 300, currency: 'AUD' })).body;
  await call('DELETE', `/expenses/${e._id}`, s);
  assert.ok(!(await call('GET', '/expenses', s)).body.some((x) => x._id === e._id));
  assert.equal((await call('POST', `/expenses/${e._id}/restore`, a)).status, 404);
  assert.equal((await call('POST', `/expenses/${e._id}/restore`, s)).status, 200);
  assert.ok((await call('GET', '/expenses', s)).body.some((x) => x._id === e._id));

  const me = (await call('PATCH', '/me', s, { budgets: { total: 50000, food: 0 } })).body;
  assert.deepEqual(me.budgets, { total: 50000 });
  assert.equal((await call('PATCH', '/me', s, { budgets: { nope: 1 } })).status, 400);

  // password reset signs old sessions out
  assert.equal((await call('POST', '/auth/forgot', '', { email: 'nobody@two.test' })).status, 200);
  await call('POST', '/auth/forgot', '', { email: 'ana@two.test' });
  const reset = { email: 'ana@two.test', password: 'new-password-2' };
  assert.equal((await call('POST', '/auth/reset', '', { ...reset, code: code === '000000' ? '000001' : '000000' })).status, 400);
  const fresh = (await call('POST', '/auth/reset', '', { ...reset, code })).body.token;
  assert.equal((await call('GET', '/me', a)).status, 401);
  assert.equal((await call('POST', '/auth/reset', '', { ...reset, code })).status, 400);

  // account deletion keeps the room history for the others
  assert.equal((await call('DELETE', '/me', fresh, { password: 'wrong' })).status, 403);
  assert.equal((await call('DELETE', '/me', fresh, { password: 'new-password-2' })).status, 200);
  const after = (await call('GET', `/rooms/${room._id}`, s)).body;
  assert.equal(after.room.members.find((m) => m._id === am).name, 'Former member');
  assert.equal(after.expenses.length, 1);
  assert.equal((await call('GET', '/bills', s)).body[0].turnName, 'sam');
  assert.equal((await call('POST', '/auth/login', '', { email: 'ana@two.test', password: 'new-password-2' })).status, 401);
});

test('profile edits, room management, retried adds', async (t) => {
  const server = createApp({ secret: 'z'.repeat(40), limit: 100 }).listen(0);
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, token, body) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const reg = async (name) => (await call('POST', '/auth/register', '', { name, email: `${name}@three.test`, password: 'test-password-1' })).body.token;
  const o = await reg('owner'), g = await reg('guest');
  let room = (await call('POST', '/rooms', o, { name: 'Old' })).body;
  room = (await call('POST', '/rooms/join', g, { code: room.code })).body;
  const gm = room.members[1]._id;

  const avatar = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
  assert.equal((await call('PATCH', '/me', g, { name: 'Gina', avatar })).body.avatar, avatar);
  assert.equal((await call('PATCH', '/me', g, { avatar: 'data:text/html;base64,AAAA' })).status, 400);
  let view = (await call('GET', `/rooms/${room._id}`, o)).body;
  assert.equal(view.room.members[1].name, 'Gina');
  assert.equal(view.avatars[gm], avatar);
  assert.equal((await call('POST', '/me/email', g, { email: 'owner@three.test', password: 'test-password-1' })).status, 409);
  assert.equal((await call('POST', '/me/password', g, { password: 'nope', newPassword: 'another-pass-9' })).status, 403);
  const g2 = (await call('POST', '/me/password', g, { password: 'test-password-1', newPassword: 'another-pass-9' })).body.token;
  assert.equal((await call('GET', '/me', g)).status, 401);

  assert.equal((await call('PATCH', `/rooms/${room._id}`, g2, { name: 'Mine' })).status, 403);
  assert.equal((await call('PATCH', `/rooms/${room._id}`, o, { name: 'New' })).body.name, 'New');
  assert.notEqual((await call('POST', `/rooms/${room._id}/code`, o)).body.code, room.code);

  const body = { title: 'Tea', amount: 500, currency: 'AUD', clientId: 'abc-1' };
  const first = (await call('POST', '/expenses', o, body)).body, again = (await call('POST', '/expenses', o, body)).body;
  assert.equal(first._id, again._id);

  const shared = (await call('POST', '/expenses', o, { title: 'Gas', amount: 800, currency: 'AUD', room: room._id })).body;
  assert.equal((await call('DELETE', `/rooms/${room._id}/members/${gm}`, o)).status, 409);
  await call('DELETE', `/expenses/${shared._id}`, o);
  assert.equal((await call('DELETE', `/rooms/${room._id}/members/${gm}`, o)).status, 200);
  assert.equal((await call('GET', `/rooms/${room._id}`, g2)).status, 404);
  const next = (await call('POST', '/expenses', o, { title: 'Water', amount: 600, currency: 'AUD', room: room._id })).body;
  assert.equal(next.shares.length, 1, 'removed members are left out of new splits');
});

test('room media lists only that room\'s photos, to members only', async (t) => {
  require('cloudinary').v2.config({ cloud_name: 'demo', api_key: '1', api_secret: 's' });
  const { Expense } = require('./memory-db');
  const server = createApp({ secret: 'm'.repeat(40), limit: 100 }).listen(0);
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, token, body) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const reg = async (name) => (await call('POST', '/auth/register', '', { name, email: `${name}@four.test`, password: 'test-password-1' })).body.token;
  const a = await reg('pat'), b = await reg('out');
  const room = (await call('POST', '/rooms', a, { name: 'Pics' })).body;
  const e = (await call('POST', '/expenses', a, { title: 'Receipt', amount: 100, currency: 'AUD', room: room._id })).body;
  const doc = await Expense.findById(e._id);
  doc.image = { publicId: 'halfsy/x', format: 'jpg', thumbId: 'halfsy/thumbs/x' };
  await doc.save();
  const media = (await call('GET', `/rooms/${room._id}/media`, a)).body;
  assert.equal(media.length, 1);
  assert.match(media[0].url, /halfsy%2Fx/);
  assert.match(media[0].thumb, /halfsy%2Fthumbs%2Fx/);
  assert.equal(media[0].key, 'halfsy/x');
  assert.equal((await call('GET', `/rooms/${room._id}/media`, b)).status, 404);
});

test('a change in a room reaches the other member live, and strangers hear nothing', async () => {
  const server = createApp({ secret: 's'.repeat(40), limit: 100 });
  const http = server.listen(0);
  server.attachSync(http);
  const base = `http://127.0.0.1:${http.address().port}`;
  const call = async (path, body, token) => (await fetch(`${base}/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) })).json();
  const join = (name) => call('/auth/register', { name, email: `${name}@live.test`, password: 'test-password-1' });
  const [a, b, c] = [await join('ann'), await join('ben'), await join('cat')];
  const room = await call('/rooms', { name: 'Live' }, a.token);
  await call('/rooms/join', { code: room.code }, b.token);
  const open = (token) => new Promise((ok, no) => { const s = io(base, { auth: { token }, transports: ['websocket'] }); s.once('connect', () => ok(s)); s.once('connect_error', no); });
  await assert.rejects(open('nonsense'));
  const [sb, sc] = [await open(b.token), await open(c.token)];
  let heardByStranger = 0; sc.on('changed', () => { heardByStranger += 1; });
  const heard = new Promise((ok) => sb.once('changed', ok));
  await call('/expenses', { title: 'Milk', amount: 300, currency: 'AUD', room: room._id }, a.token);
  await heard;
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(heardByStranger, 0);
  sb.close(); sc.close(); http.closeAllConnections(); http.close();
});

test('recurring edits, shopping list and comments', async (t) => {
  const server = createApp({ secret: 'x'.repeat(40), limit: 100 }).listen(0);
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, token, body) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const reg = async (name) => (await call('POST', '/auth/register', '', { name, email: `${name}@list.test`, password: 'test-password-1' })).body.token;
  const s = await reg('suraj'), a = await reg('asha'), x = await reg('stranger');
  const room = (await call('POST', '/rooms', s, { name: 'Flat' })).body;
  await call('POST', '/rooms/join', a, { code: room.code });

  const bill = (await call('POST', '/bills', s, { title: 'Net', amount: 5000, currency: 'AUD', every: 'monthly', nextDue: '2027-01-31T12:00:00Z', room: room._id })).body;
  assert.equal((await call('PUT', `/bills/${bill._id}`, a, { amount: 1 })).status, 403);
  assert.equal((await call('PUT', `/bills/${bill._id}`, x, { amount: 1 })).status, 403);
  const paused = (await call('PUT', `/bills/${bill._id}`, s, { amount: 6000, paused: true })).body;
  assert.equal(paused.amount, 6000);
  assert.equal((await call('POST', `/bills/${bill._id}/paid`, s, {})).status, 409);

  const item = (await call('POST', `/rooms/${room._id}/list`, s, { name: 'Milk' })).body;
  assert.equal((await call('GET', `/rooms/${room._id}/list`, x)).status, 404);
  assert.equal((await call('PATCH', `/rooms/${room._id}/list/${item._id}`, a, { done: true })).body.doneName, 'asha');
  await call('POST', `/rooms/${room._id}/list/clear`, a, { ids: [item._id] });
  assert.equal((await call('GET', `/rooms/${room._id}/list`, s)).body.length, 0);

  const e = (await call('POST', '/expenses', s, { title: 'Food', amount: 4000, currency: 'AUD', room: room._id })).body;
  assert.equal((await call('POST', `/expenses/${e._id}/comments`, x, { text: 'hi' })).status, 404);
  assert.equal((await call('POST', `/expenses/${e._id}/comments`, a, { text: 'What was this?' })).status, 201);
  const seen = (await call('GET', '/expenses', s)).body.find((y) => y._id === e._id);
  assert.equal(seen.comments[0].text, 'What was this?');

  assert.deepEqual((await call('PATCH', '/me', s, { categories: ['Gym', ' Phone '] })).body.categories, ['Gym', 'Phone']);
  assert.equal((await call('PATCH', '/me', s, { categories: ['Gym', 'gym'] })).status, 400);
  assert.equal((await call('PATCH', '/me', s, { categories: ['Food'] })).status, 400);
  const gym = (await call('POST', '/expenses', s, { title: 'Pass', amount: 900, currency: 'AUD', category: 'Gym', note: 'Monthly pass' })).body;
  assert.equal(gym.note, 'Monthly pass');
  const kept = (await call('PUT', `/expenses/${gym._id}`, s, { title: 'Pass', amount: 950, currency: 'AUD', category: 'Gym' })).body;
  assert.equal(kept.note, 'Monthly pass');
});
