import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useApp, useLive } from '../lib/ctx';
import { Avatar } from '../lib/avatar';
import { C } from '../lib/theme';
import { day, fmt } from '../lib/money';
import { niceDate } from '../lib/calendar';
import { Btn, Err, Field, H, Screen, Skeleton, T, tap } from '../lib/ui';

export default function Comments() {
  const { id } = useLocalSearchParams();
  const { api, t, lang, session } = useApp();
  const { data: [list], error, setError, reload } = useLive(['/expenses']);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const e = list?.find((x) => x._id === id);
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    try { await api(`/expenses/${id}/comments`, { body: { text } }); setText(''); tap(); await reload(); } catch (x) { setError(x.message); }
    setBusy(false);
  };
  return (
    <Screen top={false} footer={(
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Field label={t('writeComment')} value={text} onChangeText={setText} onSubmitEditing={send} maxLength={500} /></View>
        <Btn title={t('send')} onPress={send} disabled={busy || !text.trim()} />
      </View>
    )}>
      {e && <><H>{e.title}</H><T muted>{fmt(e.amount, e.currency)}</T></>}
      <Err>{error}</Err>
      {!list && !error && <Skeleton />}
      {e && !e.comments?.length && <T muted>{t('noComments')}</T>}
      {e?.comments?.map((c, i) => {
        const mine = c.user === session.user.id;
        return (
          <View key={i} style={{ flexDirection: mine ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 8 }}>
            <Avatar name={c.name} size={30} />
            <View style={{ maxWidth: '78%', padding: 12, borderRadius: 20, backgroundColor: mine ? C.violet : C.card }}>
              <T style={mine && { color: '#fff' }}>{c.text}</T>
              <T muted style={mine && { color: '#EDE9FF' }}>{c.name.split(' ')[0]}, {niceDate(day(c.at), lang, t)}</T>
            </View>
          </View>
        );
      })}
    </Screen>
  );
}
