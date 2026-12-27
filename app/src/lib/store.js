import { Platform } from 'react-native';
import * as Secure from 'expo-secure-store';
const web = Platform.OS === 'web';
export const get = async (k) => (web ? globalThis.localStorage?.getItem(k) : Secure.getItemAsync(k));
export const set = async (k, v) => {
  if (web) return v == null ? globalThis.localStorage?.removeItem(k) : globalThis.localStorage?.setItem(k, v);
  return v == null ? Secure.deleteItemAsync(k) : Secure.setItemAsync(k, v);
};
