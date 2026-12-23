import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { useI18n } from './i18n';
import { colors, fonts, headline, sunrise } from './theme';

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 38, height: 26 }}>
        <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.dot, { left: 0 }]} />
        <View
          style={[
            styles.dot,
            { right: 0, borderWidth: 2, borderStyle: 'dashed', borderColor: dark ? colors.amber : colors.plum },
          ]}
        />
      </View>
      <Text style={[styles.logoText, dark && { color: colors.white }]}>TwinMe</Text>
    </View>
  );
}

export function Tag({ label, dark = false }: { label: string; dark?: boolean }) {
  return (
    <View
      style={[
        styles.badge,
        dark
          ? { backgroundColor: 'rgba(255,181,71,0.15)', borderColor: 'rgba(255,181,71,0.35)' }
          : { backgroundColor: 'rgba(91,59,140,0.1)', borderColor: 'rgba(91,59,140,0.2)' },
      ]}>
      <Text style={[styles.badgeText, { color: dark ? colors.amber : colors.plum }]}>✦ {label.toUpperCase()}</Text>
    </View>
  );
}

/** Label (with a red * when required) above an input, and its error below. */
export function FieldFrame({ label, required, error, children }: { label: string; required?: boolean; error?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>
        {label}
        {required && <Text style={{ color: colors.danger }}> *</Text>}
      </Text>
      {children}
      {error && (
        <Text accessibilityLiveRegion="polite" style={styles.fieldError}>
          {error}
        </Text>
      )}
    </View>
  );
}

export function Field({ label, required, error, style, ...props }: TextInputProps & { label: string; required?: boolean; error?: string }) {
  return (
    <FieldFrame label={label} required={required} error={error}>
      <TextInput
        placeholderTextColor="#a59cae"
        autoCapitalize="none"
        accessibilityLabel={label}
        accessibilityHint={error}
        style={[styles.input, style, error ? styles.inputError : null]}
        {...props}
      />
    </FieldFrame>
  );
}

/** `busy` shows a spinner next to the title and blocks taps. */
/** `small`: a lower, lighter button for busy screens. */
export function Button({ title, onPress, disabled, busy, small }: { title: string; onPress: () => void; disabled?: boolean; busy?: boolean; small?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }}
      style={({ pressed }) => [{ opacity: disabled ? 0.6 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.button, small && styles.buttonSmall]}>
        {busy && <ActivityIndicator size="small" color={colors.white} />}
        <Text style={[styles.buttonText, small && styles.buttonTextSmall]}>{title}</Text>
      </LinearGradient>
    </Pressable>
  );
}

export function GoogleButton({ onPress, busy }: { onPress: () => void; busy?: boolean }) {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.auth.google}
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [styles.google, { opacity: busy ? 0.7 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      {busy ? (
        <ActivityIndicator color={colors.coral} />
      ) : (
        <Image source={require('@/assets/images/google-g.png')} style={{ width: 20, height: 20 }} />
      )}
      <Text style={styles.ghostText}>{busy ? t.auth.googleBusy : t.auth.google}</Text>
    </Pressable>
  );
}

export function OrDivider() {
  const { t } = useI18n();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
      <Text style={{ fontSize: 11, fontWeight: '600', letterSpacing: 1, color: '#8d8296', textTransform: 'uppercase' }}>{t.common.or}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
    </View>
  );
}

export function GhostButton({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.ghost}>
      <Text style={styles.ghostText}>{title}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Soft warm wash behind the top of a screen. */
export function Glow() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={['rgba(255,138,76,0.18)', 'rgba(255,181,71,0.07)', 'rgba(251,247,242,0)']}
      locations={[0, 0.45, 1]}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 300 }}
    />
  );
}

/** Section title used across the fan app. `lead` sits before the title (e.g. the online dot). */
export function SectionHeader({ title, lead, preview = false }: { title: string; lead?: ReactNode; preview?: boolean }) {
  const { lang, t } = useI18n();
  return (
    <View style={styles.sectionRow}>
      {lead}
      <Text accessibilityRole="header" style={[styles.sectionTitle, headline(lang)]}>
        {title}
      </Text>
      {preview && <Text style={styles.previewTag}>{t.home.preview}</Text>}
    </View>
  );
}

/** `action`: a link after the text (e.g. "Open Settings"); the whole box can be tapped. */
export function Message({ text, tone, action }: { text: string; tone: 'error' | 'ok'; action?: { label: string; onPress: () => void } }) {
  const color = tone === 'error' ? colors.coral : colors.mint;
  const box = [styles.message, { backgroundColor: tone === 'error' ? 'rgba(255,95,69,0.1)' : 'rgba(47,185,133,0.12)' }];
  const body = (
    <Text style={{ color }}>
      {text}
      {action && (
        <Text style={{ fontWeight: '800', textDecorationLine: 'underline' }}>
          {' '}
          {action.label}
        </Text>
      )}
    </Text>
  );
  if (!action) return <View accessibilityRole="alert" style={box}>{body}</View>;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${text} ${action.label}`} onPress={action.onPress} style={({ pressed }) => [box, pressed && { opacity: 0.7 }]}>
      {body}
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  dot: { position: 'absolute', top: 0, width: 26, height: 26, borderRadius: 13 },
  logoText: { fontFamily: fonts.display, fontSize: 20, fontWeight: '800', letterSpacing: -0.4, color: colors.ink },
  badge: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.ink,
  },
  inputError: { borderColor: colors.danger },
  fieldError: { fontSize: 13, color: colors.danger },
  button: { flexDirection: 'row', gap: 10, borderRadius: 99, paddingVertical: 16, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  buttonSmall: { paddingVertical: 12 },
  buttonTextSmall: { fontSize: 14.5 },
  ghost: {
    borderRadius: 99,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: colors.white,
  },
  ghostText: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  google: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderRadius: 99,
    paddingVertical: 15,
    backgroundColor: colors.white,
  },
  card: { backgroundColor: colors.white, borderRadius: 22, padding: 18 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  sectionTitle: { flex: 1, fontSize: 20, color: colors.ink },
  previewTag: { fontSize: 12, fontWeight: '600', color: '#9a90a3' },
  message: { borderRadius: 12, padding: 12 },
  display: { fontFamily: fonts.display, fontSize: 26, fontWeight: '700', color: colors.ink, letterSpacing: -0.5 },
  muted: { color: colors.inkSoft, fontSize: 15, lineHeight: 22 },
  link: { color: colors.coral, fontWeight: '700' },
});
