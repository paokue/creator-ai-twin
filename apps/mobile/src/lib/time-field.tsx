import { INTL_LOCALE } from '@twinme/shared';
import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from './i18n';
import { colors } from './theme';
import { Field, FieldFrame } from './ui';

const toTime = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const fromTime = (v: string) => {
  const [h, m] = v.split(':').map(Number);
  return new Date(2000, 0, 1, h || 0, m || 0);
};

/** Wake-up time, "HH:MM": the phone's own wheel or clock; a typed field on the web. */
export function TimeField({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  const { lang, t } = useI18n();
  const locale = INTL_LOCALE[lang];
  if (Platform.OS === 'web') {
    return <Field label={label} required placeholder={t.calls.timePh} value={value} onChangeText={onChange} maxLength={5} error={error} style={s.big} />;
  }
  return (
    <FieldFrame label={label} required error={error}>
      {Platform.OS === 'ios' ? (
        <View style={s.box}>
          <DateTimePicker value={fromTime(value)} mode="time" display="spinner" locale={locale} themeVariant="light" onChange={(_, d) => d && onChange(toTime(d))} style={{ alignSelf: 'center' }} />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityValue={{ text: value }}
          onPress={() => DateTimePickerAndroid.open({ value: fromTime(value), mode: 'time', onChange: (e, d) => e.type === 'set' && d && onChange(toTime(d)) })}
          style={[s.box, s.row]}>
          <Text style={s.value}>{fromTime(value).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}</Text>
          <Ionicons name="time-outline" size={20} color={colors.inkSoft} />
        </Pressable>
      )}
    </FieldFrame>
  );
}

const s = StyleSheet.create({
  big: { fontSize: 24, fontWeight: '800', textAlign: 'center' },
  box: { backgroundColor: colors.white, borderRadius: 18, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 12 },
  value: { fontSize: 24, fontWeight: '800', color: colors.ink },
});
