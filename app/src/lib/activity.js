import { fmt } from './money';

export const activityText = (a, t, amount = fmt) => t(`a_${a.type}`)
  .replace('{actor}', a.actor).replace('{title}', a.title || '').replace('{amount}', a.amount ? amount(a.amount, a.currency) : '');
