import { INTL_LOCALE } from '@twinme/shared';
import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from './i18n';
import { colors } from './theme';
import { Button, Field, FieldFrame, styles as ui } from './ui';

// Local calendar date <-> "YYYY-MM-DD". Never via toISOString(), which can shift the day by timezone.
const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
};
const START = new Date(2000, 0, 1);
const OLDEST = new Date(1900, 0, 1);

type Props = { label: string; value: string; onChange: (iso: string) => void; required?: boolean; error?: string };

/** Date-of-birth input: opens the phone's own date picker. `value` is "YYYY-MM-DD" or "". */
export function DateField({ label, value, onChange, required, error }: Props) {
  const { lang, t } = useI18n();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<Date | null>(null); // iOS sheet is open while set

  // The native picker doesn't exist on web, so keep a plain input there.
  if (Platform.OS === 'web') {
    return <Field label={label} placeholder={t.auth.dobPh} value={value} onChangeText={onChange} required={required} error={error} />;
  }

  const locale = INTL_LOCALE[lang];
  const current = value ? fromIso(value) : START;

  function open() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        display: 'spinner',
        minimumDate: OLDEST,
        maximumDate: new Date(),
        onChange: (e, date) => {
          if (e.type === 'set' && date) onChange(toIso(date));
        },
      });
    } else setDraft(current);
  }

  return (
    <FieldFrame label={label} required={required} error={error}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: value || t.auth.dobSelect }}
        accessibilityHint={error}
        onPress={open}
        style={[ui.input, s.row, error ? ui.inputError : null]}>
        <Text style={[s.value, !value && { color: '#a59cae' }]}>
          {value ? current.toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' }) : t.auth.dobSelect}
        </Text>
        <Ionicons name="calendar-outline" size={20} color={error ? colors.danger : colors.inkSoft} />
      </Pressable>

      <Modal visible={draft !== null} transparent animationType="slide" onRequestClose={() => setDraft(null)}>
        <Pressable style={s.backdrop} onPress={() => setDraft(null)} accessibilityLabel={t.common.close} />
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <Text style={s.title}>{label}</Text>
          {draft && (
            <DateTimePicker
              value={draft}
              mode="date"
              display="spinner"
              locale={locale}
              themeVariant="light"
              minimumDate={OLDEST}
              maximumDate={new Date()}
              onChange={(_, date) => date && setDraft(date)}
              style={{ alignSelf: 'center' }}
            />
          )}
          <Button
            title={t.common.done}
            onPress={() => {
              if (draft) onChange(toIso(draft));
              setDraft(null);
            }}
          />
        </View>
      </Modal>
    </FieldFrame>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { fontSize: 16, color: colors.ink },
  backdrop: { flex: 1, backgroundColor: 'rgba(29,22,38,0.45)' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 24, paddingTop: 20, gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink, textAlign: 'center' },
});
