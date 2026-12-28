import { useCallback, useState } from 'react';
import { Share, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useApp, useLive } from '../../lib/ctx';
import { Days, Waiting } from '../../lib/expense-row';
import { C, SPLIT } from '../../lib/theme';
import { BillCard } from '../../lib/bill';
import { inviteLink, QR } from '../../lib/invite';
import { Avatar } from '../../lib/avatar';
import { ShoppingList } from '../../lib/shopping';
import { Viewer } from '../../lib/viewer';
import { Price, useMoney } from '../../lib/price';
import { convert, day, fmt, today } from '../../lib/money';
import { Btn, Card, confirm, Err, Field, H, Icon, Press, Screen, Segmented, Skeleton, T, tap, useCountUp } from '../../lib/ui';

const ink = { color: SPLIT.onRoom };

export default function Room() {
  const { id } = useLocalSearchParams();
  const { api, t, home, version, pending, hidden, peek } = useApp();
  const money = useMoney();
  const { data: [detail, r, allBills], error: loadError, reload } = useLive([`/rooms/${id}`, '/rates', '/bills', '/expenses']);
  const data = detail ? { ...detail, bills: (allBills || []).filter((x) => x.room === id && !x.paused) } : null;
  const rates = r?.rates;
  const [tab, setTab] = useState('overview');
  const [media, setMedia] = useState(null);
  const [viewing, setViewing] = useState(null);
  const { width } = useWindowDimensions();
  const [name, setName] = useState('');
  const [showQr, setShowQr] = useState(false);
  const [managing, setManaging] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  // Photo links expire after a few minutes, so they are fetched each time the tab is opened.
  useFocusEffect(useCallback(() => {
    if (tab === 'media') api(`/rooms/${id}/media`).then(setMedia).catch((e) => setError(e.message));
  }, [tab, api, id, version]));
  const run = async (fn) => { try { await fn(); tap(); setError(''); await reload(); } catch (e) { setError(e.message); } };
  const month = today().slice(0, 7);
  let total = 0, mine = 0, missing = false;
  for (const e of data?.expenses.filter((x) => !hidden.includes(x._id) && day(x.date).startsWith(month)) || []) {
    const conv = (v) => convert(v, e.currency, home, e.rates || rates);
    const all = conv(e.amount), part = conv(e.shares.find((x) => x.member === data.me)?.amount || 0);
    if (all === null) { missing = true; continue; }
    total += all; mine += part;
  }
  const shownTotal = useCountUp(total);
  if (!data) return <Screen top={false}><Err>{loadError}</Err>{!loadError && <Skeleton rows={4} />}</Screen>;

  const { room, me, expenses, payments, settlements, bills } = data;
  const members = room.members.filter((m) => !m.gone);
  const who = (m) => (m === me ? t('you') : room.members.find((x) => x._id === m)?.name || '?');
  const both = (a, c, r = rates) => money(a, c, r).filter(Boolean).join('  ·  ');

  const net = {};
  for (const x of settlements) {
    if (x.from === me) net[x.currency] = (net[x.currency] || 0) - x.amount;
    if (x.to === me) net[x.currency] = (net[x.currency] || 0) + x.amount;
  }

  // The room endpoint does not say which expenses are yours; the full list does.
  const own = new Set((peek('/expenses') || []).filter((e) => e.mine).map((e) => e._id));
  const isMine = (e) => own.has(e._id);
  const openPhoto = (index) => setViewing(index);
  const photos = media?.map((m) => ({ ...m, id: m._id, title: `${m.title} · ${both(m.amount, m.currency, m.rates || rates)}`, sub: `${m.paidBy.map((p) => who(p.member)).join(', ')} ${t('paid')} · ${day(m.date)}` }));
  const tile = (Math.min(width, 560) - 32 - 8) / 3;

  return (
    <Screen top={false} footer={(tab === 'overview' || tab === 'expenses' || tab === 'media') && <Btn title={`+ ${t('add')}`} onPress={() => router.push({ pathname: '/add', params: { room: id } })} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}><T style={{ fontSize: 32, fontWeight: '700' }}>{room.name}</T></View>
        <View style={{ flexDirection: 'row', paddingLeft: 10 }}>
          {members.slice(0, 4).map((m) => <View key={m._id} style={{ marginLeft: -10, borderWidth: 2, borderColor: C.bg, borderRadius: 22 }}><Avatar name={m.name} uri={data.avatars?.[m._id]} size={36} /></View>)}
        </View>
      </View>
      <Segmented options={['overview', 'expenses', 'list', 'media', 'members']} value={tab} onChange={setTab} label={(o) => t(o === 'expenses' ? 'recent' : o)} />
      <Err>{error || loadError}</Err>
      {pending.filter((p) => p.room === id).map((p) => <Waiting key={p.clientId} item={p} rates={rates} />)}

      {tab === 'overview' && (<>
      <Card style={{ backgroundColor: SPLIT.room, borderRadius: 36, padding: 22, gap: 6 }}>
        <T style={ink}>{t('monthTotal')}</T>
        <T style={[ink, { fontSize: 42, fontWeight: '700' }]}>{fmt(shownTotal, home)}</T>
        {missing && <T style={ink}>{t('noRates')}</T>}
        <T style={ink}>{t('myPart')}: {fmt(mine, home)}</T>
        <View style={{ backgroundColor: '#062B1F', borderRadius: 18, padding: 12, gap: 4, marginTop: 6 }}>
          {Object.keys(net).length === 0 && <T style={{ color: SPLIT.room, fontWeight: '600' }}>{t('allSettled')}</T>}
          {Object.entries(net).map(([c, v]) => <T key={c} style={{ color: v < 0 ? '#FFB3BA' : SPLIT.room, fontWeight: '600' }}>{t(v < 0 ? 'youOwe' : 'youreOwed')} {both(Math.abs(v), c)}</T>)}
        </View>
      </Card>
      {bills.length > 0 && <H>{t('due')}</H>}
      {bills.map((b, i) => <BillCard key={b._id} i={i} bill={b} rates={rates} run={run} />)}

      <H>{t('balances')}</H>
      {!settlements.length && <T muted>{t('allSettled')}</T>}
      {settlements.length > 0 && <Field label={t('sentNote')} value={sent} onChangeText={setSent} />}
      {settlements.map((s) => (
        <Card key={s.currency + s.from + s.to}>
          <T>{who(s.from)} → {who(s.to)}</T>
          <T style={{ fontSize: 24, fontWeight: '700', color: s.from === me ? C.red : s.to === me ? C.green : C.text }}>{money(s.amount, s.currency, rates)[0]}<T muted>  {money(s.amount, s.currency, rates)[1]}</T></T>
          {(s.from === me || s.to === me) && (
            <Btn small title={t(s.from === me ? 'iPaid' : 'received')}
              onPress={() => confirm(`${fmt(s.amount, s.currency)} · ${t('sure')}`, () => run(async () => { await api(`/rooms/${id}/payments`, { body: { from: s.from, to: s.to, amount: s.amount, currency: s.currency, sent } }); setSent(''); }))} />
          )}
        </Card>
      ))}
      {payments.filter((p) => p.status === 'pending').map((p) => (
        <Card key={p._id}>
          <T>{who(p.from)} → {who(p.to)}: {both(p.amount, p.currency)} {p.sent ? `(${p.sent})` : ''}</T>
          <T muted>{t('waiting')}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {p.to === me && <Btn small title={t('confirm')} onPress={() => run(() => api(`/payments/${p._id}/confirm`, { method: 'POST' }))} />}
            {(p.to === me || p.from === me) && <Btn small quiet title={t('cancel')} onPress={() => run(() => api(`/payments/${p._id}/cancel`, { method: 'POST' }))} />}
          </View>
        </Card>
      ))}

      </>)}

      {tab === 'expenses' && (<>
      {!expenses.length && <T muted>{t('noExpenses')}</T>}
      <Days list={expenses.map((e) => ({ ...e, mine: isMine(e) }))} rates={rates} amount={(e) => e.amount} sub={(e) => `${e.paidBy.map((p) => who(p.member)).join(', ')} ${t('paid')}`} />
      </>)}

      {tab === 'list' && <ShoppingList room={id} />}

      {tab === 'media' && (<>
        {!media && !error && <Skeleton />}
        {media?.length === 0 && (
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 40 }}>
            <Icon name="photo" size={40} color={C.muted} />
            <T style={{ fontWeight: '600' }}>{t('noMedia')}</T>
            <T muted style={{ textAlign: 'center' }}>{t('noMediaHint')}</T>
          </View>
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {photos?.map((p, i) => (
            <Press key={p.id} accessibilityLabel={p.title} onPress={() => openPhoto(i)}>
              <Image source={{ uri: p.thumb || p.url, cacheKey: p.thumbKey || p.key }} cachePolicy="disk" transition={150} recyclingKey={p.id} style={{ width: tile, height: tile, borderRadius: 8, backgroundColor: C.chip }} />
            </Press>
          ))}
        </View>
      </>)}

      {tab === 'members' && (<>
      <Card i={1}>
        <T muted>{t('code')}</T>
        <T style={{ fontSize: 22, fontWeight: '700', letterSpacing: 3 }}>{room.code}</T>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Btn small title={t('shareInvite')} onPress={() => Share.share({ message: `Join "${room.name}" on Halfsy: ${inviteLink(room.code)}\nCode: ${room.code}` }).catch(() => {})} />
          <Btn small quiet title={t(showQr ? 'hideQr' : 'showQr')} onPress={() => setShowQr(!showQr)} />
          {data.isOwner && <Btn small quiet title={t('newCode')} onPress={() => confirm(t('newCodeSure'), () => run(() => api(`/rooms/${id}/code`, { method: 'POST' })))} />}
        </View>
        {showQr && <><QR text={inviteLink(room.code)} /><T muted style={{ textAlign: 'center' }}>{t('scan')}</T></>}
      </Card>
      <Card>
        {members.map((m) => (
          <View key={m._id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
            <Avatar name={m.name} uri={data.avatars?.[m._id]} size={36} />
            <View style={{ flex: 1 }}><T>{m.name}</T>{!m.user && <T muted>{t('noAccount')}</T>}</View>
            {managing && m._id !== me && <Btn small quiet title={t('remove')} onPress={() => confirm(`${t('remove')} ${m.name}?`, () => run(() => api(`/rooms/${id}/members/${m._id}`, { method: 'DELETE' })))} />}
          </View>
        ))}
        {data.isOwner && <Btn small quiet title={t(managing ? 'done' : 'manage')} onPress={() => { setManaging(!managing); setRoomName(room.name); }} />}
        {managing && (
          <>
            <Field label={t('roomName')} value={roomName} onChangeText={setRoomName} />
            <Btn small title={t('rename')} onPress={() => run(() => api(`/rooms/${id}`, { method: 'PATCH', body: { name: roomName } }))} />
          </>
        )}
        <Field label={t('addMember')} value={name} onChangeText={setName} />
        <Btn small title={t('add')} onPress={() => run(async () => { await api(`/rooms/${id}/members`, { body: { name } }); setName(''); })} />
      </Card>
      <Btn quiet title={t('leave')} onPress={() => confirm(t('sure'), async () => { try { await api(`/rooms/${id}/leave`, { method: 'POST' }); router.back(); } catch (e) { setError(e.message); } })} />
      </>)}

      <Viewer items={viewing === null ? null : photos} start={viewing || 0} onClose={() => setViewing(null)}
        action={{ title: t('openExpense'), onPress: (p) => { setViewing(null); router.push({ pathname: '/add', params: { id: p.id } }); } }} />
    </Screen>
  );
}
