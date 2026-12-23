import { localizeError } from '@twinme/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { api } from './api';
import { signInWithGoogle } from './google';
import { useI18n } from './i18n';

/** Google sign-in for the auth screens; routes new Google users to the age check. */
export function useGoogleSignIn(setError: (msg: string | null) => void, next?: '/creator-setup' | '/creator') {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      if ((await signInWithGoogle()) === 'cancelled') return setBusy(false);
      // From here `busy` stays on until the screen is replaced.
      const me = await api<{ needsProfile: boolean; profile?: { role: string } }>('/me');
      if (me.needsProfile) {
        // New Google account: finish the profile, as a creator account when started from creator sign-up.
        router.replace(next ? { pathname: '/complete-profile', params: { mode: 'creator' } } : '/complete-profile');
      } else router.replace(next ?? (me.profile?.role === 'creator' ? '/creator' : '/home'));
    } catch (e) {
      setError(localizeError(e instanceof Error ? e.message : t.auth.errors.googleFailed, t));
      setBusy(false);
    }
  }

  return { busy, start };
}
