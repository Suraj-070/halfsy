import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useApp, useLive } from '../lib/ctx';
import { CATS } from '../lib/theme';
import { catName } from '../lib/category';
import { day } from '../lib/money';
import { lastMonths, personal, shared } from '../lib/stats';
import { Days } from '../lib/expense-row';
import { Btn, Card, Chips, Err, Field, Screen, Segmented, Skeleton, T } from '../lib/ui';

const NONE = { when: 'all', category: null, person: null };

export default function Expenses() {
  const { t } = useApp();
  const params = useLocalSearchParams();
  const [filters, setFilters] = useState(NONE);
  const [filtering, setFiltering] = useState(false);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState(params.kind === 'rooms' ? 'rooms' : 'personal');
  const { data: [expenses, r, roomList], error } = useLive(['/expenses', '/rates', '/rooms']);
  const data = expenses ? { expenses, rates: r?.rates, rooms: roomList || [] } : null;

  const rooms = data?.rooms || [];
  const people = rooms.flatMap((r) => r.members.filter((m) => !m.gone).map((m) => ({ id: m._id, label: rooms.length > 1 ? `${m.name} · ${r.name}` : m.name })));
  const months = lastMonths(2);
  const list = (kind === 'personal' ? personal : shared)(data?.expenses || []).filter((e) => `${e.title} ${catName(e.category, t)} ${e.note || ''}`.toLowerCase().includes(q.toLowerCase())
    && (filters.when === 'all' || day(e.date).startsWith(months[filters.when === 'thisMonth' ? 1 : 0]))
    && (!filters.category || e.category === filters.category)
    && (!filters.person || [...e.paidBy, ...e.shares].some((x) => x.member === filters.person)));
  const filtered = filters.when !== 'all' || !!filters.category || !!filters.person;
  const pick = (k) => (v) => setFilters((x) => ({ ...x, [k]: v }));

  return (
    <Screen top={false}>
      <Segmented options={['personal', 'rooms']} value={kind} onChange={(k) => { setKind(k); pick('person')(null); }} label={t} />
      <Field label={t('search')} value={q} onChangeText={setQ} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn small quiet={!filtered} title={t('filters')} onPress={() => setFiltering(!filtering)} />
        {filtered && <Btn small quiet title={t('clear')} onPress={() => setFilters(NONE)} />}
      </View>
      {filtering && (
        <Card>
          <Chips options={['all', 'thisMonth', 'lastMonth']} value={filters.when} onChange={pick('when')} label={t} />
          <Chips options={[null, ...new Set([...CATS, ...(data?.expenses || []).map((e) => e.category)])]} value={filters.category} onChange={pick('category')} label={(c) => (c ? catName(c, t) : t('all'))} />
          {kind === 'rooms' && people.length > 0 && <Chips options={[null, ...people.map((p) => p.id)]} value={filters.person} onChange={pick('person')} label={(id) => (id ? people.find((p) => p.id === id)?.label : t('anyone'))} />}
        </Card>
      )}
      <Err>{error}</Err>
      {!data && !error && <Skeleton />}
      {data && !list.length && <T muted>{t('none')}</T>}
      <Days list={list} rates={data?.rates} />
    </Screen>
  );
}
