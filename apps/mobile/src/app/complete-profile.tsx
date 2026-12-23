import { AgeVerificationInput, localizeError, localizeFieldErrors } from '@twinme/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '@/lib/api';
import { AuthShell } from '@/lib/auth-shell';
import { ConsentCheckbox } from '@/lib/consent';
import { DateField } from '@/lib/date-field';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { Button, Message } from '@/lib/ui';

/** After Google sign-in: collect DOB (18+) and terms before anything else (spec 4.2, 12.5). */
export default function CompleteProfile() {
  const { t } = useI18n();
  const creator = useLocalSearchParams<{ mode?: string }>().mode === 'creator';
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const parsed = AgeVerificationInput.safeParse({
    dateOfBirth,
    acceptedTerms: accepted,
    accountType: creator ? 'creator' : undefined,
  });
  const errors = submitted && !parsed.success ? localizeFieldErrors(parsed.error.issues, t) : {};

  async function submit() {
    setError(null);
    setSubmitted(true);
    if (!parsed.success) return; // shown on the fields themselves
    setBusy(true);
    try {
      await api('/me/age-verification', { method: 'POST', body: JSON.stringify(parsed.data) });
      router.replace(creator ? '/creator-setup' : '/home'); // stays busy until this screen is replaced
    } catch (e) {
      const msg = e instanceof Error ? e.message : t.auth.errors.generic;
      if (/18 or older/.test(msg)) {
        setError(t.auth.errors.underAge);
        await supabase.auth.signOut();
      } else setError(localizeError(msg, t));
      setBusy(false);
    }
  }

  return (
    <AuthShell title={t.auth.completeTitle} subtitle={t.auth.completeSubtitle} busy={busy}>
      <DateField label={t.auth.dob} value={dateOfBirth} onChange={setDateOfBirth} required error={errors.dateOfBirth} />
      <ConsentCheckbox checked={accepted} onChange={setAccepted} showError={submitted} />
      {error && <Message tone="error" text={error} />}
      <Button title={busy ? t.common.busy : t.common.continue} onPress={submit} busy={busy} />
    </AuthShell>
  );
}
