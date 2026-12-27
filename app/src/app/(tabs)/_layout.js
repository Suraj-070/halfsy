import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { Tabs } from 'expo-router';
import { useApp } from '../../lib/ctx';
import { C } from '../../lib/theme';
import { Icon } from '../../lib/ui';
import { activityText } from '../../lib/activity';
import { getPushToken, showNow } from '../../lib/push';

export default function TabsLayout() {
  const { api, t, lang } = useApp();
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let timer, stopped = false, since = new Date().toISOString();
    getPushToken().then((token) => {
      if (stopped) return;
      if (token) return api('/me/push', { body: { token } }).catch(() => {});
      // No phone push set up: check while the app is open and show new activity ourselves.
      timer = setInterval(async () => {
        if (AppState.currentState !== 'active') return;
        const list = await api('/activity').catch(() => []);
        const fresh = list.filter((a) => a.createdAt > since);
        if (fresh.length) since = fresh[0].createdAt;
        for (const a of fresh.slice(0, 3)) showNow(a.roomName, activityText(a, t));
      }, 30000);
    });
    return () => { stopped = true; clearInterval(timer); };
  }, [api, lang]);
  const tab = (name, key) => <Tabs.Screen name={name} options={{ title: t(key), tabBarIcon: ({ color }) => <Icon name={key} color={color} /> }} />;
  return (
    <Tabs screenOptions={{ headerShown: false, animation: Platform.OS === 'web' ? 'fade' : 'shift', tabBarActiveTintColor: C.lilac, tabBarInactiveTintColor: C.muted, tabBarStyle: { backgroundColor: C.tab, borderTopColor: C.line }, sceneStyle: { backgroundColor: C.bg } }}>
      {tab('index', 'home')}{tab('rooms', 'rooms')}{tab('insights', 'insights')}{tab('profile', 'profile')}
    </Tabs>
  );
}
