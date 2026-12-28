// Two colours carry the app: violet is your own money, mint is money shared in rooms.
const PALETTES = {
  dark: { bg: '#0E0D16', card: '#1A1826', line: '#2C2940', chip: '#27243A', text: '#F7F5FF', muted: '#A7A3BF', violet: '#7453F7', lilac: '#B7A9FF', mint: '#5EF2C0', red: '#FF8A94', green: '#5EE6B0', amber: '#FFC566', hero: '#211B47', tab: '#1F1C2E',
    cats: { rent: '#9D86FF', food: '#FF9F6B', bills: '#FFC566', study: '#62BCFF', travel: '#5EF2C0', other: '#DB93FF' } },
  light: { bg: '#F4F3FB', card: '#FFFFFF', line: '#E2DFF2', chip: '#EAE8F7', text: '#17142B', muted: '#5C5778', violet: '#6A45F5', lilac: '#5233D6', mint: '#0D7A57', red: '#B81F38', green: '#0D7552', amber: '#8C5300', hero: '#E6E0FF', tab: '#FFFFFF',
    cats: { rent: '#5B3FE0', food: '#B9501A', bills: '#8C5F00', study: '#0B69B5', travel: '#0D7A57', other: '#8A2FB8' } },
};
export const SPLIT = { mine: '#7453F7', onMine: '#FFFFFF', room: '#5EF2C0', onRoom: '#062B1F' };
// One shared object, refilled when the theme changes; the app then redraws.
export const C = { ...PALETTES.dark };
export const setPalette = (mode) => Object.assign(C, PALETTES[mode]);
export const CATS = ['rent', 'food', 'bills', 'study', 'travel', 'other'];
export const CURRENCIES = ['AUD', 'NPR', 'USD', 'INR'];
