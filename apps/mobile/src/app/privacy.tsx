import { CHAT_SHARING_VERSION, fmt } from '@twinme/shared';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { api } from '@/lib/api';
import { useChats, type Chat } from '@/lib/chats';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { ConfirmDialog } from '@/lib/identity';
import { creatorLook } from '@/lib/preview-creators';
import { Group, LinkRow, SettingsPage, SwitchRow } from '@/lib/settings-ui';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

type DataRequest = 'data_export' | 'account_deletion';

/** What happens with the fan's data, and the switches for it. Guests can read; the controls need an account. */
export default function Privacy() {
  const { t } = useI18n();
  const P = t.privacy;
  const { guest, showSignIn, notify, overlay } = useGate(32);
  const { chats, refresh } = useChats();
  const [open, setOpen] = useState<DataRequest[]>();
  const [asking, setAsking] = useState<DataRequest>();
  const [saving, setSaving] = useState<string>();
  const shared = chats?.filter((c) => c.shared) ?? [];

  const load = useCallback(async () => setOpen((await api<{ open: DataRequest[] }>('/reports')).open), []);
  useFocusEffect(
    useCallback(() => {
      if (!guest) load().catch(() => {});
    }, [guest, load]),
  );

  async function stopSharing(c: Chat) {
    setSaving(c.id);
    const { error } = await supabase.rpc('set_chat_sharing', { p_conversation: c.id, p_share: false, p_version: CHAT_SHARING_VERSION });
    setSaving(undefined);
    if (error) notify(t.media.errors.other);
    else refresh();
  }
  const go = (to: '/gallery' | '/wallet' | '/contact?topic=impersonation' | '/contact?topic=inappropriate') => (guest ? showSignIn : () => router.push(to));
  const request = (kind: DataRequest) => ({
    label: P[kind].label,
    body: open?.includes(kind) ? P.requested : P[kind].body,
    disabled: open?.includes(kind),
    onPress: guest ? showSignIn : () => setAsking(kind),
  });

  return (
    <SettingsPage
      title={t.profile.items.privacy}
      overlay={
        <>
          {asking && (
            <ConfirmDialog
              title={P[asking].confirmTitle}
              body={P[asking].confirmBody}
              action={P[asking].action}
              danger={asking === 'account_deletion'}
              onConfirm={async () => {
                await api('/reports', { method: 'POST', body: JSON.stringify({ reason: asking }) });
                setOpen((o) => [...(o ?? []), asking]);
                notify(P.requestSent);
              }}
              onClose={() => setAsking(undefined)}
            />
          )}
          {overlay}
        </>
      }>
      <Group title={P.how}>
        {P.facts.map((f) => (
          <View key={f.title} style={s.fact}>
            <Text style={s.factTitle}>{f.title}</Text>
            <Text style={s.factBody}>{f.body}</Text>
          </View>
        ))}
      </Group>

      {!guest && (
        <Group title={P.sharing} note={P.sharingNote}>
          {shared.length ? (
            shared.map((c) => (
              <SwitchRow
                key={c.id}
                label={fmt(P.canRead, { name: creatorLook(t, c.creator_id, c.creator_name).name })}
                value={saving !== c.id}
                disabled={saving === c.id}
                onChange={() => void stopSharing(c)}
              />
            ))
          ) : (
            <Text style={[s.fact, s.factBody]}>{chats ? P.sharingNone : t.common.loading}</Text>
          )}
        </Group>
      )}

      <Group title={P.controls}>
        <LinkRow icon="images-outline" label={P.photos} body={P.photosBody} onPress={go('/gallery')} />
        <LinkRow icon="card-outline" label={t.wallet.limitTitle} body={P.limitBody} onPress={go('/wallet')} />
      </Group>

      <Group title={P.safety}>
        <LinkRow icon="flag-outline" label={P.report} body={P.reportBody} onPress={go('/contact?topic=inappropriate')} />
        <LinkRow icon="person-remove-outline" label={P.impersonation} body={P.impersonationBody} onPress={go('/contact?topic=impersonation')} />
        <LinkRow icon="heart-outline" label={P.crisis} body={P.crisisBody} onPress={() => void Linking.openURL('https://findahelpline.com')} />
      </Group>

      <Group title={P.data}>
        <LinkRow icon="download-outline" {...request('data_export')} />
        <LinkRow icon="trash-outline" danger {...request('account_deletion')} />
      </Group>
    </SettingsPage>
  );
}

const s = StyleSheet.create({
  fact: { gap: 4, paddingHorizontal: 16, paddingVertical: 14 },
  factTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  factBody: { fontSize: 14, lineHeight: 20, color: colors.inkSoft },
});
