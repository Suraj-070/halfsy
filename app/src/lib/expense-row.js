import { View } from 'react-native';
import { router } from 'expo-router';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useApp } from './ctx';
import { C } from './theme';
import { day } from './money';
import { Price } from './price';
import { Btn, Card, Icon, Press, T } from './ui';

export function ExpenseRow({ e, i, rates, run }) {
  const { api, t, showUndo } = useApp();
  const open = () => router.push({ pathname: '/add', params: { id: e._id } });
  const remove = () => run(async () => { await api(`/expenses/${e._id}`, { method: 'DELETE' }); showUndo(() => api(`/expenses/${e._id}/restore`, { method: 'POST' })); });
  return (
    <Swipeable enabled={e.mine} overshootRight={false}
      renderRightActions={() => (
        <View style={{ flexDirection: 'row', gap: 6, paddingLeft: 8, alignItems: 'center' }}>
          <Btn small title={t('share')} onPress={open} />
          <Btn small quiet title={t('delete')} onPress={remove} />
        </View>
      )}>
      <Press onPress={open}>
        <Card i={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Icon name={e.category} color={C.lilac} />
          <View style={{ flex: 1 }}><T style={{ fontWeight: '600' }}>{e.title}</T><T muted>{day(e.date)} · {e.room ? t('rooms') : t('onlyMe')}{e.image?.publicId ? ' · 📎' : ''}</T></View>
          <Price amount={e.myShare} currency={e.currency} rates={e.rates || rates} />
        </Card>
      </Press>
    </Swipeable>
  );
}
