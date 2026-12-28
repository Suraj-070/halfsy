import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useApp, useLive } from '../../lib/ctx';
import { Avatar } from '../../lib/avatar';
import * as store from '../../lib/store';
import { C } from '../../lib/theme';
import { useMoney } from '../../lib/price';
import { Btn, Card, Err, Field, H, Press, Screen, Skeleton, T, tap } from '../../lib/ui';

const pill = (color) => ({ alignSelf: 'flex-start', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: `${color}1F` });

export default function Rooms() {
  const { api, t } = useApp();
  const money = useMoney();
  const { data: [rooms, r], error: loadError } = useLive(['/rooms', '/rates']);
  const rates = r?.rates;
  const [mode, setMode] = useState(null); // 'join' | 'create'
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [choose, setChoose] = useState(null);
  const [error, setError] = useState('');
  useFocusEffect(useCallback(() => {
    // Arrived from an invite link: open the join box with the code filled in.
    store.get('invite').then((c) => { if (c) { setMode('join'); setCode(c); store.set('invite', null); } });
  }, []));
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
      <Err>{error || loadError}</Err>

      <H>{t('yourRooms')}</H>
      {!rooms && !error && <Skeleton />}
      {rooms?.length === 0 && <T muted>{t('noRooms')}</T>}
      {rooms?.map((r, i) => {
        const members = r.members.filter((m) => !m.gone);
        const balances = Object.entries(r.balance || {});
        return (
          <Press key={r._id} onPress={() => { tap(); open(r); }}>
            <Card i={i} style={{ padding: 20, gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '700', fontSize: 22 }}>{r.name}</T>
                  <T muted>{t('recent')}: {r.count}</T>
                </View>
                <View style={{ flexDirection: 'row', paddingLeft: 10 }}>
                  {members.slice(0, 4).map((m) => <View key={m._id} style={{ marginLeft: -10, borderWidth: 2, borderColor: C.card, borderRadius: 22 }}><Avatar name={m.name} size={34} /></View>)}
                </View>
              </View>
              {!balances.length && <View style={pill(C.green)}><T style={{ color: C.green, fontWeight: '600' }}>{t('allSettled')}</T></View>}
              {balances.map(([c, v]) => <View key={c} style={pill(v < 0 ? C.red : C.green)}><T style={{ color: v < 0 ? C.red : C.green, fontWeight: '600' }}>{t(v < 0 ? 'youOwe' : 'youreOwed')} {money(Math.abs(v), c, rates).filter(Boolean).join('  ')}</T></View>)}
            </Card>
          </Press>
        );
      })}
    </Screen>
  );
}
