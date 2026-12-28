import { View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { SPLIT } from './theme';
import { useApp } from './ctx';
import { fmt } from './money';
import { Press, T, tap, useCountUp } from './ui';

// The Halfsy coin, opened up: your money on one half, rooms on the other. They are never added together.
export function SplitHero({ kind, onChange, mine, rooms }) {
  const { t, home, simple } = useApp();
  const half = (key, label, value) => {
    const on = kind === key;
    const left = key === 'personal';
    const ink = left ? SPLIT.onMine : SPLIT.onRoom;
    return (
      <Animated.View layout={LinearTransition.springify().damping(19).stiffness(190)} style={{ flex: on ? (simple ? 1.5 : 1.9) : 1 }}>
        <Press accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${t(label)} ${fmt(value, home)}`} onPress={() => { tap(); onChange(key); }}
          style={{ height: 168, padding: on ? 18 : 14, justifyContent: 'space-between', backgroundColor: left ? SPLIT.mine : SPLIT.room,
            borderTopLeftRadius: left ? 44 : 12, borderBottomLeftRadius: left ? 44 : 12, borderTopRightRadius: left ? 12 : 44, borderBottomRightRadius: left ? 12 : 44 }}>
          <T style={{ color: ink, fontWeight: '600' }}>{t(label)}</T>
          {on ? (
            <Animated.View key="big" entering={FadeIn.duration(260)}>
              <T style={{ color: ink, fontSize: value > 9999999 ? 28 : 40, fontWeight: '700' }}>{fmt(value, home)}</T>
              <T style={{ color: ink, fontSize: 13 }}>{t('spent')}</T>
            </Animated.View>
          ) : (
            <Animated.View key="small" entering={FadeIn.duration(260)}><T style={{ color: ink, fontSize: fmt(value, home).length > 9 ? 14 : 16, fontWeight: '700' }}>{fmt(value, home)}</T></Animated.View>
          )}
        </Press>
      </Animated.View>
    );
  };
  const a = useCountUp(mine), b = useCountUp(rooms);
  return <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4 }}>{half('personal', 'personal', a)}{half('rooms', 'roomShare', b)}</View>;
}
