import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useApp, useLive } from './ctx';
import { C, SPLIT } from './theme';
import { Btn, Err, Field, Press, Skeleton, T, tap } from './ui';

// The room's shared list: tick what you bought, then turn the ticked items into one split expense.
export function ShoppingList({ room }) {
  const { api, t } = useApp();
  const { data: [items], error, setError, reload } = useLive([`/rooms/${room}/list`]);
  const [name, setName] = useState('');
  const [ticked, setTicked] = useState({}); // shown at once, before the server answers
  const run = async (fn) => { try { await fn(); setError(''); await reload(); } catch (e) { setError(e.message); } };
  const add = () => {
    const value = name.trim();
    if (!value) return;
    setName(''); tap();
    run(() => api(`/rooms/${room}/list`, { body: { name: value } }));
  };
  const toggle = (item, done) => {
    tap(); setTicked((x) => ({ ...x, [item._id]: done }));
    run(() => api(`/rooms/${room}/list/${item._id}`, { method: 'PATCH', body: { done } })).then(() => setTicked(({ [item._id]: _, ...rest }) => rest));
  };
  const list = (items || []).map((x) => ({ ...x, done: ticked[x._id] ?? x.done }));
  const bought = list.filter((x) => x.done);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Field label={t('addItem')} value={name} onChangeText={setName} onSubmitEditing={add} submitBehavior="submit" maxLength={80} /></View>
        <Btn title={t('add')} onPress={add} />
      </View>
      <Err>{error}</Err>
      {!items && !error && <Skeleton />}
      {items && !list.length && <T muted>{t('emptyList')}</T>}
      {[...list].sort((a, b) => a.done - b.done).map((x) => (
        <Animated.View key={x._id} entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} layout={LinearTransition.duration(220)}>
          <Press accessibilityRole="checkbox" accessibilityLabel={x.name} accessibilityState={{ checked: x.done }} onPress={() => toggle(x, !x.done)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, backgroundColor: C.card }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: x.done ? SPLIT.room : C.muted, backgroundColor: x.done ? SPLIT.room : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {x.done && <T style={{ color: SPLIT.onRoom, fontWeight: '700', fontSize: 15 }}>✓</T>}
            </View>
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '600', fontSize: 16, textDecorationLine: x.done ? 'line-through' : 'none', color: x.done ? C.muted : C.text }}>{x.name}</T>
              <T muted>{x.done && x.doneName ? `${t('boughtBy')} ${x.doneName.split(' ')[0]}` : x.byName?.split(' ')[0]}</T>
            </View>
          </Press>
        </Animated.View>
      ))}
      {bought.length > 0 && (
        <>
          <Btn title={`${t('splitBought')} (${bought.length})`} onPress={() => router.push({ pathname: '/add', params: { room, split: 'equal', title: bought.map((x) => x.name).join(', ').slice(0, 100), listItems: bought.map((x) => x._id).join(',') } })} />
          <Btn quiet title={t('clearBought')} onPress={() => run(() => api(`/rooms/${room}/list/clear`, { body: { ids: bought.map((x) => x._id) } }))} />
        </>
      )}
    </View>
  );
}
