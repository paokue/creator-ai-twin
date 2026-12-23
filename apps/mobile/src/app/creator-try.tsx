import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useIdentityError } from '@/lib/identity';
import { useSession } from '@/lib/session';
import { colors, headline } from '@/lib/theme';
import { TypingDots } from '@/lib/typing-dots';

type Line = { sender: 'fan' | 'twin'; content: string };

/** The creator talks to their own AI before any fan can. Nothing is saved. */
export default function CreatorTry() {
  const { session, loading } = useSession();
  const { lang, t } = useI18n();
  const T = t.identity;
  const say = useIdentityError();
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const scroll = useRef<ScrollViewInstance>(null);

  async function send() {
    const content = draft.trim();
    if (!content || busy) return;
    const asked: Line[] = [...lines, { sender: 'fan', content }];
    setLines(asked);
    setDraft('');
    setBusy(true);
    setError(undefined);
    try {
      const { parts } = await api<{ parts: string[] }>('/creator/identity/try', { method: 'POST', body: JSON.stringify({ lang, lines: asked.slice(-30) }) });
      setLines([...asked, ...parts.map((p): Line => ({ sender: 'twin', content: p }))]);
    } catch (e) {
      setLines(lines);
      setDraft(content);
      setError(say(e));
    } finally {
      setBusy(false);
    }
  }

  if (!loading && !session) return <Redirect href="/sign-in" />;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.chat.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/creator-identity'))} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[s.title, headline(lang)]}>{T.tryTitle}</Text>
          <Text style={s.small}>{T.tryBody}</Text>
        </View>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={s.thread} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
          {lines.length === 0 && <Text style={[s.small, { textAlign: 'center', marginTop: 40 }]}>{T.tryEmpty}</Text>}
          {lines.map((l, i) => (
            <View key={i} style={[s.bubble, l.sender === 'fan' ? s.mine : s.theirs]}>
              <Text style={[s.text, l.sender === 'fan' && { color: colors.white }]}>{l.content}</Text>
            </View>
          ))}
          {busy && <View style={[s.bubble, s.theirs]}><TypingDots /></View>}
        </ScrollView>
        {error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
        <View style={s.composer}>
          <TextInput value={draft} onChangeText={setDraft} placeholder={t.chat.write} placeholderTextColor="#857b8e" accessibilityLabel={t.chat.write} multiline maxLength={2000} style={s.input} />
          <Pressable accessibilityRole="button" accessibilityLabel={t.chat.send} disabled={!draft.trim() || busy} onPress={() => void send()} style={[s.send, (!draft.trim() || busy) && { opacity: 0.4 }]}>
            <Ionicons name="arrow-up" size={20} color={colors.white} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.cream },
  title: { fontSize: 19, color: colors.ink },
  small: { fontSize: 13.5, lineHeight: 19, color: colors.inkSoft },
  thread: { padding: 16, gap: 6 },
  bubble: { maxWidth: '80%', borderRadius: 20, overflow: 'hidden' },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.ink },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.white },
  text: { fontSize: 15, lineHeight: 21, color: colors.ink, paddingHorizontal: 14, paddingVertical: 10 },
  error: { fontSize: 13.5, color: colors.danger, paddingHorizontal: 18, paddingBottom: 8 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 12, backgroundColor: colors.white },
  input: { flex: 1, minHeight: 42, maxHeight: 120, backgroundColor: colors.cream, borderRadius: 21, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 15, color: colors.ink },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center' },
});
