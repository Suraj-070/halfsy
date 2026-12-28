const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const cloudinary = require('cloudinary').v2;
const { createSync } = require('./sync');
const { User, Room, Expense, Payment, Bill, Activity, Item } = require('./models');
const { notify } = require('./notify');
const mail = require('./mail');
const M = require('./money');
const { currentRates } = require('./rates');

const { bad } = M;
const fail = (status, m) => Object.assign(new Error(m), { status });
const str = (v, what) => { if (typeof v !== 'string' || !v.trim()) throw bad(`${what} is required`); return v.trim(); };
const dateOf = (v) => { const d = v ? new Date(v) : new Date(); if (Number.isNaN(+d)) throw bad('Bad date'); return d; };
const amountOf = (v) => { if (!M.isAmount(v)) throw bad('Enter an amount above zero'); return v; };
const currencyOf = (v) => { if (!M.CURRENCIES.includes(v)) throw bad('Unsupported currency'); return v; };

async function myRoom(req, roomId) {
  const room = await Room.findOne({ _id: str(roomId, 'Room'), 'members.user': req.user._id });
  if (!room) throw fail(404, 'Room not found');
  return room;
}
const meIn = (room, user) => room.members.find((m) => String(m.user) === String(user._id));
const active = (room) => room.members.filter((m) => !m.gone);
const sha = (v) => crypto.createHash('sha256').update(v).digest('hex');
const CATEGORIES = ['total', 'rent', 'food', 'bills', 'study', 'travel', 'other'];
const myRooms = (req) => Room.find({ 'members.user': req.user._id }).lean();
const destroyImage = (image) => Promise.all([image?.publicId, image?.thumbId].filter(Boolean)
  .map((id) => cloudinary.uploader.destroy(id, { type: 'authenticated' }).catch(() => {})));
const dropImage = (e) => destroyImage(e.image);
const store = (buffer, options) => new Promise((ok, no) => cloudinary.uploader.upload_stream({ type: 'authenticated', format: 'jpg', ...options }, (err, out) => (err ? no(err) : ok(out))).end(buffer));
// A small square copy for grids and previews; the original is only loaded when a photo is opened.
const storeThumb = (buffer) => store(buffer, { folder: 'halfsy/thumbs', transformation: [{ width: 360, height: 360, crop: 'fill', quality: 'auto' }] });
const photo = (image) => ({ url: photoUrl(image), key: image.publicId, ...(image.thumbId && { thumb: photoUrl({ publicId: image.thumbId, format: image.format }), thumbKey: image.thumbId }) });

// Photos saved before thumbnails existed get one the first time they are listed.
const making = new Set();
async function addThumb(id, image) {
  if (making.has(image.publicId)) return;
  making.add(image.publicId);
  try {
    const res = await fetch(photoUrl(image), { signal: AbortSignal.timeout(20000) });
    if (!res.ok) return;
    const thumb = await storeThumb(Buffer.from(await res.arrayBuffer()));
    const e = await Expense.findById(id);
    if (e?.image?.publicId !== image.publicId) return await destroyImage({ thumbId: thumb.public_id });
    e.image = { publicId: image.publicId, format: image.format, thumbId: thumb.public_id };
    await e.save();
  } catch (err) { console.warn('Thumbnail not made:', err.message); } finally { making.delete(image.publicId); }
}

const photoUrl = (image) => cloudinary.utils.private_download_url(image.publicId, image.format, { type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 600 });

// Someone leaving or being removed: the name stays on old records, but they drop out of new splits and turns.
async function retire(room, member) {
  const rest = active(room).filter((m) => String(m._id) !== String(member._id));
  const order = active(room).map((m) => String(m._id));
  const next = rest.length ? (rest.find((m) => order.indexOf(String(m._id)) > order.indexOf(String(member._id))) || rest[0])._id : undefined;
  for (const bill of await Bill.find({ room: room._id })) {
    if (String(bill.turn) === String(member._id)) bill.turn = next;
    if (String(bill.owner) === String(member.user)) bill.owner = rest.find((m) => m.user)?.user || bill.owner;
    await bill.save();
  }
  await Payment.deleteMany({ room: room._id, status: 'pending', $or: [{ from: member._id }, { to: member._id }] });
  const heir = rest.find((m) => m.user);
  if (heir && String(room.owner) === String(member.user)) room.owner = heir.user;
  member.set({ user: null, gone: true });
}
const newCode = () => crypto.randomBytes(5).toString('hex').toUpperCase();
async function ownRoom(req) {
  const room = await myRoom(req, req.params.id);
  if (String(room.owner) !== String(req.user._id)) throw fail(403, 'Only the room owner can do that');
  return room;
}

// Permanently removes expenses whose undo window has passed.
async function purgeDeleted(olderThanMs = 60 * 60 * 1000) {
  for (const e of await Expense.find({ deletedAt: { $lt: new Date(Date.now() - olderThanMs) } })) {
    await dropImage(e);
    await e.deleteOne();
  }
}

// Builds the stored fields from the request body; shared by create and edit.
async function expenseFields(req) {
  const b = req.body;
  const out = {
    title: str(b.title, 'Title'), category: typeof b.category === 'string' ? b.category : 'other',
    amount: amountOf(b.amount), currency: currencyOf(b.currency), date: dateOf(b.date),
    room: null, paidBy: [], shares: [], splitType: 'equal',
    // Left alone when not sent, so an older app cannot wipe it.
    ...(typeof b.note === 'string' && { note: b.note.trim().slice(0, 500) }),
  };
  if (!b.room) return out;
  const room = await myRoom(req, b.room);
  const ids = new Set(room.members.map((m) => String(m._id)));
  const splitType = ['none', 'equal', 'custom', 'percent'].includes(b.splitType) ? b.splitType : 'equal';
  const people = b.people?.length ? b.people : active(room).map((m) => ({ member: String(m._id) }));
  const paidBy = b.paidBy?.length ? b.paidBy : [{ member: String(meIn(room, req.user)._id), amount: out.amount }];
  if ([...people, ...paidBy].some((p) => !ids.has(String(p.member)))) throw bad('That person is not in the room');
  if (paidBy.some((p) => !M.isAmount(p.amount)) || paidBy.reduce((a, p) => a + p.amount, 0) !== out.amount) throw bad('Paid amounts must add up to the total');
  return { ...out, room: room._id, splitType, paidBy, // 'none' shows it in the room but nobody owes anything: each payer keeps what they paid.
    shares: splitType === 'none' ? paidBy.map((p) => ({ member: p.member, amount: p.amount })) : M.buildShares(out.amount, splitType, people) };
}

// Once money has been confirmed as repaid, older shared expenses are locked.
async function assertNotSettled(e) {
  if (e.room && await Payment.exists({ room: e.room, currency: e.currency, status: 'confirmed', updatedAt: { $gte: e.createdAt } })) {
    throw fail(409, 'A repayment was already confirmed after this. Add a correcting expense instead.');
  }
}
async function editable(req) {
  const e = await Expense.findById(req.params.id);
  if (!e || e.deletedAt) throw fail(404, 'Not found');
  if (String(e.owner) !== String(req.user._id)) throw fail(e.room ? 403 : 404, e.room ? 'Only the person who added it can change this' : 'Not found');
  if (e.room) await myRoom(req, String(e.room));
  return e;
}
async function visible(req) {
  const e = await Expense.findById(req.params.id);
  if (e?.deletedAt) throw fail(404, 'Not found');
  if (e && String(e.owner) === String(req.user._id)) return e;
  if (e?.room && await Room.exists({ _id: e.room, 'members.user': req.user._id })) return e;
  throw fail(404, 'Not found');
}
const roomBalances = async (roomId) => M.balances(
  await Expense.find({ room: roomId, deletedAt: null }).lean(), await Payment.find({ room: roomId }).lean());

const announce = async (req, e) => {
  if (!e.room) return;
  const room = await Room.findById(e.room);
  await notify(room, req.user, 'expense_added', { title: e.title, amount: e.amount, currency: e.currency });
};

function createApp({ secret, limit = 20, sendCode = mail.sendCode }) {
  const app = express();
  const sync = createSync(secret);
  const origin = process.env.WEB_ORIGIN ? process.env.WEB_ORIGIN.split(',') : true;
  app.attachSync = (server) => sync.attach(server, origin);
  app.set('trust proxy', Number(process.env.TRUST_PROXY || 0)); // set to 1 behind Render, Railway etc.
  app.use(cors({ origin }));
  app.get('/health', (req, res) => res.send('ok'));
  app.use(express.json({ limit: '300kb' }));
  const profile = (u) => ({ id: u._id, name: u.name, email: u.email, currency: u.currency, budgets: u.budgets || {}, categories: [...(u.categories || [])], budgetCurrency: u.budgetCurrency || u.currency });
  const token = (u) => ({ token: jwt.sign({ id: u._id, v: u.tokenVersion || 0 }, secret, { expiresIn: '30d' }), user: profile(u) });
  const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit });
  const passwordOk = (p) => { if (typeof p !== 'string' || p.length < 8) throw bad('Password needs at least 8 characters'); return p; };

  app.post('/api/auth/register', authLimit, async (req, res) => {
    const { name, email, password, currency } = req.body;
    if (typeof password !== 'string' || password.length < 8) throw bad('Password needs at least 8 characters');
    const mail = str(email, 'Email').toLowerCase();
    if (await User.exists({ email: mail })) throw fail(409, 'That email is already registered');
    const u = await User.create({ name: str(name, 'Name'), email: mail, password: await bcrypt.hash(password, 10), currency: currencyOf(currency || 'AUD') });
    res.status(201).json(token(u));
  });
  app.post('/api/auth/login', authLimit, async (req, res) => {
    const u = await User.findOne({ email: str(req.body.email, 'Email').toLowerCase() });
    if (!u || !await bcrypt.compare(String(req.body.password || ''), u.password)) throw fail(401, 'Wrong email or password');
    res.json(token(u));
  });

  // Forgot password: a 6 digit code by email. The answer is the same whether or not the address exists.
  app.post('/api/auth/forgot', authLimit, async (req, res) => {
    const u = await User.findOne({ email: str(req.body.email, 'Email').toLowerCase() });
    if (u) {
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      u.set({ resetHash: sha(code), resetExpires: new Date(Date.now() + 15 * 60 * 1000), resetTries: 0 });
      await u.save();
      await sendCode(u.email, code).catch((e) => console.warn('Reset email failed:', e.message));
    }
    res.json({ ok: true });
  });
  app.post('/api/auth/reset', authLimit, async (req, res) => {
    const password = passwordOk(req.body.password);
    const u = await User.findOne({ email: str(req.body.email, 'Email').toLowerCase() });
    const wrong = () => bad('That code is wrong or has expired');
    if (!u?.resetHash || u.resetExpires < new Date() || u.resetTries >= 5) throw wrong();
    if (sha(String(req.body.code || '').trim()) !== u.resetHash) { u.resetTries += 1; await u.save(); throw wrong(); }
    u.set({ password: await bcrypt.hash(password, 10), resetHash: null, resetExpires: null, resetTries: 0, tokenVersion: (u.tokenVersion || 0) + 1 });
    await u.save();
    res.json(token(u));
  });

  app.use('/api', async (req, res, next) => {
    try {
      const { id, v } = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), secret);
      req.user = await User.findById(id);
      if (!req.user || (req.user.tokenVersion || 0) !== (v || 0)) throw new Error();
      next();
    } catch { res.status(401).json({ error: 'Please sign in' }); }
  });

  app.use('/api', sync.watch);

  const full = (u) => ({ ...profile(u), avatar: u.avatar || null });
  app.get('/api/me', async (req, res) => res.json(full(req.user)));
  const checkPassword = async (req) => { if (!await bcrypt.compare(String(req.body.password || ''), req.user.password)) throw fail(403, 'Wrong password'); };
  app.post('/api/me/email', authLimit, async (req, res) => {
    await checkPassword(req);
    const mail = str(req.body.email, 'Email').toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(mail)) throw bad('Enter a valid email');
    const other = await User.findOne({ email: mail });
    if (other && String(other._id) !== String(req.user._id)) throw fail(409, 'That email is already registered');
    req.user.email = mail;
    await req.user.save();
    res.json(profile(req.user));
  });
  app.post('/api/me/password', authLimit, async (req, res) => {
    await checkPassword(req);
    req.user.set({ password: await bcrypt.hash(passwordOk(req.body.newPassword), 10), tokenVersion: (req.user.tokenVersion || 0) + 1 });
    await req.user.save();
    res.json(token(req.user)); // other devices are signed out, this one gets a new token
  });
  app.patch('/api/me', async (req, res) => {
    const { name, avatar } = req.body;
    if (avatar !== undefined) {
      if (avatar && !(typeof avatar === 'string' && avatar.length < 200000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(avatar))) throw bad('That photo is too large or not a JPG');
      req.user.avatar = avatar || undefined;
    }
    if (name !== undefined) {
      req.user.name = str(name, 'Name').slice(0, 60);
      for (const room of await Room.find({ 'members.user': req.user._id })) {
        meIn(room, req.user).name = req.user.name;
        await room.save();
      }
    }
    if (req.body.currency) req.user.currency = currencyOf(req.body.currency);
    if (req.body.categories !== undefined) {
      const list = req.body.categories;
      const names = Array.isArray(list) ? list.map((x) => str(x, 'Category name')) : null;
      const taken = new Set([...CATEGORIES, 'rooms', 'calendar']);
      if (!names || names.length > 20) throw bad('You can have up to 20 of your own categories');
      for (const name of names) {
        if (name.length > 24) throw bad('Keep category names under 25 letters');
        if (taken.has(name.toLowerCase())) throw bad(`${name} already exists`);
        taken.add(name.toLowerCase());
      }
      req.user.categories = names;
    }
    if (req.body.budgets) {
      const entries = Object.entries(req.body.budgets).filter(([, v]) => v);
      if (entries.some(([k, v]) => !CATEGORIES.includes(k) || !M.isAmount(v))) throw bad('Bad budget');
      req.user.set({ budgets: Object.fromEntries(entries), budgetCurrency: currencyOf(req.body.budgetCurrency || req.user.currency) });
    }
    await req.user.save();
    res.json(full(req.user));
  });
  // Phone push tokens. A device belongs to whoever signed in on it last.
  app.post('/api/me/push', async (req, res) => {
    const t = str(req.body.token, 'Token');
    if (!/^Expo(nent)?PushToken\[.+\]$/.test(t)) throw bad('Bad push token');
    for (const other of await User.find({ pushTokens: t })) {
      if (String(other._id) === String(req.user._id)) continue;
      other.pushTokens = other.pushTokens.filter((x) => x !== t);
      await other.save();
    }
    if (!req.user.pushTokens.includes(t)) req.user.pushTokens.push(t);
    await req.user.save();
    res.json({ ok: true });
  });
  app.post('/api/me/push/remove', async (req, res) => {
    req.user.pushTokens = req.user.pushTokens.filter((x) => x !== req.body.token);
    await req.user.save();
    res.json({ ok: true });
  });

  // Delete account. Personal data goes; shared room records stay for the others, without the name.
  app.delete('/api/me', authLimit, async (req, res) => {
    if (!await bcrypt.compare(String(req.body.password || ''), req.user.password)) throw fail(403, 'Wrong password');
    const uid = req.user._id;
    const erase = async (query) => { for (const e of await Expense.find(query)) { await dropImage(e); await e.deleteOne(); } };
    for (const room of await Room.find({ 'members.user': uid })) {
      const me = meIn(room, req.user);
      const heir = room.members.find((m) => m.user && String(m.user) !== String(uid));
      if (!heir) {
        await erase({ room: room._id });
        await Promise.all([Payment.deleteMany({ room: room._id }), Bill.deleteMany({ room: room._id }), Item.deleteMany({ room: room._id }), Activity.deleteMany({ room: room._id })]);
        await room.deleteOne();
        continue;
      }
      await Payment.deleteMany({ room: room._id, status: 'pending', $or: [{ from: me._id }, { to: me._id }] });
      for (const e of await Expense.find({ room: room._id })) {
        if (String(e.owner) === String(uid)) { await dropImage(e); e.image = undefined; }
        for (const h of e.history) if (h.by === req.user.name) h.by = 'Former member';
        for (const c of e.comments || []) if (String(c.user) === String(uid)) c.name = 'Former member';
        await e.save();
      }
      for (const bill of await Bill.find({ room: room._id })) {
        if (String(bill.owner) === String(uid)) bill.owner = heir.user;
        if (String(bill.turn) === String(me._id)) bill.turn = heir._id;
        for (const h of bill.history) if (String(h.member) === String(me._id)) h.name = 'Former member';
        await bill.save();
      }
      me.set({ user: null, name: 'Former member', gone: true });
      if (String(room.owner) === String(uid)) room.owner = heir.user;
      await room.save();
    }
    await erase({ owner: uid, room: null });
    await Bill.deleteMany({ owner: uid, room: null });
    await Activity.deleteMany({ $or: [{ by: uid }, { to: uid }] });
    await req.user.deleteOne();
    res.json({ ok: true });
  });

  app.get('/api/activity', async (req, res) => {
    const rooms = await myRooms(req);
    const names = Object.fromEntries(rooms.map((r) => [String(r._id), r.name]));
    const list = await Activity.find({ room: { $in: rooms.map((r) => r._id) }, by: { $ne: req.user._id }, $or: [{ to: null }, { to: req.user._id }] }).sort({ createdAt: -1 }).limit(50).lean();
    res.json(list.map((a) => ({ ...a, roomName: names[String(a.room)] })));
  });
  app.get('/api/rates', async (req, res) => res.json(await currentRates() || { rates: null }));

  // Rooms
  app.get('/api/rooms', async (req, res) => {
    const rooms = await Room.find({ 'members.user': req.user._id }).lean();
    res.json(await Promise.all(rooms.map(async (r) => {
      const [expenses, payments] = await Promise.all([Expense.find({ room: r._id, deletedAt: null }).lean(), Payment.find({ room: r._id }).lean()]);
      const me = String(meIn(r, req.user)._id);
      const balance = Object.fromEntries(Object.entries(M.balances(expenses, payments)).filter(([, b]) => b[me]).map(([c, b]) => [c, b[me]]));
      return { ...r, count: expenses.length, balance };
    })));
  });
  app.post('/api/rooms', async (req, res) => {
    const room = await Room.create({
      name: str(req.body.name, 'Room name'), owner: req.user._id,
      code: newCode(),
      members: [{ name: req.user.name, user: req.user._id }],
    });
    res.status(201).json(room);
  });
  // Join by code. If people were added by name, `claim` lets the joiner take over that spot.
  app.post('/api/rooms/join', authLimit, async (req, res) => {
    const room = await Room.findOne({ code: str(req.body.code, 'Code').toUpperCase() });
    if (!room) throw fail(404, 'No room with that code');
    if (!meIn(room, req.user)) {
      const open = room.members.filter((m) => !m.user && !m.gone);
      const spot = open.find((m) => String(m._id) === req.body.claim);
      if (open.length && req.body.claim === undefined) return res.json({ choose: open.map((m) => ({ _id: m._id, name: m.name })) });
      if (spot) spot.user = req.user._id; else room.members.push({ name: req.user.name, user: req.user._id });
      await room.save();
      await notify(room, req.user, 'joined');
    }
    res.json(room);
  });
  app.post('/api/rooms/:id/members', async (req, res) => {
    const room = await myRoom(req, req.params.id);
    room.members.push({ name: str(req.body.name, 'Name') });
    await room.save();
    res.status(201).json(room);
  });
  app.post('/api/rooms/:id/leave', async (req, res) => {
    const room = await myRoom(req, req.params.id);
    const me = meIn(room, req.user);
    const bal = await roomBalances(room._id);
    if (Object.values(bal).some((b) => b[String(me._id)])) throw fail(409, 'Settle your balance before leaving');
    await retire(room, me);
    await room.save();
    res.json({ ok: true });
  });
  // Every photo attached to the room's expenses, newest first, each with a short-lived private link.
  app.get('/api/rooms/:id/media', async (req, res) => {
    const room = await myRoom(req, req.params.id);
    const list = await Expense.find({ room: room._id, deletedAt: null }).sort({ date: -1 }).lean();
    const withPhoto = list.filter((e) => e.image?.publicId);
    res.json(withPhoto.map((e) => ({
      _id: e._id, title: e.title, amount: e.amount, currency: e.currency, date: e.date, paidBy: e.paidBy, rates: e.rates, ...photo(e.image),
    })));
    // One at a time, after replying, so the screen never waits for this.
    (async () => { for (const e of withPhoto.filter((x) => !x.image.thumbId).slice(0, 30)) await addThumb(e._id, e.image); })();
  });
  // Room management, for the person who created the room.
  app.patch('/api/rooms/:id', async (req, res) => {
    const room = await ownRoom(req);
    room.name = str(req.body.name, 'Room name').slice(0, 60);
    await room.save();
    res.json(room);
  });
  app.post('/api/rooms/:id/code', async (req, res) => {
    const room = await ownRoom(req);
    room.code = newCode();
    await room.save();
    res.json(room);
  });
  app.delete('/api/rooms/:id/members/:member', async (req, res) => {
    const room = await ownRoom(req);
    const m = room.members.id(req.params.member);
    if (!m || m.gone) throw fail(404, 'Not found');
    if (String(m.user) === String(req.user._id)) throw bad('Use "Leave room" to remove yourself');
    if (Object.values(await roomBalances(room._id)).some((b) => b[String(m._id)])) throw fail(409, 'Settle their balance before removing them');
    await retire(room, m);
    await room.save();
    res.json(room);
  });
  app.get('/api/rooms/:id', async (req, res) => {
    const room = await myRoom(req, req.params.id);
    const expenses = await Expense.find({ room: room._id, deletedAt: null }).sort({ date: -1 }).lean();
    const payments = await Payment.find({ room: room._id }).sort({ createdAt: -1 }).lean();
    const users = await User.find({ _id: { $in: room.members.filter((m) => m.user).map((m) => m.user) } }).lean();
    const avatars = Object.fromEntries(room.members.map((m) => [String(m._id), users.find((u) => String(u._id) === String(m.user))?.avatar]).filter(([, v]) => v));
    res.json({ avatars, isOwner: String(room.owner) === String(req.user._id), room, expenses, payments, me: meIn(room, req.user)._id, settlements: M.settlements(M.balances(expenses, payments)) });
  });

  // Repayments: recorded by either side; the receiver confirms.
  app.post('/api/rooms/:id/payments', async (req, res) => {
    const room = await myRoom(req, req.params.id);
    const me = String(meIn(room, req.user)._id);
    const { from, to } = req.body;
    const a = room.members.id(from), b = room.members.id(to);
    if (!a || !b || String(from) === String(to)) throw bad('Pick who paid whom');
    if (me !== String(from) && me !== String(to)) throw fail(403, 'You can only record your own repayments');
    const amount = amountOf(req.body.amount), currency = currencyOf(req.body.currency);
    const owed = M.balances(await Expense.find({ room: room._id, deletedAt: null }).lean(), await Payment.find({ room: room._id }).lean())[currency] || {};
    const waiting = (await Payment.find({ room: room._id, currency, from, status: 'pending' })).reduce((s, p) => s + p.amount, 0);
    if (amount > -(owed[String(from)] || 0) - waiting) throw bad('That is more than is still owed');
    // Confirmed at once if the receiver records it, or has no account to confirm with.
    const status = me === String(to) || !b.user ? 'confirmed' : 'pending';
    const sent = typeof req.body.sent === 'string' ? req.body.sent : '';
    const payment = await Payment.create({ room: room._id, from, to, amount, currency, sent, status, rates: (await currentRates())?.rates });
    if (status === 'pending') await notify(room, req.user, 'payment_recorded', { amount, currency }, b.user);
    res.status(201).json(payment);
  });
  app.post('/api/payments/:id/:action', async (req, res) => {
    const p = await Payment.findById(req.params.id);
    if (!p || p.status !== 'pending') throw fail(404, 'Nothing to update');
    const room = await myRoom(req, String(p.room));
    const me = String(meIn(room, req.user)._id);
    if (req.params.action === 'confirm' && me === String(p.to)) {
      p.status = 'confirmed'; p.rates = (await currentRates())?.rates; await p.save();
      const payer = room.members.id(p.from)?.user;
      if (payer) await notify(room, req.user, 'payment_confirmed', { amount: p.amount, currency: p.currency }, payer);
      return res.json(p);
    }
    if (req.params.action === 'cancel' && (me === String(p.to) || me === String(p.from))) { await p.deleteOne(); return res.json({ ok: true }); }
    throw fail(403, 'Not allowed');
  });

  // Expenses
  app.get('/api/expenses', async (req, res) => {
    const rooms = await myRooms(req);
    const mine = Object.fromEntries(rooms.map((r) => [String(r._id), String(meIn(r, req.user)._id)]));
    const list = await Expense.find({ deletedAt: null, $or: [{ owner: req.user._id, room: null }, { room: { $in: rooms.map((r) => r._id) } }] }).sort({ date: -1 }).lean();
    res.json(list.map((e) => ({
      ...e, mine: String(e.owner) === String(req.user._id),
      myShare: e.room ? e.shares.find((s) => String(s.member) === mine[String(e.room)])?.amount || 0 : e.amount,
    })));
  });
  app.post('/api/expenses', async (req, res) => {
    const clientId = typeof req.body.clientId === 'string' ? req.body.clientId.slice(0, 64) : undefined;
    if (clientId) {
      const done = await Expense.findOne({ owner: req.user._id, clientId });
      if (done) return res.json(done);
    }
    const fields = await expenseFields(req);
    const e = await Expense.create({ ...fields, clientId, owner: req.user._id, rates: (await currentRates())?.rates, history: [{ by: req.user.name, action: 'added' }] });
    await announce(req, e);
    res.status(201).json(e);
  });
  app.put('/api/expenses/:id', async (req, res) => {
    const e = await editable(req);
    await assertNotSettled(e);
    const fields = await expenseFields(req);
    const wasPersonal = !e.room;
    e.set(fields);
    e.history.push({ by: req.user.name, action: 'edited' });
    await e.save();
    if (wasPersonal) await announce(req, e);
    res.json(e);
  });
  app.delete('/api/expenses/:id', async (req, res) => {
    const e = await editable(req);
    await assertNotSettled(e);
    e.deletedAt = new Date();
    await e.save();
    res.json({ ok: true });
  });
  app.post('/api/expenses/:id/restore', async (req, res) => {
    const e = await Expense.findById(req.params.id);
    if (!e?.deletedAt || String(e.owner) !== String(req.user._id) || Date.now() - e.deletedAt > 10 * 60 * 1000) throw fail(404, 'Too late to undo');
    if (e.room) await myRoom(req, String(e.room));
    await assertNotSettled(e);
    e.deletedAt = null;
    await e.save();
    res.json(e);
  });

  // Attachments are private on Cloudinary and served through short-lived links.
  const upload = multer({
    storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, f, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp', 'image/heic'].includes(f.mimetype)),
  });
  app.post('/api/expenses/:id/image', upload.single('image'), async (req, res) => {
    const e = await editable(req);
    if (!process.env.CLOUDINARY_URL) throw fail(503, 'Photo storage is not set up on the server');
    if (!req.file) throw bad('Choose a JPG, PNG, WEBP or HEIC image under 5 MB');
    const r = await store(req.file.buffer, { folder: 'halfsy' });
    // A missing thumbnail must not fail the upload; it is made later.
    const thumb = await storeThumb(req.file.buffer).catch(() => null);
    await destroyImage(e.image);
    e.image = { publicId: r.public_id, format: r.format, thumbId: thumb?.public_id };
    await e.save();
    res.json(e);
  });
  app.get('/api/expenses/:id/image', async (req, res) => {
    const e = await visible(req);
    if (!e.image?.publicId) throw fail(404, 'No photo');
    res.json(photo(e.image));
  });
  app.delete('/api/expenses/:id/image', async (req, res) => {
    const e = await editable(req);
    await destroyImage(e.image);
    e.image = undefined;
    await e.save();
    res.json(e);
  });

  // Comments belong to shared expenses, so questions stay next to the amount.
  app.post('/api/expenses/:id/comments', async (req, res) => {
    const e = await visible(req);
    if (!e.room) throw bad('Comments are for room expenses');
    const room = await myRoom(req, String(e.room));
    const text = str(req.body.text, 'Comment').slice(0, 500);
    if (e.comments.length >= 100) throw bad('This expense has too many comments');
    e.comments.push({ user: req.user._id, name: req.user.name, text });
    await e.save();
    await notify(room, req.user, 'comment', { title: e.title });
    res.status(201).json(e);
  });

  // Shopping list
  app.get('/api/rooms/:id/list', async (req, res) => {
    const room = await myRoom(req, req.params.id);
    res.json(await Item.find({ room: room._id }).sort({ createdAt: 1 }).lean());
  });
  app.post('/api/rooms/:id/list', async (req, res) => {
    const room = await myRoom(req, req.params.id);
    const name = str(req.body.name, 'Item').slice(0, 80);
    if ((await Item.find({ room: room._id }).lean()).length >= 100) throw bad('The list is full');
    res.status(201).json(await Item.create({ room: room._id, name, by: req.user._id, byName: req.user.name }));
  });
  app.post('/api/rooms/:id/list/clear', async (req, res) => {
    const room = await myRoom(req, req.params.id);
    const ids = Array.isArray(req.body.ids) ? req.body.ids.filter((x) => typeof x === 'string') : [];
    await Item.deleteMany({ room: room._id, _id: { $in: ids } });
    res.json({ ok: true });
  });
  app.patch('/api/rooms/:id/list/:item', async (req, res) => {
    const room = await myRoom(req, req.params.id);
    const item = await Item.findById(req.params.item);
    if (!item || String(item.room) !== String(room._id)) throw fail(404, 'Not found');
    item.done = !!req.body.done;
    item.doneName = item.done ? req.user.name : undefined;
    await item.save();
    res.json(item);
  });

  // Recurring bills. Personal ones are private; room ones are visible to the whole room.
  app.get('/api/bills', async (req, res) => {
    const rooms = await myRooms(req);
    const bills = await Bill.find({ $or: [{ owner: req.user._id, room: null }, { room: { $in: rooms.map((r) => r._id) } }] }).sort({ nextDue: 1 }).lean();
    res.json(bills.map((b) => {
      const room = rooms.find((r) => String(r._id) === String(b.room));
      const turn = b.rotate ? room?.members.find((m) => String(m._id) === String(b.turn)) : null;
      return {
        ...b, mine: String(b.owner) === String(req.user._id), roomName: room?.name,
        turnName: turn?.name, myTurn: !!turn && String(turn.user) === String(req.user._id),
        turnHasNoAccount: !!turn && !turn.user && !turn.gone,
      };
    }));
  });
  app.post('/api/bills', async (req, res) => {
    const b = req.body, due = dateOf(b.nextDue);
    const room = b.room ? await myRoom(req, b.room) : null;
    if (!['weekly', 'fortnightly', 'monthly'].includes(b.every)) throw bad('Pick how often it repeats');
    const rotate = !!room && !!b.rotate;
    const turn = rotate ? (b.turn || meIn(room, req.user)._id) : undefined;
    if (rotate && !active(room).some((m) => String(m._id) === String(turn))) throw bad('That person is not in the room');
    const bill = await Bill.create({
      owner: req.user._id, room: room?._id || null, title: str(b.title, 'Title'), category: b.category, amount: amountOf(b.amount),
      currency: currencyOf(b.currency), splitType: b.splitType === 'none' ? 'none' : 'equal', every: b.every, nextDue: due, anchorDay: due.getUTCDate(), rotate, turn,
    });
    if (room) await notify(room, req.user, 'bill_added', { title: bill.title, amount: bill.amount, currency: bill.currency });
    res.status(201).json(bill);
  });
  app.put('/api/bills/:id', async (req, res) => {
    const bill = await Bill.findById(req.params.id);
    if (!bill) throw fail(404, 'Not found');
    if (String(bill.owner) !== String(req.user._id)) throw fail(bill.room ? 403 : 404, bill.room ? 'Only the person who added it can change this' : 'Not found');
    if (bill.room) await myRoom(req, String(bill.room));
    const b = req.body;
    if (b.title !== undefined) bill.title = str(b.title, 'Title');
    if (b.amount !== undefined) bill.amount = amountOf(b.amount);
    if (b.currency !== undefined) bill.currency = currencyOf(b.currency);
    if (b.every !== undefined) {
      if (!['weekly', 'fortnightly', 'monthly'].includes(b.every)) throw bad('Pick how often it repeats');
      bill.every = b.every;
    }
    if (b.nextDue !== undefined) {
      const due = dateOf(b.nextDue);
      // Keep the usual day of the month unless the date itself was moved.
      if (+due !== +bill.nextDue) { bill.nextDue = due; bill.anchorDay = due.getUTCDate(); }
    }
    if (b.paused !== undefined) bill.paused = !!b.paused;
    await bill.save();
    res.json(bill);
  });
  app.delete('/api/bills/:id', async (req, res) => {
    const bill = await Bill.findById(req.params.id);
    if (!bill) return res.json({ ok: true });
    if (String(bill.owner) !== String(req.user._id)) throw fail(bill.room ? 403 : 404, bill.room ? 'Only the person who added it can delete this' : 'Not found');
    await bill.deleteOne();
    res.json({ ok: true });
  });
  // Mark as paid: logs the expense, records who paid, moves to the next date and the next person.
  app.post('/api/bills/:id/paid', async (req, res) => {
    const bill = await Bill.findById(req.params.id);
    if (!bill || (!bill.room && String(bill.owner) !== String(req.user._id))) throw fail(404, 'Not found');
    if (bill.paused) throw fail(409, 'This bill is paused');
    const room = bill.room ? await myRoom(req, String(bill.room)) : null;
    const asked = req.body || {};
    // The app sends the date it was looking at, so two people cannot pay the same period twice.
    if (asked.due && +new Date(asked.due) !== +bill.nextDue) throw fail(409, 'Already marked as paid');
    let payer = null;
    if (room) {
      payer = meIn(room, req.user);
      // Someone added by name cannot tap for themselves, so anyone can record their turn.
      const named = bill.rotate && asked.payer && String(asked.payer) === String(bill.turn) && active(room).find((m) => String(m._id) === String(bill.turn) && !m.user);
      if (named) payer = named;
    }
    req.body = {
      title: bill.title, category: bill.category, amount: bill.amount, currency: bill.currency, splitType: bill.splitType,
      room: room ? String(room._id) : null, paidBy: payer ? [{ member: String(payer._id), amount: bill.amount }] : undefined,
    };
    const fields = await expenseFields(req);
    const update = { nextDue: M.nextDue(bill.nextDue, bill.every, bill.anchorDay) };
    if (payer) {
      update.history = [...bill.toObject().history, { member: payer._id, name: payer.name, date: bill.nextDue, amount: bill.amount, at: new Date() }].slice(-12);
      if (bill.rotate) {
        const order = active(room);
        update.turn = order[(order.findIndex((m) => String(m._id) === String(payer._id)) + 1) % order.length]._id;
      }
    }
    // Only one tap wins if the button is pressed twice.
    const moved = await Bill.updateOne({ _id: bill._id, nextDue: bill.nextDue }, update);
    if (!moved.modifiedCount) throw fail(409, 'Already marked as paid');
    await Expense.create({ ...fields, owner: req.user._id, rates: (await currentRates())?.rates, history: [{ by: req.user.name, action: 'paid bill' }] });
    if (room) await notify(room, req.user, 'bill_paid', { actor: payer.name, title: bill.title, amount: bill.amount, currency: bill.currency });
    res.json({ ok: true });
  });

  app.use((err, req, res, next) => {
    const status = err.status || (err.name === 'CastError' || err.name === 'ValidationError' || err.name === 'MulterError' ? 400 : 500);
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'Something went wrong' : err.message });
  });
  return app;
}
module.exports = { createApp, purgeDeleted };
