import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useApp, useLive } from '../../lib/ctx';
import { C } from '../../lib/theme';
import { fmt, today } from '../../lib/money';
import { syncReminders } from '../../lib/reminders';
import { BillCard } from '../../lib/bill';
import { CatTile, Days, Waiting } from '../../lib/expense-row';
import { SplitHero } from '../../lib/split-hero';
import { budgetRows, byMonth, personal, shared } from '../../lib/stats';
import * as store from '../../lib/store';
import { Card, Err, Head, Icon, Logo, Press, Screen, Skeleton, T, tap } from '../../lib/ui';

// The things bought most often, ready to add again with one tap.
function usual(list) {
  const seen = new Map();
  for (const e of list.filter((x) => x.mine)) {
    const k = `${e.title.toLowerCase()}|${e.room || ''}`;
    seen.set(k, { e: seen.get(k)?.e || e, n: (seen.get(k)?.n || 0) + 1 });
  }
  return [...seen.values()].sort((a, b) => b.n - a.n).slice(0, 6).map((x) => x.e);
}

export default function Home() {
  const { api, t, home, session, pending, offline } = useApp();
  const { data: [expenses, bills, r, activity], error, setError, reload } = useLive(['/expenses', '/bills', '/rates', '/activity']);
  const [kind, setKind] = useState('personal');
  const [seen, setSeen] = useState(null);
  const rates = r?.rates;

  useEffect(() => { store.get('seen').then(setSeen); store.get('invite').then((c) => { if (c) router.push('/rooms'); }); }, [activity]);
  useEffect(() => { if (bills) syncReminders(bills, t('reminder')).catch(() => {}); }, [bills]);
  const run = async (fn) => { try { await fn(); tap(); await reload(); } catch (e) { setError(e.message); } };

  const month = today().slice(0, 7);
  const own = personal(expenses || []), rooms = shared(expenses || []);
  const statsOf = (list) => byMonth(list, home, rates)[month] || { total: 0, cats: {}, missing: false };
  const mine = statsOf(own), ours = statsOf(rooms);
  const stats = kind === 'personal' ? mine : ours;
  const list = kind === 'personal' ? own : rooms;
  const cats = Object.entries(stats.cats).sort((a, b) => b[1] - a[1]);
  const warnings = kind === 'personal' ? budgetRows(session.user, mine, home, rates).filter((x) => x.part >= 0.8) : [];
  const unread = (activity || []).filter((a) => !seen || a.createdAt > seen).length;
  const again = usual(list);
  const waiting = pending.filter((p) => !!p.room === (kind === 'rooms'));

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Logo size={38} />
        <View style={{ flex: 1 }}><T muted>{t('hi')}</T><T style={{ fontSize: 20, fontWeight: '700' }}>{session.user.name.split(' ')[0]}</T></View>
        <Press accessibilityLabel={`${t('activity')} ${unread}`} onPress={() => router.push('/activity')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bell" size={20} />
          {unread > 0 && <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' }}><T style={{ fontSize: 11, fontWeight: '700', color: C.bg }}>{unread > 9 ? '9+' : unread}</T></View>}
        </Press>
      </View>

      <SplitHero kind={kind} onChange={setKind} mine={mine.total} rooms={ours.total} />
      {stats.missing && <T muted>{t('noRates')}</T>}

      {cats.length > 0 && (
        <Animated.View layout={LinearTransition.duration(220)} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', height: 10, gap: 3, borderRadius: 5, overflow: 'hidden' }}>
            {cats.map(([c, v]) => <Animated.View key={c} layout={LinearTransition.duration(400)} style={{ flex: v, backgroundColor: C.cats[c] || C.cats.other }} />)}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
            {cats.slice(0, 4).map(([c, v]) => (
              <View key={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.cats[c] || C.cats.other }} />
                <T muted>{t(c)} {fmt(v, home)}</T>
              </View>
            ))}
          </View>
        </Animated.View>
      )}

      <Err>{error}</Err>
      {offline && <T muted style={{ color: C.amber, textAlign: 'center' }}>{t('offlineNote')}</T>}
      {warnings.map((w) => (
        <Press key={w.key} onPress={() => router.push('/insights')}>
          <Card style={{ borderWidth: 1, borderColor: w.part > 1 ? C.red : C.amber }}><T style={{ color: w.part > 1 ? C.red : C.amber, fontWeight: '600' }}>{t(w.key)}: {t(w.part > 1 ? 'over' : 'nearly')} ({Math.round(w.part * 100)}%)</T></Card>
        </Press>
      ))}

      {again.length > 0 && (
        <>
          <Head title={t('addAgain')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {again.map((e) => (
              <Press key={e._id} onPress={() => { tap(); router.push({ pathname: '/add', params: { title: e.title, amount: String(e.amount / 100), category: e.category, currency: e.currency, ...(e.room && { room: e.room }) } }); }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, paddingRight: 16, borderRadius: 20, backgroundColor: C.card }}>
                <CatTile name={e.category} size={38} />
                <View><T style={{ fontWeight: '600', fontSize: 14 }}>{e.title}</T><T muted>{fmt(e.amount, e.currency)}</T></View>
              </Press>
            ))}
          </ScrollView>
        </>
      )}

      {(bills?.length || 0) > 0 && <Head title={t('due')} action={bills.length > 2 ? t('seeAll') : null} onPress={() => router.push('/bills')} />}
      {bills?.slice(0, 2).map((b, i) => <BillCard key={b._id} i={i} bill={b} rates={rates} run={run} />)}

      <Head title={t('latest')} action={list.length ? t('seeAll') : null} onPress={() => router.push({ pathname: '/expenses', params: { kind } })} />
      {waiting.map((p) => <Waiting key={p.clientId} item={p} rates={rates} />)}
      {!expenses && !error && <Skeleton />}
      {expenses && !list.length && !waiting.length && <T muted>{t('none')}</T>}
      <Days list={list.slice(0, 8)} rates={rates} />
    </Screen>
  );
}
