import { View } from 'react-native';
import { router } from 'expo-router';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useApp } from './ctx';
import { C } from './theme';
import { day } from './money';
import { niceDate } from './calendar';
import { catColor, catIcon, catName } from './category';
import { Price } from './price';
import { Btn, Icon, Press, T } from './ui';

export const CatTile = ({ name, size = 46 }) => (
  <View style={{ width: size, height: size, borderRadius: size * 0.36, alignItems: 'center', justifyContent: 'center', backgroundColor: `${catColor(name)}24` }}>
    <Icon name={catIcon(name)} size={size * 0.46} color={catColor(name)} />
  </View>
);

function Line({ e, rates, sub, amount }) {
  const { t, removeExpense } = useApp();
  const open = () => router.push({ pathname: '/add', params: { id: e._id } });
  return (
    <Swipeable enabled={!!e.mine} overshootRight={false}
      renderRightActions={() => (
        <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 8, alignItems: 'center' }}>
          <Btn small title={t('share')} onPress={open} />
          <Btn small quiet title={t('delete')} onPress={() => removeExpense(e)} />
        </View>
      )}>
      <Press onPress={open} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, backgroundColor: C.card }}>
        <CatTile name={e.category} />
        <View style={{ flex: 1 }}>
          <T style={{ fontWeight: '600', fontSize: 16 }}>{e.title}</T>
          <T muted>{sub ? sub(e) : catName(e.category, t)}{e.image?.publicId ? '  📎' : ''}{e.note ? '  📝' : ''}{e.comments?.length ? `  💬 ${e.comments.length}` : ''}</T>
        </View>
        <Price amount={amount ? amount(e) : e.myShare} currency={e.currency} rates={e.rates || rates} />
      </Press>
    </Swipeable>
  );
}

// Expenses grouped by day, each day on one surface.
export function Days({ list, rates, sub, amount }) {
  const { t, lang, hidden } = useApp();
  const days = [];
  for (const e of list.filter((x) => !hidden.includes(x._id))) {
    const d = day(e.date);
    if (days[days.length - 1]?.d !== d) days.push({ d, items: [] });
    days[days.length - 1].items.push(e);
  }
  return days.map(({ d, items }) => (
    <Animated.View key={d} layout={LinearTransition.duration(220)} style={{ gap: 8 }}>
      <T muted style={{ fontWeight: '600', paddingLeft: 4 }}>{niceDate(d, lang, t)}</T>
      <View style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: C.card }}>
        {items.map((e) => (
          <Animated.View key={e._id} entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)} layout={LinearTransition.duration(220)}>
            <Line e={e} rates={rates} sub={sub} amount={amount} />
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  ));
}

// An expense still on its way to the server.
export function Waiting({ item, rates }) {
  const { t, offline } = useApp();
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 24, backgroundColor: C.card, borderWidth: 1, borderColor: offline ? C.amber : C.line }}>
      <CatTile name={item.category} />
      <View style={{ flex: 1 }}><T style={{ fontWeight: '600', fontSize: 16 }}>{item.title}</T><T muted>{t(offline ? 'waitingSync' : 'saving')}</T></View>
      <Price amount={item.amount} currency={item.currency} rates={rates} />
    </Animated.View>
  );
}
