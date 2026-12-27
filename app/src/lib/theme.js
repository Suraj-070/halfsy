const PALETTES = {
  dark: { bg: '#0B0D17', card: '#171A29', line: '#262A3F', chip: '#2A2E45', text: '#F5F6FA', muted: '#A3A8C0', violet: '#6A58F0', lilac: '#A99FFF', mint: '#7CF2C4', red: '#FF9EAB', green: '#6FE0AE', amber: '#FFC46B', hero: '#211C55', tab: '#10121F' },
  light: { bg: '#F4F5FA', card: '#FFFFFF', line: '#DDE0ED', chip: '#E6E8F3', text: '#14162A', muted: '#545A75', violet: '#6A58F0', lilac: '#4E3FD0', mint: '#0D7A57', red: '#B81F38', green: '#0D7552', amber: '#8C5300', hero: '#E5E1FF', tab: '#FFFFFF' },
};
// One shared object, refilled when the theme changes; the app then redraws.
export const C = { ...PALETTES.dark };
export const setPalette = (mode) => Object.assign(C, PALETTES[mode]);
export const CATS = ['rent', 'food', 'bills', 'study', 'travel', 'other'];
export const CURRENCIES = ['AUD', 'NPR', 'USD', 'INR'];
