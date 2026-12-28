import { View } from 'react-native';
import { useApp } from './ctx';
import { C } from './theme';
import { day, fmt, today } from './money';
import { Price } from './price';
import { Btn, Card, confirm, Press, T } from './ui';
import { CatTile } from './expense-row';
import { niceDate } from './calendar';

export function BillCard({ bill: b, rates, run, i, onEdit }) {
  const { api, t, lang } = useApp();
  const last = b.history?.[b.history.length - 1];
  const pay = (payer) => run(() => api(`/bills/${b._id}/paid`, { method: 'POST', body: { due: b.nextDue, payer } }));
  const late = !b.paused && day(b.nextDue) < today();
  const meta = [b.paused ? t('paused') : niceDate(day(b.nextDue), lang, t), t(b.every), b.roomName].filter(Boolean).join(', ');
  return (
    <Card i={i} style={late && { borderWidth: 1, borderColor: C.red }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <CatTile name={b.room ? 'rooms' : 'calendar'} />
        <View style={{ flex: 1 }}>
          <T style={{ fontWeight: '600', fontSize: 16 }}>{b.title}</T>
          <T muted>{meta}</T>
          {late && <T style={{ color: C.red, fontWeight: '600', fontSize: 13 }}>{t('overdueNow')}</T>}
        </View>
        <Price amount={b.amount} currency={b.currency} rates={rates} />
      </View>
      {b.turnName && <T style={{ fontWeight: '700', color: b.myTurn ? C.red : C.lilac }}>{b.myTurn ? t('yourTurn') : t('turnOf').replace('{name}', b.turnName)}</T>}
      {last && <T muted>{t('lastPaid').replace('{name}', last.name)}, {niceDate(day(last.at), lang, t)}</T>}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {!b.paused && <Btn small title={t(b.room ? 'iPaid' : 'markPaid')} onPress={() => confirm(`${b.title}  ${fmt(b.amount, b.currency)}`, () => pay())} />}
        {!b.paused && b.turnHasNoAccount && <Btn small quiet title={t('theyPaid').replace('{name}', b.turnName)} onPress={() => confirm(t('sure'), () => pay(b.turn))} />}
        {onEdit && <Btn small quiet title={t('edit')} onPress={onEdit} />}
        <View style={{ flex: 1 }} />
        {b.mine && <Press accessibilityLabel={t('delete')} onPress={() => confirm(t('sure'), () => run(() => api(`/bills/${b._id}`, { method: 'DELETE' })))} style={{ padding: 8 }}><T muted>{t('delete')}</T></Press>}
      </View>
    </Card>
  );
}
