import { SignInInput, localizeError, localizeFieldErrors } from '@twinme/shared';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { AuthShell } from '@/lib/auth-shell';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { useGoogleSignIn } from '@/lib/use-google';
import { Button, Field, GoogleButton, Message, OrDivider, styles } from '@/lib/ui';

// Seeded local accounts (supabase/seed.sql), filled in for quick testing. Development builds only.
const TEST_LOGIN = __DEV__
  ? { fan: 'fan@example.com', creator: 'creator@example.com', password: 'password123' }
  : { fan: '', creator: '', password: '' };

export default function SignIn() {
  const { t } = useI18n();
  // Only one follow-up destination is allowed: creator setup.
  const creator = useLocalSearchParams<{ next?: string }>().next === 'creator';
  const [email, setEmail] = useState(creator ? TEST_LOGIN.creator : TEST_LOGIN.fan);
  const [password, setPassword] = useState(TEST_LOGIN.password);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const google = useGoogleSignIn(setError, creator ? '/creator' : undefined);

  const parsed = SignInInput.safeParse({ email, password });
  // Errors appear after the first "Sign in" tap, then update live as the user types.
  const errors = submitted && !parsed.success ? localizeFieldErrors(parsed.error.issues, t) : {};

  async function submit() {
    setError(null);
    setSubmitted(true);
    if (!parsed.success) return; // shown on the fields themselves
    setBusy(true);
    const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      setBusy(false);
      return setError(localizeError(error.message, t));
    }
    // Go straight to the right home. `busy` stays on until this screen is replaced, so the form never resets.
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
    router.replace((profile ? profile.role === 'creator' : creator) ? '/creator' : '/home');
  }

  return (
    <AuthShell
      title={creator ? t.auth.creatorLoginTitle : t.auth.loginTitle}
      subtitle={creator ? t.auth.creatorLoginSubtitle : t.auth.loginSubtitleFan}
      busy={busy || google.busy}>
      <Field label={t.auth.email} placeholder={t.auth.emailPh} keyboardType="email-address" value={email} onChangeText={setEmail} required error={errors.email} />
      <Field label={t.auth.password} placeholder={t.auth.passwordPhLogin} secureTextEntry value={password} onChangeText={setPassword} required error={errors.password && t.auth.errors.passwordRequired} />
      {error && <Message tone="error" text={error} />}
      <Button title={busy ? t.common.busy : t.common.signIn} onPress={submit} busy={busy} />
      <OrDivider />
      <GoogleButton onPress={google.start} busy={google.busy} />
      <Text style={[styles.muted, { textAlign: 'center' }]}>
        {creator ? t.auth.newCreator : t.auth.newHere}{' '}
        <Link href={creator ? { pathname: '/sign-up', params: { mode: 'creator' } } : '/sign-up'} style={styles.link}>
          {creator ? t.auth.createCreatorLink : t.auth.createLink}
        </Link>
      </Text>
    </AuthShell>
  );
}
