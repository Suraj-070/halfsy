import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../../lib/ctx';
import { C } from '../../lib/theme';
import { fmt, today } from '../../lib/money';
import { syncReminders } from '../../lib/reminders';
import { BillCard } from '../../lib/bill';
import { Price } from '../../lib/price';
import { ExpenseRow } from '../../lib/expense-row';
import { budgetRows, byMonth, personal, shared } from '../../lib/stats';
import * as store from '../../lib/store';
import { Btn, Card, Err, Head, Icon, Logo, Press, Screen, Skeleton, T, tap, useCountUp } from '../../lib/ui';

export default function Home() {
  const { api, t, home, session, version, offline, pending } = useApp();
  const [data, setData] = useState({ expenses: [], bills: [], rates: null, unread: 0, loaded: false });
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      if (await store.get('invite')) router.push('/rooms');
      const [expenses, bills, r, activity, seen] = await Promise.all([api('/expenses'), api('/bills'), api('/rates'), api('/activity'), store.get('seen')]);
      setData({ expenses, bills, rates: r.rates, unread: activity.filter((a) => !seen || a.createdAt > seen).length, loaded: true }); setError('');
      syncReminders(bills, t('reminder')).catch(() => {});
    } catch (e) { setError(e.message); }
  }, [api, version]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const run = async (fn) => { try { await fn(); tap(); await load(); } catch (e) { setError(e.message); } };

  const month = today().slice(0, 7);
  const own = personal(data.expenses);
  const roomShare = byMonth(shared(data.expenses), home, data.rates)[month]?.total || 0;
  const stats = byMonth(own, home, data.rates)[month] || { total: 0, cats: {}, missing: false };
  const shown = useCountUp(stats.total);
  const warnings = budgetRows(session.user, stats, home, data.rates).filter((r) => r.part >= 0.8);

  return (
    <Screen>
      <Card style={{ alignItems: 'center', backgroundColor: C.hero, paddingVertical: 22 }}>
        <Press accessibilityLabel={`${t('activity')} ${data.unread}`} onPress={() => router.push('/activity')} outer={{ position: 'absolute', right: 8, top: 8 }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bell" />
          {data.unread > 0 && <View style={{ position: 'absolute', top: 6, right: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' }}><T style={{ fontSize: 11, fontWeight: '700', color: C.bg }}>{data.unread > 9 ? '9+' : data.unread}</T></View>}
        </Press>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Logo size={28} /><T style={{ fontWeight: '700', fontSize: 20 }}>Halfsy</T></View>
        <T muted>{t('spent')}</T>
        <T style={{ fontSize: 44, fontWeight: '700' }}>{fmt(shown, home)}</T>
        <T muted>{stats.missing ? t('noRates') : t('yourShare')}</T>
        {roomShare > 0 && (
          <Press onPress={() => router.push('/rooms')} style={{ minHeight: 44, justifyContent: 'center' }}>
            <T style={{ fontWeight: '600', color: C.lilac }}>{t('roomShare')}: {fmt(roomShare, home)}  ›</T>
          </Press>
        )}
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
          <Btn title={`+ ${t('add')}`} onPress={() => router.push('/add')} />
          <Btn quiet title={t('settle')} onPress={() => router.push('/rooms')} />
        </View>
      </Card>
      <Err>{error}</Err>
      {offline && <T muted style={{ color: C.amber, textAlign: 'center' }}>{t('offlineNote')}</T>}
      {pending.map((p) => (
        <Card key={p.clientId} style={{ borderWidth: 1, borderColor: C.amber, flexDirection: 'row', justifyContent: 'space-between' }}>
          <View><T style={{ fontWeight: '600' }}>{p.title}</T><T muted>{t('waitingSync')}</T></View><Price amount={p.amount} currency={p.currency} rates={data.rates} />
        </Card>
      ))}

      {warnings.map((w) => (
        <Press key={w.key} onPress={() => router.push('/insights')}>
          <Card style={{ borderWidth: 1, borderColor: w.part > 1 ? C.red : C.amber }}><T style={{ color: w.part > 1 ? C.red : C.amber, fontWeight: '600' }}>{t(w.key)}: {t(w.part > 1 ? 'over' : 'nearly')} · {Math.round(w.part * 100)}%</T></Card>
        </Press>
      ))}

      {data.bills.length > 0 && <Head title={t('due')} action={data.bills.length > 2 ? t('seeAll') : null} onPress={() => router.push('/bills')} />}
      {data.bills.slice(0, 2).map((b, i) => <BillCard key={b._id} i={i} bill={b} rates={data.rates} run={run} />)}

      <Head title={t('latest')} action={data.expenses.length ? t('seeAll') : null} onPress={() => router.push('/expenses')} />
      {!data.loaded && !error && <Skeleton />}
      {data.loaded && !own.length && <T muted>{t('none')}</T>}
      {own.slice(0, 5).map((e, i) => <ExpenseRow key={e._id} e={e} i={i} rates={data.rates} run={run} />)}
    </Screen>
  );
}
