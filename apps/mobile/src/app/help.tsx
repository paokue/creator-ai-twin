import Ionicons from '@expo/vector-icons/Ionicons';
import { MORNING_CALL_CREDITS, SUPPORT_CONTACT, fmt } from '@twinme/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { Group, LinkRow, SettingsPage } from '@/lib/settings-ui';
import { colors } from '@/lib/theme';

/** Help center: common questions for everyone; writing to the team needs an account. */
export default function Help() {
  const { t } = useI18n();
  const { guest, showSignIn, notify, overlay } = useGate(32);
  const H = t.help;
  const [open, setOpen] = useState('');
  const { email, phone, address } = SUPPORT_CONTACT;
  const launch = (url: string, value: string) => void Linking.openURL(url).catch(() => notify(fmt(H.cantOpen, { value })));
  return (
    <SettingsPage title={t.profile.items.help} overlay={overlay}>
      {H.groups.map((g) => (
        <Group key={g.title} title={g.title}>
          {g.items.map((x) => {
            const on = open === x.q;
            return (
              <View key={x.q}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} aria-expanded={on} onPress={() => setOpen(on ? '' : x.q)} style={s.q}>
                  <Text style={s.qText}>{x.q}</Text>
                  <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={17} color={colors.inkSoft} />
                </Pressable>
                {on && <Text style={s.a}>{fmt(x.a, { n: MORNING_CALL_CREDITS })}</Text>}
              </View>
            );
          })}
        </Group>
      ))}
      <Group title={H.more}>
        <LinkRow icon="mail-outline" label={H.contact.title} body={H.contact.rowBody} onPress={guest ? showSignIn : () => router.push('/contact')} />
        {email !== '' && <LinkRow icon="at-outline" label={H.email} body={email} onPress={() => launch(`mailto:${email}`, email)} />}
        {phone !== '' && <LinkRow icon="call-outline" label={H.phone} body={phone} onPress={() => launch(`tel:${phone.replace(/[^+\d]/g, '')}`, phone)} />}
        {address !== '' && (
          <View style={s.address}>
            <Ionicons name="location-outline" size={21} color={colors.inkSoft} style={{ width: 24 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.addressLabel}>{H.address}</Text>
              <Text selectable style={s.addressText}>{address}</Text>
            </View>
          </View>
        )}
      </Group>
    </SettingsPage>
  );
}

const s = StyleSheet.create({
  q: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  qText: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.ink },
  address: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, minHeight: 54 },
  addressLabel: { fontSize: 15.5, color: colors.ink },
  addressText: { fontSize: 13, lineHeight: 18, color: colors.inkSoft },
  a: { fontSize: 14.5, lineHeight: 21, color: colors.inkSoft, paddingHorizontal: 16, paddingBottom: 16 },
});
