import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Switch, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as Picker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { useApp } from '../lib/ctx';
import { newId } from '../lib/offline';
import { C, CATS, CURRENCIES } from '../lib/theme';
import { catIcon, catName } from '../lib/category';
import { convert, day, fmt, toMinor, today } from '../lib/money';
import { Btn, Card, Chips, confirm, Err, Field, Icon, Press, T, tap } from '../lib/ui';
import { Calendar, niceDate, shiftDay } from '../lib/calendar';
import { Viewer } from '../lib/viewer';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
const text = (minor) => (minor / 100).toString();

export default function Add() {
  const params = useLocalSearchParams();
  const { api, t, home, lang, showAs, enqueue, removeExpense, session, save } = useApp();
  const [newCategory, setNewCategory] = useState(null); // text while a new category is being typed
  const [rates, setRates] = useState(null);
  const [clientId] = useState(newId);
  const inset = useSafeAreaInsets();
  const [panel, setPanel] = useState(null); // null shows the keypad
  const [typing, setTyping] = useState(false);
  const [rooms, setRooms] = useState([]);
  const [f, setF] = useState({ amount: params.amount || '', title: params.title || '', category: params.category || 'food', note: '', currency: params.currency || home, date: today(), repeat: params.repeat || 'never', room: params.room || null, splitType: params.split || 'none', rotate: false, turn: null });
  const [people, setPeople] = useState([]); // sharing
  const [payers, setPayers] = useState([]);
  const [values, setValues] = useState({}); // custom amount or percent per member
  const [paid, setPaid] = useState({});
  const [photo, setPhoto] = useState(null);
  const [viewing, setViewing] = useState(null); // photo shown full screen
  const [existing, setExisting] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const room = rooms.find((r) => r._id === f.room);
  const readOnly = existing && !existing.mine;
  const typed = toMinor(f.amount);
  const estimate = showAs !== 'posted' && f.currency !== home && typed > 0 ? convert(typed, f.currency, home, existing?.rates || rates) : null;

  const own = session.user.categories || [];
  // Includes the one already on this expense, which may be a room member's own.
  const categories = [...new Set([...CATS, ...own, f.category])];
  const addCategory = async () => {
    const name = newCategory.trim();
    if (!name) return setNewCategory(null);
    const same = categories.find((c) => c.toLowerCase() === name.toLowerCase() || catName(c, t).toLowerCase() === name.toLowerCase());
    try {
      if (!same) {
        const { avatar, ...user } = await api('/me', { method: 'PATCH', body: { categories: [...own, name] } });
        save({ ...session, user });
      }
      set('category', same || name); setNewCategory(null); setError(''); tap();
    } catch (e) { setError(e.message); }
  };

  const pickRoom = (id, list = rooms) => {
    set('room', id);
    const r = list.find((x) => x._id === id);
    setPeople(r ? r.members.filter((m) => !m.gone).map((m) => m._id) : []); set('turn', null); setPayers([]); setValues({}); setPaid({});
  };

  useEffect(() => { api('/rates').then((r) => setRates(r.rates)).catch(() => {}); }, []);
  useEffect(() => {
    (async () => {
      try {
        const list = await api('/rooms');
        setRooms(list);
        if (!params.id) { if (params.room) pickRoom(params.room, list); return; }
        const e = (await api('/expenses')).find((x) => x._id === params.id);
        if (!e) return setError('Not found');
        setExisting(e);
        setF((x) => ({ ...x, amount: text(e.amount), title: e.title, note: e.note || '', category: e.category, currency: e.currency, date: day(e.date), room: e.room, splitType: e.splitType === 'percent' ? 'custom' : e.splitType }));
        setPeople(e.splitType === 'none' ? list.find((r) => r._id === e.room)?.members.filter((m) => !m.gone).map((m) => m._id) || [] : e.shares.map((s) => s.member)); setValues(Object.fromEntries(e.shares.map((s) => [s.member, text(s.amount)])));
        setPayers(e.paidBy.map((s) => s.member)); setPaid(Object.fromEntries(e.paidBy.map((s) => [s.member, text(s.amount)])));
      } catch (e) { setError(e.message); }
    })();
  }, []);

  const key = (k) => {
    tap();
    let a = f.amount;
    if (k === '⌫') a = a.slice(0, -1);
    else if (k === '.') { if (!a.includes('.')) a = (a || '0') + '.'; }
    else if (!/\.\d\d$/.test(a) && a.length < 9) a = a === '0' ? k : a + k;
    set('amount', a);
  };
  const toggle = (list, setList) => (id) => setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  // People who deleted their account only show on expenses they were already part of.
  const members = room?.members.filter((m) => !m.gone || people.includes(m._id) || payers.includes(m._id)) || [];
  const nameOf = (id) => room?.members.find((m) => m._id === id)?.name || '?';

  const pickPhoto = async (camera) => {
    try {
      if (camera && !(await Picker.requestCameraPermissionsAsync()).granted) return setError('Camera permission is off');
      const r = await (camera ? Picker.launchCameraAsync : Picker.launchImageLibraryAsync)({ mediaTypes: ['images'], quality: 0.6 });
      if (!r.canceled) setPhoto(r.assets[0]);
    } catch (e) { setError(e.message); }
  };
  const upload = async (id) => {
    const form = new FormData();
    if (Platform.OS === 'web') form.append('image', await (await fetch(photo.uri)).blob(), photo.fileName || 'photo.jpg');
    else form.append('image', new File(photo.uri));
    await api(`/expenses/${id}/image`, { form });
  };

  const submit = async () => {
    const amount = toMinor(f.amount);
    if (!(amount > 0)) return setError('Enter an amount');
    const body = { note: f.note.trim(), title: f.title.trim() || catName(f.category, t), category: f.category, amount, currency: f.currency, date: `${f.date}T12:00:00Z`, room: f.room };
    if (f.room) {
      body.splitType = f.splitType;
      if (f.splitType !== 'none') body.people = people.map((member) => ({ member, ...(f.splitType === 'custom' && { amount: toMinor(values[member] || '0') }), ...(f.splitType === 'percent' && { percent: Number(values[member] || 0) }) }));
      if (payers.length === 1) body.paidBy = [{ member: payers[0], amount }];
      if (payers.length > 1) body.paidBy = payers.map((member) => ({ member, amount: toMinor(paid[member] || '0') }));
    }
    setBusy(true); setError('');
    try {
      // Simple new expenses appear straight away and are sent in the background.
      if (!existing && !photo && f.repeat === 'never' && (!f.room || f.splitType === 'none' || (f.splitType === 'equal' && people.length))) {
        await enqueue({ ...body, clientId });
        // Items bought from the shopping list leave it once they are an expense.
        if (params.listItems && f.room) api(`/rooms/${f.room}/list/clear`, { body: { ids: params.listItems.split(',') } }).catch(() => {});
        tap(); return router.back();
      }
      if (!existing && f.repeat !== 'never') await api('/bills', { body: { ...body, every: f.repeat, nextDue: body.date, rotate: f.rotate, turn: f.turn || undefined } });
      else {
        let e;
        try {
          e = await api(existing ? `/expenses/${existing._id}` : '/expenses', { method: existing ? 'PUT' : 'POST', body: existing ? body : { ...body, clientId } });
        } catch (x) {
          // No connection: keep a new expense on the phone and send it later. Photos need a connection.
          if (!x.offline || existing || photo) throw x;
          await enqueue({ ...body, clientId });
          return router.back();
        }
        // The expense is saved first; a failed photo upload must not create a duplicate.
        if (photo) {
          try { await upload(e._id); } catch (x) { setExisting({ ...e, mine: true }); setBusy(false); return setError(`Saved, but the photo failed: ${x.message}`); }
        }
      }
      tap(); router.back();
    } catch (e) { setError(e.message); setBusy(false); }
  };

  const amounts = (ids, store, setStore, hint) => ids.map((id) => (
    <Field key={id} label={`${nameOf(id)} (${hint})`} value={store[id] || ''} onChangeText={(v) => setStore({ ...store, [id]: v })} keyboardType="decimal-pad" />
  ));

  const toggleSplit = (on) => { tap(); set('splitType', on ? 'equal' : 'none'); setValues({}); };
  const pill = (key, icon, label, active) => (
    <Press accessibilityState={{ expanded: panel === key }} onPress={() => { tap(); setPanel(panel === key ? null : key); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: panel === key ? C.violet : C.card, borderWidth: 1, borderColor: active ? C.violet : C.line }}>
      <Icon name={icon} size={17} color={panel === key ? '#fff' : C.text} /><T style={{ fontSize: 13, fontWeight: '600', color: panel === key ? '#fff' : C.text }}>{label}</T>
    </Press>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <T style={{ fontSize: 52, fontWeight: '700', color: f.amount ? C.text : C.muted }}>{f.amount || '0'}</T>
          {estimate !== null && <T muted>≈ {fmt(estimate, home)}</T>}
          <Chips options={readOnly ? [f.currency] : CURRENCIES} value={f.currency} onChange={(v) => set('currency', v)} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {categories.map((c) => (
            <Press key={c} disabled={readOnly} accessibilityState={{ selected: f.category === c }} onPress={() => { tap(); set('category', c); }}
              style={{ width: 68, minHeight: 60, gap: 4, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: f.category === c ? C.violet : C.card }}>
              <Icon name={catIcon(c)} size={20} color={f.category === c ? '#fff' : C.text} /><T style={{ fontSize: 12, color: f.category === c ? '#fff' : C.text }}>{catName(c, t)}</T>
            </Press>
          ))}
          {!readOnly && (
            <Press accessibilityLabel={t('newCategory')} onPress={() => { tap(); setNewCategory(newCategory === null ? '' : null); setPanel(null); }}
              style={{ width: 68, minHeight: 60, gap: 4, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, borderStyle: 'dashed' }}>
              <Icon name="add" size={20} color={C.lilac} /><T style={{ fontSize: 12, color: C.lilac }}>{t('newShort')}</T>
            </Press>
          )}
        </ScrollView>

        {newCategory !== null && (
          <Animated.View entering={FadeIn.duration(160)} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}><Field label={t('newCategory')} value={newCategory} onChangeText={setNewCategory} autoFocus maxLength={24} onSubmitEditing={addCategory}
              onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} /></View>
            <Btn title={t('add')} onPress={addCategory} />
          </Animated.View>
        )}

        <TextInput accessibilityLabel={t('note')} placeholder={t('noTitle')} placeholderTextColor={C.muted} editable={!readOnly} value={f.title} onChangeText={(v) => set('title', v)}
          onFocus={() => { setTyping(true); setPanel(null); }} onBlur={() => setTyping(false)} returnKeyType="done"
          style={{ backgroundColor: C.card, color: C.text, borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, minHeight: 48, fontSize: 16, textAlign: 'center' }} />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          {pill('date', 'calendar', niceDate(f.date, lang, t), f.date !== today())}
          {pill('share', 'rooms', room ? room.name : t('onlyMe'), !!room)}
          {!existing && pill('repeat', 'repeat', f.repeat === 'never' ? t('repeat') : t(f.repeat), f.repeat !== 'never')}
          {existing?.room && <Btn small title={`💬 ${t('comments')}${existing.comments?.length ? ` (${existing.comments.length})` : ''}`} onPress={() => router.push({ pathname: '/comments', params: { id: existing._id } })} />}
          {f.repeat === 'never' && pill('note', 'note', t('notes'), !!f.note)}
          {f.repeat === 'never' && pill('photo', 'photo', existing ? t('details') : t('photoShort'), !!(photo || existing?.image?.publicId))}
        </View>

        <Animated.View layout={LinearTransition.duration(200)}>
          {panel === 'date' && !readOnly && (
            <Card>
              {f.repeat !== 'never' && <T muted>{t('nextDue')}</T>}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Btn small quiet={f.date !== today()} title={t('today')} onPress={() => { set('date', today()); setPanel(null); }} />
                <Btn small quiet={f.date !== shiftDay(today(), -1)} title={t('yesterday')} onPress={() => { set('date', shiftDay(today(), -1)); setPanel(null); }} />
              </View>
              <Calendar lang={lang} value={f.date} onChange={(v) => { set('date', v); setPanel(null); }} />
            </Card>
          )}

          {panel === 'note' && (
            <Card>
              <Field label={t('notes')} value={f.note} onChangeText={(v) => set('note', v)} editable={!readOnly} multiline maxLength={500} autoFocus={!readOnly}
                onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} />
              {readOnly && !f.note && <T muted>{t('none')}</T>}
            </Card>
          )}

          {panel === 'share' && (
            <Card>
              <T muted>{t('room')}</T>
              <Chips options={readOnly ? [f.room] : [null, ...rooms.map((r) => r._id)]} value={f.room} onChange={(id) => pickRoom(id)} label={(id) => (id ? rooms.find((r) => r._id === id)?.name || t('rooms') : t('onlyMe'))} />
              {room && (
                <Animated.View entering={FadeIn} style={{ gap: 10 }}>
                  {f.repeat === 'never' && (
                    <>
                      <T muted>{t('paidBy')}</T>
                      <Chips options={members.map((m) => m._id)} value={payers} onChange={toggle(payers, setPayers)} label={nameOf} />
                      {payers.length > 1 && amounts(payers, paid, setPaid, t('paid'))}
                    </>
                  )}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
                    <View style={{ flex: 1 }}>
                      <T style={{ fontWeight: '600' }}>{t('splitThis')}</T>
                      <T muted>{t(f.splitType === 'none' ? 'noSplit' : 'splitOn')}</T>
                    </View>
                    <Switch accessibilityLabel={t('splitThis')} disabled={readOnly} value={f.splitType !== 'none'} trackColor={{ true: C.violet, false: C.chip }} thumbColor="#fff" {...(Platform.OS === 'web' && { activeThumbColor: '#fff' })} onValueChange={toggleSplit} />
                  </View>
                  {f.splitType !== 'none' && f.repeat === 'never' && (
                    <Animated.View entering={FadeIn} exiting={FadeOut.duration(120)} style={{ gap: 10 }}>
                      <Chips options={['equal', 'custom', 'percent']} value={f.splitType} onChange={(v) => { set('splitType', v); setValues({}); }} label={t} />
                      <Chips options={members.map((m) => m._id)} value={people} onChange={toggle(people, setPeople)} label={nameOf} />
                      {f.splitType !== 'equal' && amounts(people, values, setValues, f.splitType === 'percent' ? '%' : f.currency)}
                    </Animated.View>
                  )}
                </Animated.View>
              )}
            </Card>
          )}

          {panel === 'repeat' && (
            <Card>
              <Chips options={['never', 'weekly', 'fortnightly', 'monthly']} value={f.repeat} onChange={(v) => { set('repeat', v); if (!room) setPanel(null); }} label={t} />
              {room && f.repeat !== 'never' && (
                <Animated.View entering={FadeIn} style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
                    <View style={{ flex: 1 }}><T style={{ fontWeight: '600' }}>{t('takeTurns')}</T><T muted>{t('turnsHelp')}</T></View>
                    <Switch accessibilityLabel={t('takeTurns')} value={f.rotate} trackColor={{ true: C.violet, false: C.chip }} thumbColor="#fff" {...(Platform.OS === 'web' && { activeThumbColor: '#fff' })} onValueChange={(v) => { tap(); set('rotate', v); }} />
                  </View>
                  {f.rotate && (
                    <>
                      <T muted>{t('firstTurn')}</T>
                      <Chips options={members.map((m) => m._id)} value={f.turn} onChange={(v) => set('turn', v)} label={nameOf} />
                    </>
                  )}
                </Animated.View>
              )}
            </Card>
          )}

          {panel === 'photo' && (
            <Card>
              <T muted>{t('photo')}</T>
              {photo && (
                <Press accessibilityLabel={t('view')} onPress={() => setViewing({ url: photo.uri })}>
                  <Image source={{ uri: photo.uri }} style={{ width: '100%', height: 180, borderRadius: 12, backgroundColor: C.chip }} resizeMode="contain" />
                </Press>
              )}
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {!readOnly && Platform.OS !== 'web' && <Btn small quiet title={t('camera')} onPress={() => pickPhoto(true)} />}
                {!readOnly && <Btn small quiet title={t('library')} onPress={() => pickPhoto(false)} />}
                {photo && <Btn small quiet title={t('remove')} onPress={() => setPhoto(null)} />}
                {existing?.image?.publicId && <Btn small title={t('view')} onPress={() => api(`/expenses/${existing._id}/image`).then(setViewing).catch((e) => setError(e.message))} />}
                {existing?.image?.publicId && !readOnly && <Btn small quiet title={`${t('remove')} 📎`} onPress={() => api(`/expenses/${existing._id}/image`, { method: 'DELETE' }).then(() => setExisting({ ...existing, image: null })).catch((e) => setError(e.message))} />}
              </View>
              {existing?.history?.length > 0 && <T muted>{t('history')}</T>}
              {existing?.history?.map((h, i) => <T key={i} muted>{day(h.at)} · {h.by} · {h.action}</T>)}
              {existing && !readOnly && <Btn small quiet title={t('delete')} onPress={() => { removeExpense(existing); router.back(); }} />}
            </Card>
          )}
        </Animated.View>
      </ScrollView>

      <View style={{ paddingHorizontal: 16, paddingBottom: inset.bottom + 10, gap: 6, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        {!readOnly && !panel && !typing && (
          <Animated.View entering={FadeIn.duration(160)} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {KEYS.map((k) => (
              <Press key={k} outer={{ width: '33.33%' }} accessibilityLabel={k === '⌫' ? 'Delete digit' : k} onPress={() => key(k)} style={{ height: 50, alignItems: 'center', justifyContent: 'center' }}>
                <T style={{ fontSize: 26 }}>{k}</T>
              </Press>
            ))}
          </Animated.View>
        )}
        <Err>{error}</Err>
        {!readOnly && <Btn title={t('save')} onPress={submit} disabled={busy} />}
      </View>
      <Viewer items={viewing ? [viewing] : null} onClose={() => setViewing(null)} />
    </KeyboardAvoidingView>
  );
}
