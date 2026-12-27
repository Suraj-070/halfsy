const { Rate } = require('./models');
const { CURRENCIES } = require('./money');

// ExchangeRate-API with a free key (the keyed plan needs no on-screen credit).
async function refreshRates() {
  const key = process.env.EXCHANGE_RATE_API_KEY;
  if (!key) throw new Error('Set EXCHANGE_RATE_API_KEY in server/.env to convert currencies');
  const res = await fetch(`https://v6.exchangerate-api.com/v6/${encodeURIComponent(key)}/latest/USD`, { signal: AbortSignal.timeout(10000) });
  const data = await res.json();
  if (data.result !== 'success' || CURRENCIES.some((c) => !(data.conversion_rates?.[c] > 0))) throw new Error('Bad rate response');
  const rates = Object.fromEntries(CURRENCIES.map((c) => [c, data.conversion_rates[c]]));
  await Rate.updateOne({ key: 'USD' }, { rates, fetchedAt: new Date() }, { upsert: true });
}
// Returns the last saved rates (possibly stale), or null if never fetched.
const currentRates = async () => (await Rate.findOne({ key: 'USD' }).lean()) || null;

module.exports = { refreshRates, currentRates };
