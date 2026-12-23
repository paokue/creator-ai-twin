import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from './i18n';
import { LockSheet } from './lock-sheet';
import { useSession } from './session';
import { colors } from './theme';

/**
 * Shared sign-in gate for the tab screens. Every screen is visible to guests, but actions
 * go through `open()`: guests get the sign-in sheet, signed-in users see "Coming soon"
 * until the feature is built. Render `overlay` once at the end of the screen.
 */
export function useGate(bottomOffset: number) {
  const { session } = useSession();
  const { t } = useI18n();
  const guest = !session;
  const [lockOpen, setLockOpen] = useState(false);
  const [toast, setToast] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function notify(text: string) {
    setToast(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 1800);
  }

  /** "Coming soon" for everyone (things that never need an account, like Help or Terms). */
  const soon = () => notify(t.common.comingSoon);

  /** Account features: guests get the sign-in sheet. */
  function open() {
    if (guest) return setLockOpen(true);
    soon();
  }

  const overlay = (
    <>
      {toast !== '' && (
        <View style={[s.toast, { bottom: bottomOffset }]} pointerEvents="none" accessibilityLiveRegion="polite">
          <Ionicons name="sparkles" size={15} color={colors.amber} />
          <Text style={s.toastText}>{toast}</Text>
        </View>
      )}
      <LockSheet visible={lockOpen} onClose={() => setLockOpen(false)} />
    </>
  );

  return { guest, session, open, soon, notify, showSignIn: () => setLockOpen(true), overlay };
}

const s = StyleSheet.create({
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 99,
  },
  toastText: { color: colors.white, fontWeight: '700', fontSize: 14 },
});
