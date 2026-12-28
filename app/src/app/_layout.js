import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold, useFonts } from '@expo-google-fonts/outfit';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppProvider, useApp } from '../lib/ctx';
import { C } from '../lib/theme';
import { face } from '../lib/ui';

function Nav() {
  const { ready, session, t, scheme, welcomed, simple } = useApp();
  const [fonts, fontError] = useFonts({ Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold });
  if (!ready || (!fonts && !fontError)) return null;
  return (
    <>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <Stack key={`${scheme}${simple}`} screenOptions={{ headerStyle: { backgroundColor: C.bg }, headerTintColor: C.text, contentStyle: { backgroundColor: C.bg }, headerShadowVisible: false, headerTitleStyle: face(600), animation: 'slide_from_right' }}>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="add" options={{ presentation: 'modal', title: 'Halfsy', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="room/[id]" options={{ title: '' }} />
          <Stack.Screen name="activity" options={{ title: t('activity') }} />
          <Stack.Screen name="expenses" options={{ title: t('recent') }} />
          <Stack.Screen name="bills" options={{ title: t('recurring') }} />
          <Stack.Screen name="comments" options={{ title: t('comments') }} />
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
