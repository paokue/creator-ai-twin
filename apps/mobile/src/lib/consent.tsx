import { Pressable, Text, View } from 'react-native';
import { useI18n } from './i18n';
import { colors } from './theme';
import { styles } from './ui';

type Props = { checked: boolean; onChange: (v: boolean) => void; showError?: boolean };

/** Terms checkbox. With `showError`, the box and text turn red until it is ticked (no separate message). */
export function ConsentCheckbox({ checked, onChange, showError }: Props) {
  const { t } = useI18n();
  const invalid = Boolean(showError) && !checked;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={t.auth.consent}
      accessibilityHint={invalid ? t.auth.errors.acceptTerms : undefined}
      onPress={() => onChange(!checked)}
      style={{
        flexDirection: 'row',
        gap: 12,
        padding: 14,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: invalid ? colors.danger : checked ? colors.coral : colors.line,
        backgroundColor: invalid ? 'rgba(217,45,32,0.05)' : checked ? 'rgba(255,95,69,0.06)' : colors.sand,
      }}>
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 7,
          borderWidth: 2,
          borderColor: invalid ? colors.danger : checked ? colors.coral : '#c9bcae',
          backgroundColor: checked ? colors.coral : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {checked && <Text style={{ color: colors.white, fontWeight: '800', fontSize: 13 }}>✓</Text>}
      </View>
      <Text style={[styles.muted, { flex: 1, fontSize: 14, lineHeight: 20 }, invalid && { color: colors.danger }]}>
        {t.auth.consent}
        <Text style={{ color: colors.danger }}>{'\u00A0*'}</Text>
      </Text>
    </Pressable>
  );
}
