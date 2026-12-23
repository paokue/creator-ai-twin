import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from './i18n';
import { supabase } from './supabase';
import { colors, headline } from './theme';

type Props = { visible: boolean; onClose: () => void; onSignedOut?: () => void };

/**
 * Asks before signing out. When opened from another Modal, render it inside that Modal:
 * iOS can't present two sibling modals at once.
 */
export function SignOutDialog({ visible, onClose, onSignedOut }: Props) {
  const { lang, t } = useI18n();
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    await supabase.auth.signOut();
    setBusy(false);
    onClose();
    onSignedOut?.();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.center}>
        <Pressable style={[StyleSheet.absoluteFill, s.backdrop]} onPress={onClose} accessibilityLabel={t.common.cancel} />
        <View style={s.card} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={[s.title, headline(lang)]}>
            {t.common.signOutTitle}
          </Text>
          <Text style={s.body}>{t.common.signOutBody}</Text>
          <View style={s.actions}>
            <Pressable accessibilityRole="button" onPress={onClose} style={[s.btn, { backgroundColor: colors.sand }]}>
              <Text style={[s.btnText, { color: colors.ink }]}>{t.common.cancel}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={confirm}
              disabled={busy}
              style={[s.btn, { backgroundColor: colors.danger, opacity: busy ? 0.6 : 1 }]}>
              <Text style={[s.btnText, { color: colors.white }]}>{t.common.signOut}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  backdrop: { backgroundColor: 'rgba(29,22,38,0.45)' },
  card: { width: '100%', maxWidth: 340, backgroundColor: colors.white, borderRadius: 24, padding: 22, gap: 8 },
  title: { fontSize: 20, color: colors.ink, textAlign: 'center' },
  body: { fontSize: 14.5, lineHeight: 21, color: colors.inkSoft, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  btn: { flex: 1, minHeight: 48, borderRadius: 99, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 15.5, fontWeight: '700' },
});
