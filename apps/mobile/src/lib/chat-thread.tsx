import Ionicons from '@expo/vector-icons/Ionicons';
import { DISCLOSURE } from '@twinme/shared';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from './api';
import { Avatar } from './avatar';
import { ChatInfo } from './chat-info';
import { isRead, useChats, type Chat } from './chats';
import { useI18n } from './i18n';
import { PhotoSheet } from './photo-sheet';
import { creatorLook, fetchCreator } from './preview-creators';
import { Receipt } from './receipt';
import { supabase } from './supabase';
import { deviceUrl } from './creator-setup/upload';
import { colors } from './theme';
import { TypingDots } from './typing-dots';

type Msg = {
  id: string;
  sender: 'fan' | 'twin' | 'creator' | 'system' | 'team';
  kind: string;
  content: string | null;
  attachment_path: string | null;
  media_id: string | null;
  moderation_status: string | null;
  created_at: string;
  url?: string;
  /** An AI photo that is being made, or didn't work. */
  photo?: string;
};

const LIMIT = 100;
const link = (url?: string | null) => (url ? deviceUrl(url) : undefined);

/**
 * A real conversation, live. No AI labels in the chat (owner's decision): the AI disclosure (spec 12.1)
 * is a quiet line in an empty chat, gone after the first message, and stays in the conversation info behind the header, and on the profile.
 * Messages from staff carry their own "TwinMe team" label so they never read as the creator or their AI.
 * Fan messages go through our API, which runs the safety check. The creator's AI answers, or the TwinMe team when the AI is
 * off; the conversation info says who.
 */
export function ChatThread({ id }: { id: string }) {
  const { lang, t } = useI18n();
  const insets = useSafeAreaInsets();
  const d = DISCLOSURE[lang];
  const C = t.chat;
  const [info, setInfo] = useState<Chat>();
  const [messages, setMessages] = useState<Msg[]>();
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState<string>();
  const [error, setError] = useState<string>();
  const scroll = useRef<ScrollViewInstance>(null);
  const mounted = useRef(true);

  // What this creator's AI can really do besides chatting.
  const [can, setCan] = useState({ photos: false, voice: false });
  const [photoOpen, setPhotoOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const creatorId = info?.creator_id;
  useEffect(() => {
    if (!creatorId) return;
    let on = true;
    fetchCreator(creatorId).then((c) => on && setCan({ photos: Boolean(c?.image_ready), voice: Boolean(c?.voice_ready) }), () => {});
    return () => {
      on = false;
    };
  }, [creatorId]);

  const { chats, typing, setViewing, isViewing, refresh } = useChats();
  const chat = chats?.find((c) => c.id === id);
  const look = info && creatorLook(t, info.creator_id, info.creator_name, info.avatar_url);
  const name = look?.name;

  // While this chat is on screen there is no pop-up for it, and its messages count as read.
  useFocusEffect(
    useCallback(() => {
      setViewing(id);
      return () => setViewing(null);
    }, [id, setViewing]),
  );

  const load = useCallback(async () => {
    const [own, rows] = await Promise.all([
      supabase.rpc('my_conversations'),
      supabase
        .from('messages')
        .select('id, sender, kind, content, attachment_path, media_id, moderation_status, created_at')
        .eq('conversation_id', id)
        .order('created_at', { ascending: false })
        .limit(LIMIT),
    ]);
    const found = (own.data as Chat[] | null)?.find((c) => c.id === id);
    const list = ((rows.data as Msg[] | null) ?? []).filter((m) => m.moderation_status !== 'blocked').reverse();
    const paths = list.flatMap((m) => m.attachment_path ?? []);
    const signed = paths.length ? (await supabase.storage.from('team-media').createSignedUrls(paths, 3600)).data : [];
    const urls = new Map((signed ?? []).map((x) => [x.path, x.signedUrl]));
    // AI photos: the server only gives links to the fan they were made for.
    const photos = list.some((m) => m.media_id) ? await api<{ photos: { id: string; status: string; url: string | null }[] }>('/me/gallery').catch(() => null) : null;
    const photo = new Map(photos?.photos.map((x) => [x.id, x]));
    if (!mounted.current) return;
    if (rows.error || !found) return setFailed(true);
    setFailed(false);
    setInfo(found);
    // Keep links already in use, so a new message doesn't reload photos or stop audio.
    setMessages((prev) => {
      const had = new Map(prev?.map((m) => [m.id, m.url]));
      return list.map((m) => ({ ...m, url: had.get(m.id) ?? ((m.attachment_path && urls.get(m.attachment_path)) || (m.media_id && link(photo.get(m.media_id)?.url)) || undefined), photo: m.media_id ? photo.get(m.media_id)?.status : undefined }));
    });
    // Not while the app is in the background: nobody has seen it yet.
    if (isViewing(id) && AppState.currentState === 'active') {
      await supabase.rpc('mark_chat_read', { p_conversation: id });
      refresh();
    }
  }, [id, isViewing, refresh]);

  useEffect(() => {
    mounted.current = true;
    void setAudioModeAsync({ playsInSilentMode: true });
    const channel = supabase
      .channel(`chat-${id}`)
      // Updates too: a photo in the chat is finished, or failed.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${id}` }, () => void load())
      // Loads on connect, and again after a dropped connection.
      .subscribe((status) => {
        if (status !== 'CLOSED') void load();
      });
    // The phone drops the connection while the app is in the background: catch up on return.
    const app = AppState.addEventListener('change', (state) => state === 'active' && void load());
    return () => {
      app.remove();
      mounted.current = false;
      void supabase.removeChannel(channel);
    };
  }, [id, load]);

  async function send() {
    const text = draft.trim();
    if (!text || sending) return;
    setDraft('');
    setError(undefined);
    setSending(text);
    try {
      await api(`/conversations/${id}/messages`, { method: 'POST', body: JSON.stringify({ text, lang }) });
      await load();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      setError(C.sendErrors[code as keyof typeof C.sendErrors] ?? C.sendErrors.other);
      // Give the text back, unless they've started typing something new.
      setDraft((now) => now || text);
    } finally {
      setSending(undefined);
    }
  }

  const time = (v: string) => new Date(v).toLocaleString(lang, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <SafeAreaView edges={['top']} style={s.headerWrap}>
        <View style={s.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={C.back}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/chats'))}
            hitSlop={10}
            style={s.back}>
            <Ionicons name="chevron-back" size={24} color={colors.ink} />
          </Pressable>
          {name && (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${C.info}`} onPress={() => setInfoOpen(true)} style={s.who}>
                <Avatar name={name} image={look?.avatar} size={40} />
                <Text style={[s.name, { flex: 1 }]} numberOfLines={1}>
                  {name}
                </Text>
                <Ionicons name="information-circle-outline" size={22} color={colors.inkSoft} style={{ marginRight: 6 }} />
              </Pressable>
            </>
          )}
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {!messages || !name ? (
        <View style={s.center}>
          {failed ? (
            <>
              <Text style={s.sub}>{C.loadFailed}</Text>
              <Pressable accessibilityRole="button" onPress={() => void load()} style={s.retry}>
                <Text style={s.retryText}>{C.retry}</Text>
              </Pressable>
            </>
          ) : (
            <ActivityIndicator color={colors.coral} />
          )}
        </View>
      ) : (
        <ScrollView ref={scroll} contentContainerStyle={s.thread} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
          {/* required AI disclosure (spec 12.1) before the first message; gone once the fan writes */}
          {messages.length === 0 && !sending && <Text style={s.notice}>{d.chatLine(name)}</Text>}
          {messages.map((m, i) => {
            const mine = m.sender === 'fan';
            const team = m.sender === 'team';
            // Safety messages (such as crisis help) come from neither the creator, their AI nor staff.
            if (m.sender === 'system') {
              return (
                <View key={m.id} style={s.system} accessibilityLiveRegion="polite">
                  <Ionicons name="heart" size={18} color={colors.coral} />
                  <Text selectable dataDetectorType="all" style={s.systemText}>
                    {m.content}
                  </Text>
                </View>
              );
            }
            const first = messages[i - 1]?.sender !== m.sender;
            const next = messages[i + 1];
            const read = mine && isRead(chat, m.created_at);
            // Time and ticks close each group, and mark where "read" ends inside one.
            const last = next?.sender !== m.sender || (mine && read !== isRead(chat, next.created_at));
            return (
              <View key={m.id} style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginTop: first && i > 0 ? 14 : 4 }}>
                {team && first && (
                  <View style={s.team}>
                    <Ionicons name="shield-checkmark" size={13} color={colors.plum} />
                    <Text style={s.teamText}>{C.team}</Text>
                  </View>
                )}
                <View style={[s.bubble, mine ? s.mine : team ? s.fromTeam : s.theirs]}>
                  {m.kind === 'image' && m.url && (
                    <Image source={{ uri: m.url, cacheKey: m.id }} style={s.photo} contentFit="cover" accessibilityLabel={m.content ?? C.photo} />
                  )}
                  {m.kind === 'image' && m.media_id && m.url && (
                    <View style={s.aiChip}>
                      <Text style={s.aiChipText}>{d.imageBadge}</Text>
                    </View>
                  )}
                  {m.kind === 'voice_note' && m.url && <VoiceNote url={m.url} />}
                  {m.photo === 'processing' && !m.url && (
                    <View style={[s.photo, s.making]}>
                      <ActivityIndicator color={colors.plum} />
                      <Text style={s.sub}>{t.media.making}</Text>
                    </View>
                  )}
                  {(m.content || !m.url) && !(m.photo === 'processing' && !m.url) && (
                    <Text style={[s.text, mine && { color: colors.white }]}>
                      {m.content ?? (m.media_id ? (m.photo === 'failed' ? t.media.failed : t.media.gone) : m.kind === 'image' ? C.photo : m.kind === 'voice_note' ? C.voiceNote : '…')}
                    </Text>
                  )}
                </View>
                {can.voice && m.sender === 'twin' && m.kind === 'text' && <Listen id={m.id} />}
                {last && (
                  <View style={s.meta}>
                    <Text style={s.time}>{time(m.created_at)}</Text>
                    {mine && <Receipt read={read} />}
                  </View>
                )}
              </View>
            );
          })}
          {sending && (
            <View style={{ alignItems: 'flex-end', marginTop: 4 }}>
              <View style={[s.bubble, s.mine, { opacity: 0.55 }]}>
                <Text style={[s.text, { color: colors.white }]}>{sending}</Text>
              </View>
              <View style={s.meta}>
                <Text style={s.time}>{C.sending}</Text>
              </View>
            </View>
          )}
          {typing.has(id) && (
            <View style={{ alignItems: 'flex-start', marginTop: messages.at(-1)?.sender === 'twin' ? 4 : 14 }}>
              <View style={[s.bubble, s.theirs]}>
                <TypingDots />
              </View>
            </View>
          )}
        </ScrollView>
      )}

      {name && messages && (
        <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          {error && (
            <Text accessibilityLiveRegion="polite" style={s.error}>
              {error}
            </Text>
          )}
          <View style={s.composer}>
            {can.photos && (
              <Pressable accessibilityRole="button" accessibilityLabel={t.media.askPhoto} onPress={() => setPhotoOpen(true)} style={s.photoBtn}>
                <Ionicons name="image-outline" size={22} color={colors.plum} />
              </Pressable>
            )}
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={C.write}
              placeholderTextColor="#857b8e"
              accessibilityLabel={C.write}
              multiline
              maxLength={2000}
              style={s.input}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={C.send}
              disabled={!draft.trim() || Boolean(sending)}
              onPress={() => void send()}
              style={[s.send, (!draft.trim() || sending) && { opacity: 0.4 }]}>
              <Ionicons name="arrow-up" size={20} color={colors.white} />
            </Pressable>
          </View>
        </View>
      )}
      </KeyboardAvoidingView>
      {photoOpen && creatorId && name && <PhotoSheet creatorId={creatorId} name={name} onClose={() => setPhotoOpen(false)} onDone={() => void load()} />}
      {infoOpen && name && (
        <ChatInfo
          name={name}
          avatar={look?.avatar}
          profile={creatorId}
          note={(chat ?? info)?.ai_answers ? undefined : C.teamReplies}
          sharing={info && { chatId: id, on: info.shared, onChange: (shared) => setInfo((c) => c && { ...c, shared }) }}
          onClose={() => setInfoOpen(false)}
        />
      )}
    </View>
  );
}

/** Hear an AI message in the creator's own cloned voice. Only shown when that voice exists and is permitted. */
function Listen({ id }: { id: string }) {
  const { t } = useI18n();
  const [url, setUrl] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function make() {
    setBusy(true);
    setError(undefined);
    try {
      const r = await api<{ url: string | null }>(`/messages/${id}/voice`, { method: 'POST' });
      if (!r.url) throw new Error();
      setUrl(deviceUrl(r.url));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      setError(t.media.errors[(code in t.media.errors ? code : 'other') as keyof typeof t.media.errors]);
    } finally {
      setBusy(false);
    }
  }

  if (url) return <View style={[s.bubble, s.theirs, { marginTop: 4 }]}><VoiceNote url={url} autoPlay /></View>;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ busy }} disabled={busy} onPress={() => void make()} hitSlop={8} style={s.listen}>
      {busy ? <ActivityIndicator size="small" color={colors.plum} /> : <Ionicons name="volume-medium" size={15} color={colors.plum} />}
      <Text style={[s.listenText, error ? { color: colors.danger } : null]}>{error ?? t.media.listen}</Text>
    </Pressable>
  );
}

function VoiceNote({ url, autoPlay }: { url: string; autoPlay?: boolean }) {
  const { t } = useI18n();
  const player = useAudioPlayer(url);
  useEffect(() => {
    if (autoPlay) player.play();
  }, [autoPlay, player]);
  const st = useAudioPlayerStatus(player);
  // Some recordings don't state their length until played.
  const total = Number.isFinite(st.duration) ? st.duration : 0;
  const shown = Math.floor(st.currentTime > 0 ? st.currentTime : total);

  async function toggle() {
    if (st.playing) return player.pause();
    if (st.didJustFinish || (total > 0 && st.currentTime >= total - 0.1)) await player.seekTo(0);
    player.play();
  }

  return (
    <View style={s.voice}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={st.playing ? t.chat.pause : t.chat.play}
        onPress={() => void toggle()}
        style={s.play}>
        <Ionicons name={st.playing ? 'pause' : 'play'} size={17} color={colors.white} />
      </Pressable>
      <View style={s.track}>
        <View style={[s.fill, { width: `${total ? Math.min(100, (st.currentTime / total) * 100) : 0}%` }]} />
      </View>
      <Text style={s.voiceTime}>{`${Math.floor(shown / 60)}:${String(shown % 60).padStart(2, '0')}`}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  headerWrap: { backgroundColor: colors.white, borderBottomWidth: 1, borderColor: colors.line },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8, minHeight: 58 },
  back: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16.5, fontWeight: '700', color: colors.ink },
  sub: { fontSize: 13, color: colors.inkSoft },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  retry: { backgroundColor: colors.ink, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 11 },
  retryText: { color: colors.white, fontWeight: '700' },
  thread: { paddingHorizontal: 14, paddingVertical: 18 },
  notice: { alignSelf: 'center', maxWidth: 300, fontSize: 12, lineHeight: 17, color: '#857a90', textAlign: 'center' },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  team: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 5, marginLeft: 4 },
  teamText: { fontSize: 12.5, fontWeight: '700', color: colors.plum },
  bubble: { maxWidth: '80%', borderRadius: 20, overflow: 'hidden' },
  mine: { backgroundColor: colors.ink },
  theirs: { backgroundColor: colors.white },
  fromTeam: { backgroundColor: '#ece7f5' },
  text: { fontSize: 15, lineHeight: 21, color: colors.ink, paddingHorizontal: 14, paddingVertical: 10 },
  aiChip: { position: 'absolute', right: 8, top: 8, backgroundColor: 'rgba(29,22,38,0.7)', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 },
  aiChipText: { color: colors.white, fontSize: 11, fontWeight: '800' },
  listen: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, paddingHorizontal: 6, marginTop: 2 },
  listenText: { fontSize: 12.5, fontWeight: '700', color: colors.plum },
  photoBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#ece7f5', alignItems: 'center', justifyContent: 'center' },
  photo: { width: 230, height: 270, backgroundColor: colors.sand },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, paddingHorizontal: 4 },
  time: { fontSize: 11, color: '#857b8e' },
  voice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, paddingRight: 14 },
  play: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.plum, alignItems: 'center', justifyContent: 'center' },
  track: { width: 110, height: 4, borderRadius: 2, backgroundColor: 'rgba(91,59,140,0.2)', overflow: 'hidden' },
  fill: { height: 4, backgroundColor: colors.plum },
  voiceTime: { fontSize: 12.5, fontWeight: '700', color: colors.inkSoft, fontVariant: ['tabular-nums'] },
  system: { flexDirection: 'row', gap: 10, backgroundColor: colors.white, borderRadius: 18, padding: 16, marginTop: 14 },
  systemText: { flex: 1, fontSize: 15, lineHeight: 22, color: colors.ink },
  footer: { backgroundColor: colors.white, borderTopWidth: 1, borderColor: colors.line, paddingTop: 10, paddingHorizontal: 12, gap: 8 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minHeight: 42, maxHeight: 120, backgroundColor: colors.cream, borderRadius: 21, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 15, color: colors.ink },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center' },
  error: { fontSize: 13, lineHeight: 18, color: colors.danger, paddingHorizontal: 4 },
  making: { alignItems: 'center', justifyContent: 'center', gap: 10 },
});
