import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { useApp } from '../lib/ctx';
import { C } from '../lib/theme';
import { Btn, Icon, Logo, Screen, T } from '../lib/ui';

const PAGES = [null, 'rooms', 'calendar'];

export default function Welcome() {
  const { t, finishWelcome } = useApp();
  const [page, setPage] = useState(0);
  return (
    <Screen>
      <Animated.View key={page} entering={FadeInRight.duration(300)} style={{ alignItems: 'center', gap: 18, paddingTop: 80, minHeight: 420 }}>
        {PAGES[page] ? (
          <View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: C.hero, alignItems: 'center', justifyContent: 'center' }}><Icon name={PAGES[page]} size={56} color={C.lilac} /></View>
        ) : <Logo size={120} />}
        <T style={{ fontSize: 30, fontWeight: '700', textAlign: 'center' }}>{t(`w${page}Title`)}</T>
        <T style={{ textAlign: 'center', color: C.muted, fontSize: 16, lineHeight: 24 }}>{t(`w${page}Text`)}</T>
      </Animated.View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        {PAGES.map((_, i) => <View key={i} style={{ width: i === page ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i === page ? C.violet : C.chip }} />)}
      </View>
      <Btn title={t(page === 2 ? 'start' : 'next')} onPress={() => (page === 2 ? finishWelcome() : setPage(page + 1))} />
      {page < 2 && <Btn quiet title={t('skip')} onPress={finishWelcome} />}
    </Screen>
  );
}
