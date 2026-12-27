import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../lib/ctx';
import * as store from '../lib/store';
import { activityText } from '../lib/activity';
import { useMoney } from '../lib/price';
import { day } from '../lib/money';
import { Card, Err, Press, Screen, Skeleton, T } from '../lib/ui';

export default function Activity() {
  const { api, t } = useApp();
  const [list, setList] = useState(null);
  const money = useMoney();
  const [rates, setRates] = useState(null);
  const [error, setError] = useState('');
  useFocusEffect(useCallback(() => {
    api('/rates').then((r) => setRates(r.rates)).catch(() => {});
    api('/activity').then((l) => { setList(l); if (l[0]) store.set('seen', l[0].createdAt); }).catch((e) => setError(e.message));
  }, [api]));
  return (
    <Screen top={false}>
      <Err>{error}</Err>
      {!list && !error && <Skeleton />}
      {list?.length === 0 && <T muted>{t('noActivity')}</T>}
      {list?.map((a, i) => (
        <Press key={a._id} onPress={() => router.push({ pathname: '/room/[id]', params: { id: a.room } })}>
          <Card i={i}><T style={{ fontWeight: '600' }}>{activityText(a, t, (v, c) => { const [main, small] = money(v, c, rates); return small ? `${main} (${small})` : main; })}</T><T muted>{a.roomName} · {day(a.createdAt)}</T></Card>
        </Press>
      ))}
    </Screen>
  );
}
