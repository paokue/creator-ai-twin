import Ionicons from '@expo/vector-icons/Ionicons';
import { DISCLOSURE, fmt } from '@twinme/shared';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatInfo } from '@/lib/chat-info';
import { ChatThread } from '@/lib/chat-thread';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { ONLINE_PREVIEW, PREVIEW_ART, PREVIEW_MOMENTS } from '@/lib/preview-creators';
import { useSession } from '@/lib/session';
import { colors, headline, sunrise } from '@/lib/theme';

type Msg = { id: string; from: 'twin' | 'fan'; kind: 'text' | 'image' | 'voice'; text: string; time: string };

const WAVE = [6, 12, 18, 10, 22, 14, 8, 20, 16, 9, 18, 24, 12, 7, 15, 20, 11, 6];

/** Real conversations have a UUID; the numbered ones are the sample creators. */
export default function ChatDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  if (id?.includes('-')) return <ChatThread key={id} id={id} />;
  // Samples are for guests only: a signed-in fan has real chats.
  return session ? <Redirect href="/chats" /> : <ChatPreview id={id} />;
}

/**
 * Sample chat for guests. Writing needs an account.
 * Required AI disclosure (spec 12.1): the conversation info behind the header button, and the "AI" chip on photos.
 */
function ChatPreview({ id }: { id: string }) {
  const idx = Math.abs(Number(id) || 0) % PREVIEW_ART.length;
  const { lang, t } = useI18n();
  const insets = useSafeAreaInsets();
  const { showSignIn, overlay } = useGate(90 + insets.bottom);
  const creator = t.home.creators[idx]!;
  const art = PREVIEW_ART[idx]!;
  const online = ONLINE_PREVIEW.includes(idx);
  const d = DISCLOSURE[lang];
  const C = t.chat;
  const [infoOpen, setInfoOpen] = useState(false);

  const messages: Msg[] = C.messages.map((m, i) => ({ ...m, id: `p${i}` }) as Msg);
  const scroll = useRef<ScrollViewInstance>(null);

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      {/* header */}
      <SafeAreaView edges={['top']} style={s.headerWrap}>
        <View style={s.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={C.back}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/chats'))}
            hitSlop={10}
            style={s.headerBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.ink} />
          </Pressable>
          <View>
            <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.ring}>
              <View style={s.ringInner}>
                <Image source={art.avatar} style={s.fill} contentFit="cover" />
              </View>
            </LinearGradient>
            {online && <View style={s.onlineDot} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.name} numberOfLines={1}>
              {creator.name}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={C.call} onPress={showSignIn} hitSlop={6} style={s.headerBtn}>
            <Ionicons name="call-outline" size={21} color={colors.ink} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={C.info} onPress={() => setInfoOpen(true)} hitSlop={6} style={s.headerBtn}>
            <Ionicons name="information-circle-outline" size={22} color={colors.ink} />
          </Pressable>
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={s.thread}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
          showsVerticalScrollIndicator={false}>
          {/* creator intro */}
          <View style={s.intro}>
            <Image source={art.cover} style={s.introCover} contentFit="cover" />
            <Text style={[s.introName, headline(lang)]}>{creator.name}</Text>
            <Text style={s.introTag}>{creator.tagline}</Text>
          </View>

          <View style={[s.note, { marginTop: 0, marginBottom: 14 }]}>
            <Text style={s.noteText}>{C.sample}</Text>
          </View>

          <View style={s.dayRow}>
            <View style={s.dayLine} />
            <Text style={s.day}>{C.today}</Text>
            <View style={s.dayLine} />
          </View>

          {messages.map((m, i) => {
            const mine = m.from === 'fan';
            const next = messages[i + 1];
            const lastInGroup = !next || next.from !== m.from;
            return (
              <View key={m.id} style={[s.msgRow, mine ? s.rowMine : s.rowTheirs, !lastInGroup && { marginBottom: 2 }]}>
                {!mine && (
                  <View style={s.msgAvatarSlot}>
                    {lastInGroup && <Image source={art.avatar} style={s.msgAvatar} contentFit="cover" />}
                  </View>
                )}
                <View style={{ maxWidth: '76%', alignItems: mine ? 'flex-end' : 'flex-start' }}>
                  {m.kind === 'image' ? (
                    <View style={s.photo}>
                      <Image source={PREVIEW_MOMENTS[idx]!} style={s.photoImg} contentFit="cover" />
                      <View style={s.aiChip}>
                        <Text style={s.aiChipText}>{d.imageBadge}</Text>
                      </View>
                      <Text style={s.photoCaption}>{m.text}</Text>
                    </View>
                  ) : m.kind === 'voice' ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={C.play} onPress={showSignIn} style={[s.bubble, s.theirs, s.voice]}>
                      <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.play}>
                        <Ionicons name="play" size={16} color={colors.white} style={{ marginLeft: 2 }} />
                      </LinearGradient>
                      <View style={s.wave}>
                        {WAVE.map((h, k) => (
                          <View key={k} style={[s.bar, { height: h }, k < 6 && { backgroundColor: colors.coral }]} />
                        ))}
                      </View>
                      <Text style={s.voiceTime}>{m.text}</Text>
                    </Pressable>
                  ) : (
                    <View
                      style={[
                        s.bubble,
                        mine ? s.mine : s.theirs,
                        lastInGroup && (mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 }),
                      ]}>
                      <Text style={[s.text, mine && { color: colors.white }]}>{m.text}</Text>
                    </View>
                  )}
                  {lastInGroup && (
                    <View style={s.metaRow}>
                      <Text style={s.time}>{m.time}</Text>
                      {mine && <Ionicons name="checkmark-done" size={14} color={colors.coral} />}
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </ScrollView>

        {/* composer */}
        <View style={[s.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <Pressable accessibilityRole="button" onPress={showSignIn} style={s.guestComposer}>
            <Ionicons name="chatbubble-ellipses-outline" size={19} color={colors.coral} />
            <Text style={s.guestComposerText} numberOfLines={1}>
              {fmt(C.guestComposer, { name: creator.name })}
            </Text>
            <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.sendBtn}>
              <Ionicons name="arrow-forward" size={18} color={colors.white} />
            </LinearGradient>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      {infoOpen && <ChatInfo name={creator.name} avatar={art.avatar} onClose={() => setInfoOpen(false)} />}
      {overlay}
    </View>
  );
}

const s = StyleSheet.create({
  headerWrap: { backgroundColor: 'rgba(255,255,255,0.97)', borderBottomWidth: 1, borderColor: colors.line },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8 },
  headerBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 42, height: 42, borderRadius: 21, padding: 2 },
  ringInner: { flex: 1, borderRadius: 19, borderWidth: 2, borderColor: colors.white, overflow: 'hidden', backgroundColor: colors.white },
  fill: { width: '100%', height: '100%' },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#22c55e',
    borderWidth: 2,
    borderColor: colors.white,
  },
  name: { fontSize: 16.5, fontWeight: '800', color: colors.ink },
  thread: { paddingHorizontal: 14, paddingTop: 18, paddingBottom: 16 },
  intro: { alignItems: 'center', gap: 4, marginBottom: 18 },
  introCover: { width: 84, height: 84, borderRadius: 42, borderWidth: 3, borderColor: colors.white, marginBottom: 6 },
  introName: { fontSize: 18, fontWeight: '800', color: colors.ink },
  introTag: { fontSize: 13, color: colors.inkSoft },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  dayLine: { flex: 1, height: 1, backgroundColor: colors.line },
  day: { fontSize: 12, fontWeight: '700', color: '#9a90a3' },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginBottom: 10 },
  rowMine: { justifyContent: 'flex-end' },
  rowTheirs: { justifyContent: 'flex-start' },
  msgAvatarSlot: { width: 28 },
  msgAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.sand },
  bubble: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 },
  mine: { backgroundColor: colors.ink },
  theirs: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  text: { fontSize: 15, lineHeight: 21, color: colors.ink },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, paddingHorizontal: 4 },
  time: { fontSize: 11, color: '#9a90a3' },
  photo: { width: 220, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  photoImg: { width: '100%', height: 260 },
  aiChip: {
    position: 'absolute',
    left: 10,
    top: 232,
    backgroundColor: 'rgba(29,22,38,0.72)',
    borderRadius: 99,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  aiChipText: { color: colors.white, fontSize: 10, fontWeight: '800' },
  photoCaption: { fontSize: 14, lineHeight: 19, color: colors.ink, paddingHorizontal: 12, paddingVertical: 10 },
  voice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 8 },
  play: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 2.5, height: 26 },
  bar: { width: 3, borderRadius: 2, backgroundColor: '#d8cfc4' },
  voiceTime: { fontSize: 12, fontWeight: '700', color: colors.inkSoft, marginRight: 4 },
  note: {
    alignSelf: 'center',
    backgroundColor: 'rgba(91,59,140,0.09)',
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginTop: 4,
  },
  noteText: { fontSize: 12.5, fontWeight: '600', color: colors.plum },
  composerWrap: {
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  sendBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  guestComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.cream,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 26,
    paddingLeft: 16,
    paddingRight: 4,
    paddingVertical: 4,
  },
  guestComposerText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink },
});
