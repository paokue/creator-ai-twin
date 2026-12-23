import Ionicons from '@expo/vector-icons/Ionicons';
import { CONSENT_VERSIONS, SignUpInput, localizeError, localizeFieldErrors } from '@twinme/shared';
import * as Linking from 'expo-linking';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '@/lib/api';
import { AuthShell } from '@/lib/auth-shell';
import { ConsentCheckbox } from '@/lib/consent';
import { DateField } from '@/lib/date-field';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { useGoogleSignIn } from '@/lib/use-google';
import { Button, Field, GoogleButton, Message, OrDivider, styles } from '@/lib/ui';

export default function SignUp() {
  const { lang, t } = useI18n();
  const [displayName, setDisplayName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const creator = useLocalSearchParams<{ mode?: string }>().mode === 'creator';
  const google = useGoogleSignIn(setError, creator ? '/creator-setup' : undefined);

  // Age gate (spec 4.2, 12.5): validated here, and again by the database trigger.
  const parsed = SignUpInput.safeParse({
    email,
    password,
    displayName,
    dateOfBirth,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    locale: lang,
  });
  // Errors appear after the first "Create account" tap, then update live as the user types.
  const errors = submitted && !parsed.success ? localizeFieldErrors(parsed.error.issues, t) : {};

  async function submit() {
    setError(null);
    setSubmitted(true);
    if (!parsed.success || !accepted) return; // shown on the fields themselves
    const v = parsed.data;

    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: v.email,
        password: v.password,
        options: {
          data: {
            display_name: v.displayName,
            date_of_birth: v.dateOfBirth,
            timezone: v.timezone,
            locale: v.locale,
            // Fan and creator accounts are separate; the type is fixed at sign-up.
            account_type: creator ? 'creator' : 'fan',
            // Kept with the account when the email must be confirmed first; the server records it at the first sign-in.
            accepted: { fan_terms: CONSENT_VERSIONS.fan_terms, ai_disclosure: CONSENT_VERSIONS.ai_disclosure },
          },
          emailRedirectTo: Linking.createURL('auth/callback'), // the link in the email opens the app
        },
      });
      if (error) throw error;
      // No email is sent to an address that already has an account, and Supabase only hints at it like this.
      if (data.user?.identities?.length === 0) throw new Error(t.auth.errors.emailTaken);
      if (!data.session) {
        setNotice(t.auth.checkEmail);
        setBusy(false);
        return;
      }
      for (const type of ['fan_terms', 'ai_disclosure'] as const) {
        await api('/me/consents', {
          method: 'POST',
          body: JSON.stringify({ type, version: CONSENT_VERSIONS[type], granted: true }),
        });
      }
      router.replace(creator ? '/creator-setup' : '/home'); // stays busy until this screen is replaced
    } catch (e) {
      setError(localizeError(e instanceof Error ? e.message : t.auth.errors.generic, t));
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title={creator ? t.auth.creatorSignupTitle : t.auth.signupTitle}
      subtitle={creator ? t.auth.creatorSignupSubtitle : t.auth.signupSubtitleFan}
      busy={busy || google.busy}>
      {creator && <CreatorSteps labels={t.auth.creatorSteps} />}
      <Field label={t.auth.displayName} placeholder={creator ? t.auth.displayNamePhCreator : t.auth.displayNamePhFan} value={displayName} onChangeText={setDisplayName} required error={errors.displayName} autoCapitalize="words" />
      <DateField label={t.auth.dob} value={dateOfBirth} onChange={setDateOfBirth} required error={errors.dateOfBirth} />
      <Field label={t.auth.email} placeholder={t.auth.emailPh} keyboardType="email-address" value={email} onChangeText={setEmail} required error={errors.email} />
      <Field label={t.auth.password} placeholder={t.auth.passwordPhNew} secureTextEntry value={password} onChangeText={setPassword} required error={errors.password} />
      <ConsentCheckbox checked={accepted} onChange={setAccepted} showError={submitted} />
      {error && <Message tone="error" text={error} />}
      {notice && <Message tone="ok" text={notice} />}
      <Button title={busy ? t.common.busy : t.common.createAccount} onPress={submit} busy={busy} />
      <OrDivider />
      <GoogleButton onPress={google.start} busy={google.busy} />
      <Text style={[styles.muted, { textAlign: 'center' }]}>
        {creator ? t.auth.haveCreatorAccount : t.auth.haveAccount}{' '}
        <Link href={creator ? { pathname: '/sign-in', params: { next: 'creator' } } : '/sign-in'} style={styles.link}>
          {t.common.signIn}
        </Link>
      </Text>
    </AuthShell>
  );
}

/** "Account → Verify → Photos → Voice": shows creators what comes after sign-up. */
function CreatorSteps({ labels }: { labels: readonly string[] }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
      {labels.map((label, i) => (
        <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 99,
              backgroundColor: i === 0 ? colors.ink : colors.white,
            }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: i === 0 ? colors.amber : '#a59cae' }}>{i + 1}</Text>
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: i === 0 ? colors.white : colors.inkSoft }}>{label}</Text>
          </View>
          {i < labels.length - 1 && <Ionicons name="chevron-forward" size={12} color="#c3bacb" />}
        </View>
      ))}
    </View>
  );
}
