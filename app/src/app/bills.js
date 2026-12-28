import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useApp, useLive } from '../lib/ctx';
import { BillCard } from '../lib/bill';
import { Calendar, niceDate } from '../lib/calendar';
import { C, CURRENCIES, SPLIT } from '../lib/theme';
import { convert, day, fmt, toMinor } from '../lib/money';
import { Btn, Card, Chips, Err, Field, H, Screen, Skeleton, T, tap } from '../lib/ui';

const PER_MONTH = { weekly: 52 / 12, fortnightly: 26 / 12, monthly: 1 };

function Editor({ bill, onDone, onError }) {
  const { api, t, lang } = useApp();
  const [f, setF] = useState({ title: bill.title, amount: String(bill.amount / 100), currency: bill.currency, every: bill.every, date: day(bill.nextDue) });
  const [picking, setPicking] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = async (extra) => {
    try {
      const { date, amount, ...rest } = f;
      await api(`/bills/${bill._id}`, { method: 'PUT', body: extra || { ...rest, amount: toMinor(amount), ...(date !== day(bill.nextDue) && { nextDue: `${date}T12:00:00Z` }) } });
      tap(); onDone();
    } catch (e) { onError(e.message); }
  };
  return (
    <Card style={{ borderWidth: 1, borderColor: C.violet }}>
      <Field label={t('note')} value={f.title} onChangeText={set('title')} />
      <Field label={t('amount')} value={f.amount} onChangeText={set('amount')} keyboardType="decimal-pad" />
      <Chips options={CURRENCIES} value={f.currency} onChange={set('currency')} />
      <Chips options={['weekly', 'fortnightly', 'monthly']} value={f.every} onChange={set('every')} label={t} />
      <Btn small quiet title={`${t('nextOn')}: ${niceDate(f.date, lang, t)}`} onPress={() => setPicking(!picking)} />
      {picking && <Calendar value={f.date} lang={lang} onChange={(v) => { set('date')(v); setPicking(false); }} />}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Btn small title={t('save')} onPress={() => save()} />
        <Btn small quiet title={t(bill.paused ? 'resume' : 'pause')} onPress={() => save({ paused: !bill.paused })} />
        <Btn small quiet title={t('cancel')} onPress={onDone} />
      </View>
    </Card>
  );
}

export default function Recurring() {
  const { t, home, remind, setRemind } = useApp();
  const { data: [bills, r, rooms], error, setError, reload } = useLive(['/bills', '/rates', '/rooms']);
  const [editing, setEditing] = useState(null);
  const rates = r?.rates;
  const run = async (fn) => { try { await fn(); tap(); await reload(); } catch (e) { setError(e.message); } };
  useEffect(() => { setError(''); }, [editing]);

  // Monthly cost, with your own items and your part of room bills kept apart.
  let own = 0, shared = 0, missing = false;
  for (const b of (bills || []).filter((x) => !x.paused)) {
    const value = convert(b.amount, b.currency, home, rates);
    if (value === null) { missing = true; continue; }
    const monthly = value * PER_MONTH[b.every];
    if (!b.room) own += monthly;
    else {
      const people = rooms?.find((x) => x._id === b.room)?.members.filter((m) => !m.gone).length || 1;
      if (b.rotate || b.splitType !== 'none') shared += monthly / people;
    }
  }
  const total = (label, value, bg, ink) => (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: 28, padding: 16, gap: 4 }}>
      <T style={{ color: ink, fontWeight: '600' }}>{t(label)}</T>
      <T style={{ color: ink, fontSize: 28, fontWeight: '700' }}>{fmt(Math.round(value), home)}</T>
      <T style={{ color: ink, fontSize: 13 }}>{t('perMonth')}</T>
    </View>
  );
  const item = (b, i) => (editing === b._id
    ? <Editor key={b._id} bill={b} onError={setError} onDone={() => { setEditing(null); reload(); }} />
    : <BillCard key={b._id} i={i} bill={b} rates={rates} run={run} onEdit={b.mine ? () => setEditing(b._id) : null} />);
  const running = bills?.filter((b) => !b.paused) || [], paused = bills?.filter((b) => b.paused) || [];

  return (
    <Screen top={false} footer={<Btn title={`+ ${t('addRecurring')}`} onPress={() => router.push({ pathname: '/add', params: { repeat: 'monthly' } })} />}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {total('personal', own, SPLIT.mine, SPLIT.onMine)}
        {total('roomShare', shared, SPLIT.room, SPLIT.onRoom)}
      </View>
      {missing && <T muted>{t('noRates')}</T>}
      <Err>{error}</Err>
      {!bills && !error && <Skeleton />}
      {bills && !bills.length && <T muted>{t('noRecurring')}</T>}
      {running.map(item)}
      {paused.length > 0 && <H>{t('pausedList')}</H>}
      {paused.map(item)}
      <H>{t('reminders')}</H>
      <Card>
        <T muted>{t('remindBefore')}</T>
        <Chips options={[0, 1, 3, 7]} value={remind.before} onChange={(before) => setRemind({ ...remind, before })} label={(n) => (n ? `${n} ${t(n === 1 ? 'oneDay' : 'days')}` : t('sameDay'))} />
        <T muted>{t('remindAt')}</T>
        <Chips options={[9, 12, 18]} value={remind.hour} onChange={(hour) => setRemind({ ...remind, hour })} label={(h) => `${h}:00`} />
        <T muted>{t('overdueNote')}</T>
      </Card>
    </Screen>
  );
}
