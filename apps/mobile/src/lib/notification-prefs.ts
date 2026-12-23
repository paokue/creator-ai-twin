import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/** What this phone does when something happens. Saved on the device, like the phone's own notification permission. */
export type NotificationPrefs = { popups: boolean; vibrate: boolean; reminders: boolean; reminderSound: boolean };

const KEY = 'twinme.notifications';
let prefs: NotificationPrefs = { popups: true, vibrate: true, reminders: true, reminderSound: true };
const listeners = new Set<() => void>();

const loaded = AsyncStorage.getItem(KEY)
  .then((saved) => {
    if (!saved) return;
    prefs = { ...prefs, ...(JSON.parse(saved) as Partial<NotificationPrefs>) };
    listeners.forEach((l) => l());
  })
  .catch(() => {});

/** For code outside of components: waits for the saved choices. */
export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  await loaded;
  return prefs;
}

export async function setNotificationPrefs(change: Partial<NotificationPrefs>): Promise<void> {
  await loaded;
  prefs = { ...prefs, ...change };
  listeners.forEach((l) => l());
  await AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => {});
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const read = () => prefs;
export const useNotificationPrefs = () => useSyncExternalStore(subscribe, read, read);
