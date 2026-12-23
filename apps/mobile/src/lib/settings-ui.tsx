import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Children, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from './i18n';
import { colors, headline } from './theme';

/** Page with a back button and title, for the screens opened from the profile. `overlay` sits on top (toasts, dialogs). */
export function SettingsPage({ title, overlay, children }: { title: string; overlay?: ReactNode; children: ReactNode }) {
  const { lang, t } = useI18n();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={['top']}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.chat.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <Text accessibilityRole="header" style={[s.title, headline(lang)]}>{title}</Text>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
      {overlay}
    </SafeAreaView>
  );
}

/** White box of rows with lines between them, with an optional title above and note below. */
export function Group({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      {title && <Text accessibilityRole="header" style={s.section}>{title}</Text>}
      <View style={s.group}>
        {Children.toArray(children).map((row, i) => (
          <View key={i} style={i > 0 && s.divider}>{row}</View>
        ))}
      </View>
      {note && <Text style={s.note}>{note}</Text>}
    </View>
  );
}

type RowText = { label: string; body?: string };

export function LinkRow({ icon, label, body, danger, disabled, onPress }: RowText & { icon: keyof typeof Ionicons.glyphMap; danger?: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.row, pressed && s.pressed]}>
      <Ionicons name={icon} size={21} color={danger ? colors.danger : colors.inkSoft} style={{ width: 24 }} />
      <Texts label={label} body={body} color={danger ? colors.danger : undefined} />
      {!disabled && <Ionicons name="chevron-forward" size={17} color="#c3bacb" />}
    </Pressable>
  );
}

export function SwitchRow({ label, body, value, disabled, onChange }: RowText & { value: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={[s.row, disabled && { opacity: 0.5 }]}>
      <Texts label={label} body={body} />
      <Switch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onChange} trackColor={{ true: colors.coral, false: '#d8cfc4' }} />
    </View>
  );
}

function Texts({ label, body, color }: RowText & { color?: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[s.label, color ? { color } : null]}>{label}</Text>
      {body && <Text style={s.sub}>{body}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 12 },
  title: { flex: 1, fontSize: 22, color: colors.ink },
  body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 48, gap: 22, width: '100%', maxWidth: 640, alignSelf: 'center' },
  section: { fontSize: 13, fontWeight: '600', color: '#857a90', marginLeft: 4 },
  group: { backgroundColor: colors.white, borderRadius: 18, overflow: 'hidden' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ece5dc' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, minHeight: 54 },
  pressed: { backgroundColor: '#f6f1ea' },
  label: { fontSize: 15.5, color: colors.ink },
  sub: { fontSize: 13, lineHeight: 18, color: colors.inkSoft },
  note: { fontSize: 12.5, lineHeight: 18, color: '#857a90', marginHorizontal: 4 },
});
