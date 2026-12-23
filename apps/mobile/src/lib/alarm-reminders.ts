import { fmt, type Alarm } from '@twinme/shared';
import { Platform } from 'react-native';
import { getNotificationPrefs } from './notification-prefs';

export type Permission = 'granted' | 'ask' | 'denied' | 'unavailable';

/** Whether the phone lets the app show notifications. 'denied': only the phone's settings can change it. */
export async function notificationPermission(): Promise<Permission> {
  if (Platform.OS === 'web') return 'unavailable';
  try {
    const p = await (await import('expo-notifications')).getPermissionsAsync();
    return p.granted ? 'granted' : p.canAskAgain ? 'ask' : 'denied';
  } catch {
    return 'unavailable';
  }
}

/**
 * A reminder on the phone for every morning call, for when the app is closed. It only asks to open the app; the call itself
 * comes from the server. A call that rings like a phone needs VoIP push and CallKit (development build, later).
 */
export async function syncReminders(alarms: Alarm[], text: { title: string; body: string }, ask = false): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const N = await import('expo-notifications');
    const prefs = await getNotificationPrefs();
    let allowed = (await N.getPermissionsAsync()).granted;
    if (!allowed && ask && prefs.reminders) allowed = (await N.requestPermissionsAsync()).granted;
    await N.cancelAllScheduledNotificationsAsync();
    if (!allowed || !prefs.reminders) return;
    // Android ties the sound to the channel, and a channel can't be changed later: silent reminders have their own.
    const channelId = prefs.reminderSound ? 'morning-calls' : 'morning-calls-silent';
    if (Platform.OS === 'android') await N.setNotificationChannelAsync(channelId, { name: text.body, importance: N.AndroidImportance.MAX, ...(prefs.reminderSound ? {} : { sound: null }) });
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    for (const a of alarms.filter((x) => x.active)) {
      const content = { title: fmt(text.title, { name: a.creatorName }), body: text.body, sound: prefs.reminderSound ? ('default' as const) : false };
      const [hour, minute] = a.time.split(':').map(Number) as [number, number];
      if (a.timezone === here) {
        // Expo counts from Sunday = 1; ours from Monday = 1.
        for (const day of a.days) {
          await N.scheduleNotificationAsync({ content, trigger: { type: N.SchedulableTriggerInputTypes.WEEKLY, weekday: (day % 7) + 1, hour, minute, channelId } });
        }
      } else await N.scheduleNotificationAsync({ content, trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: new Date(a.nextAt), channelId } });
    }
  } catch (e) {
    console.warn('reminders unavailable', e);
  }
}

export async function clearReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await (await import('expo-notifications')).cancelAllScheduledNotificationsAsync();
  } catch {
    // Nothing was planned.
  }
}
