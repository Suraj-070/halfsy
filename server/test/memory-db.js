// Stand-in for MongoDB in tests: real Mongoose schemas (casting, validation), in-memory storage.
const mongoose = require('mongoose');
const sift = require('sift').default || require('sift');
const models = require('../src/models');

const plain = (v) => (v instanceof mongoose.Types.ObjectId ? String(v) : v instanceof Date ? v.getTime()
  : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v);

for (const Model of Object.values(models)) {
  const store = new Map();
  const match = (q = {}) => { const f = sift(plain(q)); return [...store.values()].filter((o) => f(plain(o))); };
  const doc = (o) => (o ? Model.hydrate(structuredCloneDoc(o)) : null);
  const structuredCloneDoc = (o) => mongoose.mongo.BSON.EJSON.parse(mongoose.mongo.BSON.EJSON.stringify(o, { relaxed: false }), { relaxed: true });
  const query = (make) => {
    let sort, limit, lean = false;
    const q = {
      sort(s) { sort = s; return q; },
      lean() { lean = true; return q; },
      limit(n) { limit = n; return q; },
      then(ok, no) {
        return Promise.resolve().then(() => {
          let r = make();
          if (Array.isArray(r) && sort) { const [k, d] = Object.entries(sort)[0]; r = [...r].sort((a, b) => (a[k] > b[k] ? d : a[k] < b[k] ? -d : 0)); }
          if (limit && Array.isArray(r)) r = r.slice(0, limit);
          const out = (o) => (lean ? (o ? structuredCloneDoc(o) : null) : doc(o));
          return Array.isArray(r) ? r.map(out) : out(r);
        }).then(ok, no);
      },
    };
    return q;
  };
  Model.prototype.save = async function save() {
    await this.validate();
    const now = new Date();
    if (this.schema.options.timestamps) { this.createdAt ??= now; this.updatedAt = now; }
    store.set(String(this._id), this.toObject());
    return this;
  };
  Model.prototype.deleteOne = async function deleteOne() { store.delete(String(this._id)); };
  Model.create = async (o) => new Model(o).save();
  Model.find = (q) => query(() => match(q));
  Model.findOne = (q) => query(() => match(q)[0] || null);
  Model.findById = (id) => query(() => store.get(String(id)) || null);
  Model.exists = async (q) => (match(q)[0] ? { _id: match(q)[0]._id } : null);
  Model.deleteOne = async (q) => { const [o] = match(q); if (o) store.delete(String(o._id)); return { deletedCount: o ? 1 : 0 }; };
  Model.deleteMany = async (q) => { const found = match(q); found.forEach((o) => store.delete(String(o._id))); return { deletedCount: found.length }; };
  Model.updateOne = async (q, u, opts) => {
    const [o] = match(q);
    if (o) { Object.assign(o, u); return { modifiedCount: 1 }; }
    if (opts?.upsert) await Model.create({ ...q, ...u });
    return { modifiedCount: 0 };
  };
}
module.exports = models;
