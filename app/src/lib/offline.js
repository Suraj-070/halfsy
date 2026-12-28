import AsyncStorage from '@react-native-async-storage/async-storage';

// Last seen data and expenses waiting to sync, kept per account.
const CACHEABLE = /^\/(expenses|rooms(\/[a-f0-9]+(\/list)?)?|bills|rates|activity)$/;
const read = async (k) => { try { return JSON.parse(await AsyncStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {});

export const cache = (user, path, data) => (CACHEABLE.test(path) ? write(`cache:${user}:${path}`, data) : null);
export const cached = (user, path) => (CACHEABLE.test(path) ? read(`cache:${user}:${path}`) : null);
export const clearCache = async (user) => {
  const keys = await AsyncStorage.getAllKeys().catch(() => []);
  await Promise.all(keys.filter((k) => k.startsWith(`cache:${user}:`)).map((k) => AsyncStorage.removeItem(k)));
};
export const queued = async (user) => (await read(`queue:${user}`)) || [];
export const setQueue = (user, list) => write(`queue:${user}`, list);
// Queue edits run one after another, so adding and sending never overwrite each other.
let chain = Promise.resolve();
export const editQueue = (user, change) => {
  const next = chain.then(async () => { const list = change(await queued(user)); await setQueue(user, list); return list; });
  chain = next.catch(() => {});
  return next;
};
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
