import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/lib/avatar';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { colors, headline } from '@/lib/theme';

type Row = { id: string; fan_name: string; last_sender: string | null; last_kind: string | null; last_content: string | null; last_message_at: string | null };
type Line = { id: string; sender: 'fan' | 'twin'; kind: string; content: string | null; created_at: string };

/**
 * Chats between fans and the creator's AI, read-only. The database only returns chats whose fan agreed, from that moment
 * on, and logs every opening. `?id=` opens one.
 */
export default function CreatorChats() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session, loading } = useSession();
  const { lang, t } = useI18n();
  const D = t.creatorDash;
  const [chats, setChats] = useState<Row[]>();
  const [lines, setLines] = useState<Line[]>();
  const [failed, setFailed] = useState<'closed' | 'other'>();
  const scroll = useRef<ScrollViewInstance>(null);

  const load = useCallback(async () => {
    const [list, open] = await Promise.all([supabase.rpc('creator_list_chats'), id ? supabase.rpc('creator_open_chat', { p_conversation: id }) : null]);
    setFailed(open?.error?.code === 'P0002' ? 'closed' : (list.error ?? open?.error) ? 'other' : undefined);
    if (list.data) setChats(list.data as Row[]);
    setLines((open?.data as Line[] | undefined) ?? undefined);
  }, [id]);
  // The messages table is closed to creators, so there is no live signal: look again while the screen is open.
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      void load();
      const timer = setInterval(() => void load(), 10_000);
      return () => clearInterval(timer);
    }, [session, load]),
  );

  if (!loading && !session) return <Redirect href="/sign-in" />;
  const chat = chats?.find((c) => c.id === id);
  const time = (v: string) => new Date(v).toLocaleString(lang, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const what = (x: { kind: string | null; content: string | null }) => (x.kind === 'image' ? [t.chat.photo, x.content].filter(Boolean).join(': ') : (x.content ?? ''));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={['top']}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.chat.back} onPress={() => (router.canGoBack() ? router.back() : router.replace(id ? '/creator-chats' : '/creator'))} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} style={[s.title, headline(lang)]}>{id ? (chat?.fan_name ?? '') : D.chatsTitle}</Text>
      </View>
      {failed ? (
        <Text style={s.empty}>{failed === 'closed' ? D.chatClosed : t.chat.loadFailed}</Text>
      ) : id ? (
        <>
          <ScrollView ref={scroll} contentContainerStyle={s.thread} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
            {!lines && <ActivityIndicator color={colors.coral} />}
            {lines?.map((l, i) => {
              const ai = l.sender === 'twin', last = lines[i + 1]?.sender !== l.sender;
              return (
                <View key={l.id} style={{ alignItems: ai ? 'flex-end' : 'flex-start', marginTop: lines[i - 1]?.sender === l.sender ? 4 : 14 }}>
                  <View style={[s.bubble, { backgroundColor: ai ? '#ece7f5' : colors.white }]}>
                    <Text style={s.text}>{what(l)}</Text>
                  </View>
                  {last && <Text style={s.time}>{[ai && D.yourAi, time(l.created_at)].filter(Boolean).join(' · ')}</Text>}
                </View>
              );
            })}
          </ScrollView>
          <SafeAreaView edges={['bottom']} style={s.note}>
            <Text style={s.noteText}>{D.chatsNote}</Text>
          </SafeAreaView>
        </>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          {!chats && <ActivityIndicator color={colors.coral} style={{ marginTop: 40 }} />}
          {chats?.length === 0 && <Text style={s.empty}>{D.chatsEmpty}</Text>}
          {Boolean(chats?.length) && (
            <View style={s.list}>
              {chats!.map((c, i) => (
                <Pressable key={c.id} accessibilityRole="button" onPress={() => router.push(`/creator-chats?id=${c.id}`)} style={({ pressed }) => [s.row, i > 0 && s.line, pressed && { backgroundColor: '#f6f1ea' }]}>
                  <Avatar name={c.fan_name} size={44} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.name} numberOfLines={1}>{c.fan_name}</Text>
                    <Text style={s.sub} numberOfLines={1}>{[c.last_sender === 'twin' && `${D.yourAi}:`, what({ kind: c.last_kind, content: c.last_content })].filter(Boolean).join(' ')}</Text>
                  </View>
                  {c.last_message_at && <Text style={s.time}>{time(c.last_message_at)}</Text>}
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  title: { flex: 1, fontSize: 24, color: colors.ink },
  empty: { textAlign: 'center', fontSize: 15, lineHeight: 22, color: colors.inkSoft, marginTop: 60, paddingHorizontal: 24 },
  list: { backgroundColor: colors.white, borderRadius: 18, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ece5dc' },
  name: { fontSize: 16, fontWeight: '700', color: colors.ink },
  sub: { fontSize: 14, color: colors.inkSoft },
  thread: { paddingHorizontal: 16, paddingVertical: 12 },
  bubble: { maxWidth: '82%', borderRadius: 20 },
  text: { fontSize: 15, lineHeight: 21, color: colors.ink, paddingHorizontal: 14, paddingVertical: 10 },
  time: { fontSize: 11.5, color: '#857b8e', marginTop: 4, paddingHorizontal: 4 },
  note: { backgroundColor: colors.white, borderTopWidth: 1, borderColor: colors.line, paddingHorizontal: 20, paddingVertical: 12 },
  noteText: { fontSize: 13, lineHeight: 18, color: colors.inkSoft, textAlign: 'center' },
});
