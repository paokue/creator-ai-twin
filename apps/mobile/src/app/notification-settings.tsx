import type { AlarmList } from '@twinme/shared';
import { Redirect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { notificationPermission, syncReminders, type Permission } from '@/lib/alarm-reminders';
import { callsApi } from '@/lib/calls-api';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { setNotificationPrefs, useNotificationPrefs, type NotificationPrefs } from '@/lib/notification-prefs';
import { openSettings } from '@/lib/pick-photo';
import { useSession } from '@/lib/session';
import { Group, LinkRow, SettingsPage, SwitchRow } from '@/lib/settings-ui';

/** Only switches for things the app really does: the pop-up inside the app and the morning call reminder on the phone. */
export default function NotificationSettings() {
  const { session, loading } = useSession();
  const { t } = useI18n();
  const N = t.notifSettings;
  const { notify, overlay } = useGate(32);
  const prefs = useNotificationPrefs();
  const [permission, setPermission] = useState<Permission>();

  const check = useCallback(() => void notificationPermission().then(setPermission), []);
  useEffect(() => {
    check();
    // Also when coming back from the phone's settings.
    const app = AppState.addEventListener('change', (st) => st === 'active' && check());
    return () => app.remove();
  }, [check]);

  if (!loading && !session) return <Redirect href="/sign-in" />;

  /** Plans the phone's reminders again with the choices just made. */
  async function plan(ask: boolean) {
    try {
      const r = await callsApi<AlarmList>('/alarms');
      await syncReminders(r.alarms, { title: t.calls.reminder, body: t.calls.reminderBody }, ask);
    } catch {
      notify(t.auth.errors.network);
    }
    check();
  }
  async function change(c: Partial<NotificationPrefs>) {
    await setNotificationPrefs(c);
    if ('reminders' in c || 'reminderSound' in c) await plan(c.reminders === true);
  }

  return (
    <SettingsPage title={t.profile.items.notifications} overlay={overlay}>
      {(permission === 'ask' || permission === 'denied') && (
        <Group>
          <LinkRow
            icon="notifications-off-outline"
            label={N.blocked}
            body={permission === 'ask' ? N.askBody : N.deniedBody}
            onPress={() => (permission === 'ask' ? void plan(true) : openSettings())}
          />
        </Group>
      )}
      <Group title={N.messages} note={N.messagesNote}>
        <SwitchRow label={N.popups} body={N.popupsBody} value={prefs.popups} onChange={(popups) => void change({ popups })} />
        {Platform.OS !== 'web' && <SwitchRow label={N.vibrate} value={prefs.vibrate} onChange={(vibrate) => void change({ vibrate })} />}
      </Group>
      <Group title={t.calls.title} note={Platform.OS === 'web' ? N.phoneOnly : undefined}>
        <SwitchRow label={N.reminders} body={N.remindersBody} value={prefs.reminders} onChange={(reminders) => void change({ reminders })} />
        <SwitchRow label={N.sound} value={prefs.reminders && prefs.reminderSound} disabled={!prefs.reminders} onChange={(reminderSound) => void change({ reminderSound })} />
      </Group>
    </SettingsPage>
  );
}
