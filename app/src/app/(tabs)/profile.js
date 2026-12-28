import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../../lib/ctx';
import { Avatar } from '../../lib/avatar';
import { clearReminders } from '../../lib/reminders';
import { getPushToken } from '../../lib/push';
import { Btn, confirm, Row, Screen, T } from '../../lib/ui';

export default function Profile() {
  const { api, t, session, save, pending, version } = useApp();
  const [avatar, setAvatar] = useState(null);
  useFocusEffect(useCallback(() => { api('/me').then((u) => setAvatar(u.avatar)).catch(() => {}); }, [api, version]));
  const leave = async () => {
    const token = await getPushToken();
    if (token) await api('/me/push/remove', { body: { token } }).catch(() => {});
    clearReminders(); save(null);
  };
  const signOut = () => (pending.length ? confirm(t('unsyncedSure'), leave) : leave());
  const open = (section) => () => router.push({ pathname: '/settings', params: { section } });
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 6, marginVertical: 20 }}>
        <Avatar name={session.user.name} uri={avatar} size={96} />
        <T style={{ fontSize: 24, fontWeight: '700' }}>{session.user.name}</T>
        <T muted>{session.user.email}</T>
      </View>
      <Row icon="repeat" title={t('recurring')} sub={t('recurringSub')} onPress={() => router.push('/bills')} />
      <Row icon="profile" title={t('editProfile')} sub={t('editSub')} onPress={open('edit')} />
      <Row icon="other" title={t('preferences')} sub={t('prefsSub')} onPress={open('prefs')} />
      <Row icon="bills" title={t('account')} sub={t('accountSub')} onPress={open('account')} />
      <Btn quiet title={t('signOut')} onPress={signOut} />
    </Screen>
  );
}
