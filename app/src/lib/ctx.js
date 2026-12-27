import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Platform, Pressable, Text, useColorScheme, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { getLocales } from 'expo-localization';
import * as LocalAuth from 'expo-local-authentication';
import * as store from './store';
import * as off from './offline';
import { C, setPalette } from './theme';
import { dict } from './i18n';
import { Btn, Logo, restyle } from './ui';

const BASE = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000') + '/api';
const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
// The photo is too big for secure storage, so it is never kept in the session.
const slim = (s) => { if (!s) return s; const { avatar, ...user } = s.user; return { ...s, user }; };
export const unlockPrompt = async () => (await LocalAuth.authenticateAsync({ promptMessage: 'Halfsy' })).success;

export function AppProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState(null);
  const [lang, setLangState] = useState(getLocales()[0]?.languageCode === 'ne' ? 'ne' : 'en');
  const [themeMode, setThemeState] = useState('system');
  const [showAs, setShowAsState] = useState('both');
  const [lockOn, setLockState] = useState(false);
  const [locked, setLocked] = useState(false);
  const [welcomed, setWelcomed] = useState(false);
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState([]);
  const [version, setVersion] = useState(0); // bumps so open screens reload
  const [toast, setToast] = useState(null);
  const system = useColorScheme();
  const scheme = themeMode === 'system' ? (system === 'light' ? 'light' : 'dark') : themeMode;
  setPalette(scheme); restyle(scheme);

  useEffect(() => {
    Promise.all(['session', 'lang', 'theme', 'lock', 'welcomed', 'showAs'].map((k) => store.get(k)))
      .then(([s, l, th, lk, w, sa]) => {
        if (sa) setShowAsState(sa);
        if (s) setSession(JSON.parse(s));
        if (l) setLangState(l);
        if (th) setThemeState(th);
        if (lk === '1' && s && Platform.OS !== 'web') { setLockState(true); setLocked(true); }
        if (w || s) setWelcomed(true);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const save = useCallback((s) => {
    setSession((old) => {
      if (old && !s) { off.clearCache(old.user.id); setLocked(false); setPending([]); }
      return slim(s);
    });
    store.set('session', s ? JSON.stringify(slim(s)) : null);
  }, []);

  const userId = session?.user.id;
  const api = useCallback(async (path, { method = 'GET', body, form } = {}) => {
    const verb = body || form ? (method === 'GET' ? 'POST' : method) : method;
    let res;
    try {
      res = await fetch(BASE + path, {
        method: verb,
        headers: { ...(session && { Authorization: `Bearer ${session.token}` }), ...(body && { 'Content-Type': 'application/json' }) },
        body: form || (body ? JSON.stringify(body) : undefined),
      });
    } catch {
      setOffline(true);
      const old = verb === 'GET' && userId ? await off.cached(userId, path) : null;
      if (old) return old;
      throw Object.assign(new Error('Cannot reach the server'), { offline: true });
    }
    setOffline(false);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && session) save(null);
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    if (verb === 'GET' && userId) off.cache(userId, path, data);
    return data;
  }, [session, save]);

  // Expenses added without a connection are sent later, oldest first.
  const syncing = useRef(false);
  const flush = useCallback(async () => {
    if (!userId || syncing.current) return;
    syncing.current = true;
    try {
      let sent = 0;
      for (const item of await off.queued(userId)) {
        try { await api('/expenses', { body: item }); sent += 1; } catch (e) {
          if (e.offline) break;
          setToast({ error: `${item.title}: ${e.message}`, key: Date.now() }); // refused by the server, so drop it
        }
        const rest = (await off.queued(userId)).filter((x) => x.clientId !== item.clientId);
        await off.setQueue(userId, rest); setPending(rest);
      }
      if (sent) setVersion((v) => v + 1);
    } finally { syncing.current = false; }
  }, [api, userId]);
  useEffect(() => { if (userId) off.queued(userId).then((q) => { setPending(q); flush(); }); }, [userId]);
  useEffect(() => { if (!pending.length) return; const id = setInterval(flush, 15000); return () => clearInterval(id); }, [pending.length, flush]);
  const enqueue = async (item) => {
    const list = [...(await off.queued(userId)), item];
    await off.setQueue(userId, list); setPending(list);
    setToast({ error: t('savedOffline'), key: Date.now() });
  };

  // Ask again for Face ID or fingerprint after 30 seconds away.
  const away = useRef(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') away.current = Date.now();
      if (state === 'active') {
        if (lockOn && away.current && Date.now() - away.current > 30000) setLocked(true);
        away.current = 0;
        flush();
      }
    });
    return () => sub.remove();
  }, [lockOn, flush]);
  const unlock = async () => { if (await unlockPrompt()) setLocked(false); };
  useEffect(() => { if (locked) unlock(); }, [locked]);

  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 6000); return () => clearTimeout(id); }, [toast]);
  const showUndo = useCallback((undo) => setToast({ undo, key: Date.now() }), []);
  const t = (k) => dict[lang][k] ?? dict.en[k] ?? k;
  const runUndo = async () => {
    const { undo } = toast;
    setToast(null);
    try { await undo(); setVersion((v) => v + 1); } catch (e) { setToast({ error: e.message, key: Date.now() }); }
  };

  const value = {
    ready, session, api, save, lang, t, showUndo, version, scheme, offline, pending, enqueue, welcomed, themeMode, lockOn, showAs,
    setShowAs: (v) => { setShowAsState(v); store.set('showAs', v); },
    setLang: (l) => { setLangState(l); store.set('lang', l); },
    setTheme: (m) => { setThemeState(m); store.set('theme', m); },
    setLock: (on) => { setLockState(on); store.set('lock', on ? '1' : null); },
    finishWelcome: () => { setWelcomed(true); store.set('welcomed', '1'); },
    home: session?.user.currency || 'AUD',
  };
  return (
    <Ctx.Provider value={value}>
      <View style={{ flex: 1, backgroundColor: C.bg }}>{children}</View>
      {toast && (
        <Animated.View key={toast.key} entering={FadeInDown} exiting={FadeOutDown} style={{ position: 'absolute', left: 16, right: 16, bottom: 90, alignItems: 'center' }}>
          <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: C.chip, borderRadius: 26, paddingHorizontal: 20, paddingVertical: 8, minHeight: 52 }}>
            <Text style={{ color: C.text, fontSize: 15, flexShrink: 1 }}>{toast.error || t('deleted')}</Text>
            {toast.undo && <Pressable accessibilityRole="button" onPress={runUndo} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: C.mint, fontWeight: '700', fontSize: 15 }}>{t('undo')}</Text></Pressable>}
          </View>
        </Animated.View>
      )}
      <Modal visible={locked && !!session} animationType="fade" onRequestClose={() => {}}>
        <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 }}>
          <Logo size={96} />
          <Text style={{ color: C.text, fontSize: 18, fontWeight: '700' }}>{t('locked')}</Text>
          <View style={{ alignSelf: 'stretch', gap: 10 }}>
            <Btn title={t('unlock')} onPress={unlock} />
            <Btn quiet title={t('signOut')} onPress={() => save(null)} />
          </View>
        </View>
      </Modal>
    </Ctx.Provider>
  );
}
