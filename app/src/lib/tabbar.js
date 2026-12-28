import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './theme';
import { useApp } from './ctx';
import { Icon, Press, T, tap } from './ui';

const SLOTS = { index: 0, rooms: 1, insights: 3, profile: 4 };
const NAMES = { index: 'home', rooms: 'rooms', insights: 'insights', profile: 'profile' };

// A floating bar with a highlight that slides between tabs, and "add" in the middle.
export function TabBar({ state, emitter, navigateToTab }) {
  const { t } = useApp();
  const inset = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const each = width / 5;
  const current = state.routes[state.index].name;
  const x = useSharedValue(0);
  useEffect(() => { x.value = withSpring((SLOTS[current] || 0) * each, { damping: 20, stiffness: 240 }); }, [current, each]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const tab = (name) => {
    const route = state.routes.find((r) => r.name === name);
    const on = current === name;
    const color = on ? C.lilac : C.muted;
    return (
      <Press key={name} outer={{ flex: 1 }} accessibilityRole="tab" accessibilityLabel={t(NAMES[name])} accessibilityState={{ selected: on }}
        onPress={() => {
          tap();
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!on && !event.defaultPrevented) navigateToTab(route.key);
        }}
        style={{ height: 56, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
        <Icon name={NAMES[name]} size={21} color={color} />
        <T style={{ fontSize: 11, color, fontWeight: on ? '600' : '400' }}>{t(NAMES[name])}</T>
      </Press>
    );
  };
  return (
    <View style={{ backgroundColor: C.bg, paddingHorizontal: 12, paddingTop: 6, paddingBottom: Math.max(inset.bottom, 10) }}>
      <View style={{ width: '100%', maxWidth: 536, alignSelf: 'center', backgroundColor: C.tab, borderRadius: 30, padding: 6, borderWidth: 1, borderColor: C.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: each, borderRadius: 24, backgroundColor: C.chip }, slide]} />}
          {tab('index')}{tab('rooms')}
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Press accessibilityLabel={t('add')} onPress={() => { tap(); router.push('/add'); }} style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: C.violet, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="add" size={28} color="#fff" />
            </Press>
          </View>
          {tab('insights')}{tab('profile')}
        </View>
      </View>
    </View>
  );
}
