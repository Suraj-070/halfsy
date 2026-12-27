import { Platform } from 'react-native';
import * as N from 'expo-notifications';
import { fmt, day } from './money';

if (Platform.OS !== 'web') {
  N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
}
// Re-creates all local reminders from the bill list: 3 days before and on the day, at 9am phone time.
export async function syncReminders(bills, label) {
  if (Platform.OS === 'web') return;
  if (Platform.OS === 'android') await N.setNotificationChannelAsync('bills', { name: 'Bills', importance: N.AndroidImportance.HIGH });
  let { status } = await N.getPermissionsAsync();
  if (status !== 'granted' && bills.length) ({ status } = await N.requestPermissionsAsync());
  await N.cancelAllScheduledNotificationsAsync();
  if (status !== 'granted') return;
  for (const b of bills.slice(0, 30)) {
    const [y, m, d] = day(b.nextDue).split('-').map(Number);
    for (const before of [3, 0]) {
      const date = new Date(y, m - 1, d - before, 9, 0);
      if (date > new Date()) {
        await N.scheduleNotificationAsync({
          content: { title: `${b.title} ${label}${b.turnName ? ` · ${b.turnName}` : ''}`, body: `${fmt(b.amount, b.currency)} · ${day(b.nextDue)}` },
          trigger: { type: N.SchedulableTriggerInputTypes.DATE, date, channelId: 'bills' },
        });
      }
    }
  }
}
export const clearReminders = () => (Platform.OS === 'web' ? null : N.cancelAllScheduledNotificationsAsync());
