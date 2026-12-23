import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from './i18n';
import { colors, headline, sunrise } from './theme';
import { Button, GhostButton, styles as ui } from './ui';

/** Bottom sheet shown when a guest taps a locked feature. */
export function LockSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { lang, t } = useI18n();
  const insets = useSafeAreaInsets();

  function go(to: '/sign-up' | '/sign-in') {
    onClose();
    router.push(to);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel={t.common.close} />
      <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={s.handle} />
        <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.icon}>
          <Ionicons name="person-add" size={28} color={colors.white} />
        </LinearGradient>
        <Text style={[s.title, headline(lang)]}>{t.home.lock.title}</Text>
        <Text style={[ui.muted, { textAlign: 'center' }]}>{t.home.lock.body}</Text>
        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 8 }}>
          <Button title={t.common.createAccount} onPress={() => go('/sign-up')} />
          <GhostButton title={t.common.signIn} onPress={() => go('/sign-in')} />
          <Pressable accessibilityRole="button" onPress={onClose} style={{ paddingVertical: 10 }}>
            <Text style={s.notNow}>{t.home.lock.notNow}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(29,22,38,0.45)' },
  sheet: {
    backgroundColor: colors.cream,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 24,
    paddingTop: 12,
    alignItems: 'center',
    gap: 10,
  },
  handle: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 10 },
  icon: { width: 68, height: 68, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  title: { fontFamily: ui.display.fontFamily, fontSize: 26, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  notNow: { textAlign: 'center', color: colors.inkSoft, fontWeight: '600', fontSize: 15 },
});
