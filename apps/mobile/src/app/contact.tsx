import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError, api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { SettingsPage } from '@/lib/settings-ui';
import { colors } from '@/lib/theme';
import { Button, Field, FieldFrame, Message } from '@/lib/ui';

const TOPICS = ['support_question', 'support_payment', 'support_technical', 'inappropriate', 'impersonation'] as const;
type Topic = (typeof TOPICS)[number];

/** Message to the TwinMe team; it goes to the admin console's Reports. `?topic=` picks the topic. */
export default function Contact() {
  const params = useLocalSearchParams<{ topic?: string }>();
  const { session, loading } = useSession();
  const { t } = useI18n();
  const C = t.help.contact;
  const [topic, setTopic] = useState<Topic>(TOPICS.find((x) => x === params.topic) ?? 'support_question');
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  if (!loading && !session) return <Redirect href="/sign-in" />;
  const short = text.trim().length < 5;

  async function send() {
    setTried(true);
    if (short) return;
    setBusy(true);
    setError('');
    try {
      await api('/reports', { method: 'POST', body: JSON.stringify({ reason: topic, details: text.trim() }) });
      setSent(true);
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'too_many' ? C.tooMany : C.failed);
    }
    setBusy(false);
  }

  return (
    <SettingsPage title={C.title}>
      {sent ? (
        <>
          <Message tone="ok" text={C.sent} />
          <Button title={t.common.done} onPress={() => (router.canGoBack() ? router.back() : router.replace('/help'))} />
        </>
      ) : (
        <>
          <FieldFrame label={C.topic}>
            <View style={s.chips}>
              {TOPICS.map((x) => (
                <Pressable key={x} accessibilityRole="radio" accessibilityState={{ checked: topic === x }} aria-checked={topic === x} onPress={() => setTopic(x)} style={[s.chip, topic === x && { backgroundColor: colors.ink }]}>
                  <Text style={[s.chipText, topic === x && { color: colors.white }]}>{C.topics[x]}</Text>
                </Pressable>
              ))}
            </View>
          </FieldFrame>
          <Field
            label={C.message}
            required
            placeholder={C.placeholder}
            value={text}
            onChangeText={setText}
            error={tried && short ? C.short : undefined}
            multiline
            maxLength={2000}
            autoCapitalize="sentences"
            style={{ minHeight: 150, textAlignVertical: 'top' }}
          />
          <Text style={s.note}>{C.note}</Text>
          {error !== '' && <Message tone="error" text={error} />}
          <Button title={C.send} busy={busy} onPress={() => void send()} />
        </>
      )}
    </SettingsPage>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: colors.white, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 10 },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  note: { fontSize: 13, lineHeight: 19, color: colors.inkSoft },
});
