import { MORNING_CALL_CREDITS, fmt } from '@twinme/shared';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/lib/i18n';
import { SettingsPage } from '@/lib/settings-ui';
import { colors } from '@/lib/theme';

/** Terms of service, open to everyone. When the text changes, also raise CONSENT_VERSIONS.fan_terms. */
export default function Terms() {
  const { t } = useI18n();
  const T = t.terms;
  return (
    <SettingsPage title={t.profile.items.terms}>
      <Text style={s.p}>{T.updated}</Text>
      <Text style={s.p}>{T.intro}</Text>
      {T.sections.map((x, i) => (
        <View key={x.title} style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={s.h}>{`${i + 1}. ${x.title}`}</Text>
          <Text style={s.p}>{fmt(x.body, { n: MORNING_CALL_CREDITS })}</Text>
        </View>
      ))}
    </SettingsPage>
  );
}

const s = StyleSheet.create({
  h: { fontSize: 16.5, fontWeight: '700', color: colors.ink },
  p: { fontSize: 14.5, lineHeight: 22, color: colors.inkSoft },
});
