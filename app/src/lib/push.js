import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as N from 'expo-notifications';

// Phone push needs an EAS project id (run `eas init`) and a development or store build.
// Without them this returns null and the app shows its own notifications while it is open.
export async function getPushToken() {
  if (Platform.OS === 'web') return null;
  try {
    if (Platform.OS === 'android') await N.setNotificationChannelAsync('default', { name: 'Room activity', importance: N.AndroidImportance.HIGH });
    let { status } = await N.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await N.requestPermissionsAsync());
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (status !== 'granted' || !projectId) return null;
    return (await N.getExpoPushTokenAsync({ projectId })).data;
  } catch { return null; }
}
export const showNow = (title, body) => N.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(() => {});
