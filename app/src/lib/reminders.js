import { Platform } from 'react-native';
import * as N from 'expo-notifications';
import { fmt, day, today } from './money';

if (Platform.OS !== 'web') {
  N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
}
export const REMIND_DEFAULT = { before: 3, hour: 9 };

// Re-creates all local reminders from the bill list: ahead of time, on the day, and after it if still unpaid.
export async function syncReminders(bills, label, overdueLabel, { before, hour } = REMIND_DEFAULT) {
  if (Platform.OS === 'web') return;
  if (Platform.OS === 'android') await N.setNotificationChannelAsync('bills', { name: 'Bills', importance: N.AndroidImportance.HIGH });
  const active = bills.filter((b) => !b.paused);
  let { status } = await N.getPermissionsAsync();
  if (status !== 'granted' && active.length) ({ status } = await N.requestPermissionsAsync());
  await N.cancelAllScheduledNotificationsAsync();
  if (status !== 'granted') return;
  const at = (ymd, shift) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d + shift, hour, 0); };
  const planned = [];
  for (const b of active) {
    const due = day(b.nextDue);
    const add = (date, late) => planned.push({ date, b, late });
    for (const shift of new Set([-before, 0])) add(at(due, shift), false);
    // Follow up for three days, counting from the due date or from today if it has already passed.
    const from = due < today() ? today() : due;
    for (const shift of due < today() ? [0, 1, 2] : [1, 2, 3]) add(at(from, shift), true);
  }
  // Phones limit how many reminders can wait, so the soonest come first.
  for (const { date, b, late } of planned.filter((p) => p.date > new Date()).sort((a, c) => a.date - c.date).slice(0, 50)) {
    await N.scheduleNotificationAsync({
      content: { title: `${b.title} ${late ? overdueLabel : label}${b.turnName ? `, ${b.turnName}` : ''}`, body: `${fmt(b.amount, b.currency)}, ${day(b.nextDue)}` },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date, channelId: 'bills' },
    });
  }
}
export const clearReminders = () => (Platform.OS === 'web' ? null : N.cancelAllScheduledNotificationsAsync());
