import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppProvider, useApp } from '../lib/ctx';
import { C } from '../lib/theme';

function Nav() {
  const { ready, session, t, scheme, welcomed } = useApp();
  if (!ready) return null;
  return (
    <>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <Stack key={scheme} screenOptions={{ headerStyle: { backgroundColor: C.bg }, headerTintColor: C.text, contentStyle: { backgroundColor: C.bg }, headerShadowVisible: false }}>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="add" options={{ presentation: 'modal', title: 'Halfsy' }} />
          <Stack.Screen name="room/[id]" options={{ title: '' }} />
          <Stack.Screen name="activity" options={{ title: t('activity') }} />
          <Stack.Screen name="expenses" options={{ title: t('recent') }} />
          <Stack.Screen name="bills" options={{ title: t('due') }} />
          <Stack.Screen name="settings" options={{ title: '' }} />
        </Stack.Protected>
        <Stack.Protected guard={!session && welcomed}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!session && !welcomed}>
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Screen name="join" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}
export default function Layout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppProvider><Nav /></AppProvider>
    </GestureHandlerRootView>
  );
}
