import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../../lib/ctx';
import * as store from '../../lib/store';
import { C } from '../../lib/theme';
import { useMoney } from '../../lib/price';
import { Btn, Card, Err, Field, H, Press, Screen, Skeleton, T, tap } from '../../lib/ui';

export default function Rooms() {
  const { api, t, version } = useApp();
  const money = useMoney();
  const [rates, setRates] = useState(null);
  const [rooms, setRooms] = useState(null);
  const [mode, setMode] = useState(null); // 'join' | 'create'
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [choose, setChoose] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    api('/rooms').then(setRooms).catch((e) => setError(e.message));
    api('/rates').then((r) => setRates(r.rates)).catch(() => {});
  }, [api, version]);
  useFocusEffect(useCallback(() => {
    load();
    // Arrived from an invite link: open the join box with the code filled in.
    store.get('invite').then((c) => { if (c) { setMode('join'); setCode(c); store.set('invite', null); } });
  }, [load]));
  const open = (r) => { setMode(null); router.push({ pathname: '/room/[id]', params: { id: r._id } }); };
  const show = (m) => { setMode(mode === m ? null : m); setChoose(null); setError(''); };
  const create = async () => {
    try { const r = await api('/rooms', { body: { name } }); setName(''); setError(''); open(r); } catch (e) { setError(e.message); }
  };
  const join = async (claim) => {
    try {
      const r = await api('/rooms/join', { body: { code, claim } });
      setError('');
      if (r.choose) return setChoose(r.choose);
      setChoose(null); setCode(''); open(r);
    } catch (e) { setError(e.message); }
  };
  return (
    <Screen>
      <H>{t('rooms')}</H>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Btn title={t('joinRoom')} quiet={mode === 'create'} onPress={() => show('join')} /></View>
        <View style={{ flex: 1 }}><Btn title={t('createRoom')} quiet={mode !== 'create'} onPress={() => show('create')} /></View>
      </View>

      {mode === 'create' && (
        <Card><Field label={t('roomName')} value={name} onChangeText={setName} /><Btn title={t('createRoom')} onPress={create} /></Card>
      )}
      {mode === 'join' && (
        <Card>
          <Field label={t('code')} value={code} onChangeText={(v) => { setCode(v); setChoose(null); }} autoCapitalize="characters" />
          {choose ? (
            <>
              <T>{t('whoAreYou')}</T>
              {choose.map((m) => <Btn key={m._id} title={m.name} onPress={() => join(m._id)} />)}
              <Btn quiet title={t('someoneNew')} onPress={() => join('new')} />
            </>
          ) : <Btn title={t('joinRoom')} onPress={() => join()} />}
        </Card>
      )}
      <Err>{error}</Err>

      <H>{t('yourRooms')}</H>
      {!rooms && !error && <Skeleton />}
      {rooms?.length === 0 && <T muted>{t('noRooms')}</T>}
      {rooms?.map((r, i) => (
        <Press key={r._id} onPress={() => { tap(); open(r); }}>
          <Card i={i}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.violet, alignItems: 'center', justifyContent: 'center' }}><T style={{ fontSize: 18, fontWeight: '700', color: '#fff' }}>{r.name.slice(0, 1).toUpperCase()}</T></View>
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '700', fontSize: 17 }}>{r.name}</T>
                <T muted>{r.members.filter((m) => !m.gone).map((m) => m.name).join(', ')}</T>
              </View>
              <T muted style={{ fontSize: 22 }}>›</T>
            </View>
            <T muted>{t('recent')}: {r.count}</T>
            {Object.keys(r.balance).length === 0 && <T style={{ color: C.green }}>{t('allSettled')}</T>}
            {Object.entries(r.balance).map(([c, v]) => <T key={c} style={{ color: v < 0 ? C.red : C.green, fontWeight: '600' }}>{t(v < 0 ? 'youOwe' : 'youreOwed')} {money(Math.abs(v), c, rates).filter(Boolean).join('  ·  ')}</T>)}
          </Card>
        </Press>
      ))}
    </Screen>
  );
}
