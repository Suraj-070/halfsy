require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const cron = require('node-cron');
const { createApp, purgeDeleted } = require('./app');
const { refreshRates } = require('./rates');

const { MONGODB_URI, JWT_SECRET, PORT = 4000 } = process.env;
if (!MONGODB_URI || !JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('Set MONGODB_URI and a JWT_SECRET of 32+ characters in server/.env');
  process.exit(1);
}
mongoose.connect(MONGODB_URI).then(() => {
  const update = () => refreshRates().catch((e) => console.warn('Rates not updated:', e.message));
  update();
  cron.schedule('15 */6 * * *', update);
  cron.schedule('45 * * * *', () => purgeDeleted().catch((e) => console.warn('Cleanup failed:', e.message)));
  const app = createApp({ secret: JWT_SECRET });
  app.attachSync(app.listen(PORT, () => console.log(`Halfsy API on :${PORT}`)));
});
