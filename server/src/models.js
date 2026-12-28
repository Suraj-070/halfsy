const { Schema, model } = require('mongoose');
const { CURRENCIES } = require('./money');
const id = Schema.Types.ObjectId;
const currency = { type: String, enum: CURRENCIES, required: true };
const part = [{ _id: false, member: id, amount: Number }];
const t = { timestamps: true };

exports.User = model('User', new Schema({
  name: { type: String, required: true, maxlength: 60 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  currency: { ...currency, default: 'AUD' },
  budgets: { type: Object, default: {} }, // minor units per category plus "total", in budgetCurrency
  budgetCurrency: String,
  categories: [String], // the person's own expense categories
  avatar: String, // small JPEG data URL, resized by the app
  pushTokens: [String],
  resetHash: String,
  resetExpires: Date,
  resetTries: Number,
  tokenVersion: { type: Number, default: 0 }, // bumped on password reset to sign other devices out
}, t));

exports.Room = model('Room', new Schema({
  name: { type: String, required: true, maxlength: 60 },
  code: { type: String, unique: true },
  owner: id,
  members: [{ name: { type: String, maxlength: 60 }, user: { type: id, default: null }, gone: { type: Boolean, default: false } }],
}, t));

exports.Expense = model('Expense', new Schema({
  owner: { type: id, required: true, index: true },
  room: { type: id, default: null, index: true },
  title: { type: String, required: true, maxlength: 100 },
  category: { type: String, default: 'other', maxlength: 30 },
  amount: { type: Number, required: true },
  currency,
  date: { type: Date, default: Date.now },
  splitType: { type: String, enum: ['none', 'equal', 'custom', 'percent'], default: 'equal' },
  note: { type: String, maxlength: 500 },
  paidBy: part,
  shares: part,
  rates: { type: Object }, // USD-based snapshot, so past totals do not move
  image: { publicId: String, format: String, thumbId: String },
  clientId: { type: String, maxlength: 64 }, // lets the app retry an offline add without duplicating it
  deletedAt: { type: Date, default: null }, // soft delete, so it can be undone
  history: [{ _id: false, by: String, action: String, at: { type: Date, default: Date.now } }],
  comments: [{ _id: false, user: id, name: String, text: { type: String, maxlength: 500 }, at: { type: Date, default: Date.now } }],
}, t));

exports.Payment = model('Payment', new Schema({
  room: { type: id, index: true },
  from: id,
  to: id,
  currency,
  amount: Number,
  sent: { type: String, maxlength: 60 }, // e.g. "A$51", free text for the record
  status: { type: String, enum: ['pending', 'confirmed'], default: 'pending' },
  rates: Object,
}, t));

exports.Bill = model('Bill', new Schema({
  owner: { type: id, index: true },
  room: { type: id, default: null },
  title: { type: String, required: true, maxlength: 100 },
  category: { type: String, default: 'bills' },
  amount: Number,
  currency,
  every: { type: String, enum: ['weekly', 'fortnightly', 'monthly'], default: 'monthly' },
  nextDue: { type: Date, required: true },
  splitType: { type: String, enum: ['none', 'equal'], default: 'equal' },
  anchorDay: Number,
  rotate: { type: Boolean, default: false }, // room members take turns paying
  turn: id,
  paused: { type: Boolean, default: false },
  history: [{ _id: false, member: id, name: String, date: Date, amount: Number, at: { type: Date, default: Date.now } }],
}, t));

// The room's shared shopping list.
exports.Item = model('Item', new Schema({
  room: { type: id, required: true, index: true },
  name: { type: String, required: true, maxlength: 80 },
  by: id,
  byName: String,
  done: { type: Boolean, default: false },
  doneName: String,
}, t));

exports.Activity = model('Activity', new Schema({
  room: { type: id, index: true },
  by: id, // user who did it
  to: { type: id, default: null }, // only for this user; null means the whole room
  type: String,
  actor: String,
  title: String,
  amount: Number,
  currency: String,
}, t));

exports.Rate = model('Rate', new Schema({ key: { type: String, unique: true }, rates: Object, fetchedAt: Date }));
