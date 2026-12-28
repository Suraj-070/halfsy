import { C, CATS } from './theme';

// Built-in categories are translated; your own are shown exactly as typed.
export const catName = (c, t) => (CATS.includes(c) ? t(c) : c);
export const catColor = (c) => {
  if (C.cats[c]) return C.cats[c];
  const all = Object.values(C.cats);
  return all[[...String(c)].reduce((n, ch) => n + ch.codePointAt(0), 0) % all.length];
};
export const catIcon = (c) => (CATS.includes(c) || c === 'rooms' || c === 'calendar' ? c : 'tag');
