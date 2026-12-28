import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Platform, Pressable, Text, useColorScheme, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { io } from 'socket.io-client';
import { useFocusEffect } from 'expo-router';
import { getLocales } from 'expo-localization';
import * as LocalAuth from 'expo-local-authentication';
import { REMIND_DEFAULT, syncReminders } from './reminders';
import * as store from './store';
import * as off from './offline';
import { C, setPalette } from './theme';
import { dict } from './i18n';
import { Btn, Logo, restyle, setTextScale, T, tap } from './ui';

const HOST = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000';
const BASE = HOST + '/api';
// Saved data read at start-up, so the first screen appears without waiting for the server.
const WARM = ['/expenses', '/bills', '/rates', '/rooms', '/activity'];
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
  const [simple, setSimpleState] = useState(false);
  const [remind, setRemindState] = useState(REMIND_DEFAULT);
  const [hidden, setHidden] = useState([]); // deleted here, before the server has answered
  const memory = useRef({});
  const asked = useRef({});
  const system = useColorScheme();
  const scheme = themeMode === 'system' ? (system === 'light' ? 'light' : 'dark') : themeMode;
  setPalette(scheme); restyle(scheme); setTextScale(simple ? 1.2 : 1);

  useEffect(() => {
    Promise.all(['session', 'lang', 'theme', 'lock', 'welcomed', 'showAs'].map((k) => store.get(k)))
      .then(async ([s, l, th, lk, w, sa]) => {
        if (s) {
          const { id } = JSON.parse(s).user;
          await Promise.all(WARM.map(async (p) => { const v = await off.cached(id, p); if (v) memory.current[id + p] = v; }));
        }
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
      if (old && !s) { off.clearCache(old.user.id); memory.current = {}; setLocked(false); setPending([]); setHidden([]); }
      return slim(s);
    });
    store.set('session', s ? JSON.stringify(slim(s)) : null);
  }, []);

  const userId = session?.user.id;
  const api = useCallback(async (path, { method = 'GET', body, form } = {}) => {
    const verb = body || form ? (method === 'GET' ? 'POST' : method) : method;
    let res;
    const slot = userId + path;
    const turn = verb === 'GET' ? (asked.current[slot] = (asked.current[slot] || 0) + 1) : 0;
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
    if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
    // A slow, older answer must not replace a newer one.
    if (verb === 'GET' && userId && turn === asked.current[slot]) { memory.current[slot] = data; off.cache(userId, path, data); }
    return data;
  }, [session, save]);

  // New expenses show at once and are sent in the background, oldest first.
  const syncing = useRef(false);
  const flush = useCallback(async () => {
    if (!userId || syncing.current) return;
    syncing.current = true;
    try {
      let sent = 0;
      for (let item = (await off.queued(userId))[0]; item; item = (await off.queued(userId))[0]) {
        try { await api('/expenses', { body: item }); sent += 1; } catch (e) {
          // Only an outright refusal drops it; anything temporary is tried again later.
          if (!(e.status >= 400 && e.status < 500) || e.status === 401 || e.status === 429) break;
          setToast({ error: `${item.title}: ${e.message}`, key: Date.now() });
        }
        const { clientId } = item;
        setPending(await off.editQueue(userId, (list) => list.filter((x) => x.clientId !== clientId)));
      }
      if (sent) setVersion((v) => v + 1);
    } finally { syncing.current = false; }
  }, [api, userId]);
  useEffect(() => { if (userId) off.queued(userId).then((q) => { setPending(q); flush(); }); }, [userId]);
  useEffect(() => { if (!pending.length) return; const id = setInterval(flush, 15000); return () => clearInterval(id); }, [pending.length, flush]);
  const enqueue = async (item) => {
    setPending(await off.editQueue(userId, (list) => [...list, item]));
    flush();
  };

  useEffect(() => {
    store.get('simple').then((v) => setSimpleState(v === '1'));
    store.get('remind').then((v) => { if (v) setRemindState(JSON.parse(v)); });
  }, []);
  const setSimple = (on) => { setSimpleState(on); store.set('simple', on ? '1' : null); };
  const setRemind = (value) => { setRemindState(value); store.set('remind', JSON.stringify(value)); };
  // Reminders follow the bill list wherever it was changed, without opening a particular screen.
  useEffect(() => {
    if (!userId || !ready) return;
    const timer = setTimeout(() => api('/bills').then((bills) => syncReminders(bills, t('reminder'), t('overdue'), remind)).catch(() => {}), 800);
    return () => clearTimeout(timer);
  }, [userId, ready, version, remind, lang]);

  // Categories and budgets may have been changed on another device.
  useEffect(() => {
    if (!userId || !ready) return;
    api('/me').then(({ avatar, ...user }) => {
      if (user.id === session.user.id && JSON.stringify(user) !== JSON.stringify(session.user)) save({ ...session, user });
    }).catch(() => {});
  }, [userId, ready, version]);

  // Live updates: a ping from the server makes open screens fetch again.
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    if (!session?.token) return;
    let timer, connected = false;
    const bump = () => { clearTimeout(timer); timer = setTimeout(() => setVersion((v) => v + 1), 120); };
    const socket = io(HOST, { auth: { token: session.token }, transports: ['websocket'] });
    socket.on('changed', bump);
    // After a dropped connection, catch up on anything missed.
    socket.on('connect', () => { if (connected) bump(); connected = true; flushRef.current(); });
    return () => { clearTimeout(timer); socket.close(); };
  }, [session?.token]);

  const removeExpense = async (e) => {
    const back = () => setHidden((h) => h.filter((x) => x !== e._id));
    setHidden((h) => [...h, e._id]); tap();
    try {
      await api(`/expenses/${e._id}`, { method: 'DELETE' });
      setToast({ key: Date.now(), undo: async () => { await api(`/expenses/${e._id}/restore`, { method: 'POST' }); back(); } });
      setVersion((v) => v + 1);
    } catch (x) { back(); setToast({ error: x.message, key: Date.now() }); }
  };

  // Ask again for Face ID or fingerprint after 30 seconds away.
  const away = useRef(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') away.current = Date.now();
      if (state === 'active') {
        if (lockOn && away.current && Date.now() - away.current > 30000) setLocked(true);
        away.current = 0;
        setVersion((v) => v + 1);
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
    ready, session, api, save, simple, setSimple, remind, setRemind, hidden, removeExpense,
    peek: (path) => memory.current[userId + path], lang, t, showUndo, version, scheme, offline, pending, enqueue, welcomed, themeMode, lockOn, showAs,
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
            <T style={{ flexShrink: 1 }}>{toast.error || t('deleted')}</T>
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

// Shows what is already known straight away, then refreshes on focus and on every live update.
export function useLive(paths) {
  const { api, peek, version } = useApp();
  const [error, setError] = useState('');
  const [, redraw] = useState(0);
  const key = paths.join(' ');
  const reload = useCallback(async () => {
    try { await Promise.all(paths.map((p) => api(p))); setError(''); } catch (e) { setError(e.message); }
    redraw((n) => n + 1);
  }, [api, key, version]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  return { data: paths.map((p) => peek(p)), error, setError, reload };
}
