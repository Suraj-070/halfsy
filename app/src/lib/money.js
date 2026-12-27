const SIGN = { AUD: 'A$', NPR: 'Rs ', USD: 'US$', INR: '₹' };
export function fmt(minor, currency) {
  const abs = Math.abs(minor), whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const cents = abs % 100 ? '.' + String(abs % 100).padStart(2, '0') : '';
  return `${minor < 0 ? '-' : ''}${SIGN[currency]}${whole}${cents}`;
}
// "12.5" -> 1250. Returns NaN for anything that is not a plain amount.
export function toMinor(text) {
  const m = /^(\d{1,9})(?:\.(\d{0,2}))?$/.exec(String(text).replace(/,/g, '').trim());
  return m ? Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0')) : NaN;
}
export const convert = (minor, from, to, rates) => (from === to ? minor : rates?.[from] && rates?.[to] ? Math.round((minor * rates[to]) / rates[from]) : null);
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const day = (iso) => String(iso).slice(0, 10);
