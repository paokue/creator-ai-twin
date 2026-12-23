import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from './i18n';
import { colors, headline } from './theme';
import { LanguageSwitcher } from './language-switcher';
import { Glow, Logo, styles as ui } from './ui';

/** Shared look for sign-in / sign-up: glow, logo, then the form. `busy` freezes the form while it is being processed. */
export function AuthShell({ title, subtitle, busy, children }: { title: string; subtitle: string; busy?: boolean; children: ReactNode }) {
  const { lang, t } = useI18n();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Logo />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <LanguageSwitcher />
                <Pressable accessibilityRole="button" accessibilityLabel={t.common.close} onPress={close} hitSlop={10} style={s.close}>
                  <Ionicons name="close" size={18} color={colors.inkSoft} />
                </Pressable>
              </View>
            </View>
            <View style={{ height: 28 }} />
            <Text style={[ui.display, headline(lang)]}>{title}</Text>
            <Text style={[ui.muted, { marginTop: -8 }]}>{subtitle}</Text>
            <View pointerEvents={busy ? 'none' : 'auto'} style={{ gap: 18 }}>
              {children}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 24, paddingTop: 16, gap: 18, flexGrow: 1 },
  close: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
