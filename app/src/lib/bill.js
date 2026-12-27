import { View } from 'react-native';
import { useApp } from './ctx';
import { C } from './theme';
import { day, fmt } from './money';
import { Price } from './price';
import { Btn, Card, confirm, T } from './ui';

export function BillCard({ bill: b, rates, run, i }) {
  const { api, t } = useApp();
  const last = b.history?.[b.history.length - 1];
  const pay = (payer) => run(() => api(`/bills/${b._id}/paid`, { method: 'POST', body: { due: b.nextDue, payer } }));
  return (
    <Card i={i}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T style={{ fontWeight: '600' }}>{b.title}</T>
          <T muted style={{ color: C.amber }}>{day(b.nextDue)} · {t(b.every)}{b.roomName ? ` · ${b.roomName}` : ''}</T>
        </View>
        <Price amount={b.amount} currency={b.currency} rates={rates} />
      </View>
      {b.turnName && <T style={{ fontWeight: '700', color: b.myTurn ? C.red : C.lilac }}>{b.myTurn ? t('yourTurn') : t('turnOf').replace('{name}', b.turnName)}</T>}
      {last && <T muted>{t('lastPaid').replace('{name}', last.name)} · {day(last.at)}</T>}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Btn small title={t(b.room ? 'iPaid' : 'markPaid')} onPress={() => confirm(`${b.title} · ${fmt(b.amount, b.currency)}`, () => pay())} />
        {b.turnHasNoAccount && <Btn small quiet title={t('theyPaid').replace('{name}', b.turnName)} onPress={() => confirm(t('sure'), () => pay(b.turn))} />}
        {b.mine && <Btn small quiet title={t('delete')} onPress={() => confirm(t('sure'), () => run(() => api(`/bills/${b._id}`, { method: 'DELETE' })))} />}
      </View>
    </Card>
  );
}
