import Ionicons from '@expo/vector-icons/Ionicons';
import { DISCLOSURE, MEMBERSHIP, fmt, type Locale } from '@twinme/shared';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '@/lib/avatar';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { ImageViewer, type ViewerImage } from '@/lib/image-viewer';
import { useMarks, type MarkKind } from '@/lib/marks';
import { DEMO_CREATOR_IDS, PREVIEW_MOMENTS, fetchCreator, startChat, toCreator, type Creator, type CreatorRow } from '@/lib/preview-creators';
import { shareCreator } from '@/lib/share';
import { colors, headline, sunrise } from '@/lib/theme';

const MOMENT_COUNT = 6;

const short = (n: number) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(1).replace('.0', '')}K`);

/** Creator profile. Visible to everyone, pictures and sharing included; hearts, follows and morning calls need an account. */
export default function CreatorDetail() {
  const { id: param } = useLocalSearchParams<{ id: string }>();
  // The guest samples on other screens link by number.
  const id = DEMO_CREATOR_IDS[Number(param)] ?? param;
  const { t } = useI18n();
  const [row, setRow] = useState<CreatorRow | null>();

  useEffect(() => {
    let on = true;
    fetchCreator(id).then(
      (r) => on && setRow(r),
      () => on && setRow(null),
    );
    return () => {
      on = false;
    };
  }, [id]);

  if (row) return <CreatorPage key={id} creator={toCreator(t, row)} onCounts={() => void fetchCreator(id).then((r) => r && setRow(r), () => {})} />;
  return (
    <View style={s.empty}>
      {row === undefined ? (
        <ActivityIndicator color={colors.coral} />
      ) : (
        <>
          <Text style={s.emptyText}>{t.creator.unavailable}</Text>
          <Pressable accessibilityRole="button" onPress={goBack} style={s.emptyBtn}>
            <Text style={s.followText}>{t.creator.back}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/home'));

function CreatorPage({ creator, onCounts }: { creator: Creator; onCounts: () => void }) {
  const { lang, t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { guest, notify, showSignIn, overlay } = useGate(96 + insets.bottom);
  const C = t.creator;
  const { demo, online } = creator;
  const interests = demo === undefined ? [] : creator.tagline.split(/\s*(?:,|&)\s*/).filter(Boolean);
  const heroHeight = Math.round(Math.min(width * 1.2, height * 0.7)); // wide windows: keep the page in view
  const momentSize = Math.min(Math.floor((width - 40 - 8 * 2) / 3), 200);
  const moments = demo === undefined ? [] : Array.from({ length: MOMENT_COUNT }, (_, k) => PREVIEW_MOMENTS[(demo + k) % PREVIEW_MOMENTS.length]!);
  const stats = [
    { value: short(creator.followers), label: C.stats.followers },
    { value: short(creator.likes), label: C.likes },
    ...(moments.length ? [{ value: String(moments.length), label: C.stats.moments }] : []),
    { value: creator.languages.map((l) => l.toUpperCase()).join(' · '), label: C.stats.languages },
  ];
  const marks = useMarks();
  const liked = marks.has('like', creator.id);
  const followed = marks.has('follow', creator.id);
  const [viewer, setViewer] = useState<{ images: ViewerImage[]; start: number }>();
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);

  async function mark(kind: MarkKind) {
    if (guest) return showSignIn();
    try {
      await marks.toggle(kind, creator.id);
      onCounts();
    } catch {
      notify(C.saveFailed);
    }
  }

  async function share() {
    try {
      if ((await shareCreator(creator.handle, fmt(C.shareText, { name: creator.name }))) === 'copied') notify(C.linkCopied);
    } catch {
      notify(C.shareFailed);
    }
  }

  const view = (source: Creator['avatar']) => source && setViewer({ images: [{ source }], start: 0 });

  async function goChat() {
    // Guests can look at a sample chat; writing needs an account.
    if (guest) return demo === undefined ? showSignIn() : router.push(`/chat/${demo}`);
    if (opening) return;
    setOpening(true);
    setFailed(false);
    try {
      router.push(`/chat/${await startChat(creator.id)}`);
    } catch {
      setFailed(true);
    } finally {
      setOpening(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 110 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {/* hero photo */}
        <View style={{ height: heroHeight }}>
          {creator.cover ? (
            <Image source={creator.cover} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={200} />
          ) : (
            <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          )}
          <LinearGradient
            colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(251,247,242,0)', colors.cream]}
            locations={[0, 0.28, 0.72, 1]}
            style={StyleSheet.absoluteFill}
          />
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={C.viewCover} disabled={!creator.cover} onPress={() => view(creator.cover)} style={StyleSheet.absoluteFill} />
        </View>

        <View style={s.body} pointerEvents="box-none">
          {/* identity */}
          <View style={s.identity}>
            <Pressable accessibilityRole="imagebutton" accessibilityLabel={C.viewAvatar} disabled={!creator.avatar} onPress={() => view(creator.avatar)}>
              <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.ring}>
                <View style={s.ringInner}>
                  <Avatar name={creator.name} image={creator.avatar} size={AVATAR - 12} />
                </View>
              </LinearGradient>
              {online && <View style={s.onlineDot} />}
            </Pressable>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[s.name, headline(lang)]} numberOfLines={1}>
                {creator.name}
              </Text>
              <View style={s.statusRow}>
                {demo !== undefined && (
                  <>
                    <View style={[s.statusDot, { backgroundColor: online ? '#22c55e' : '#c3bacb' }]} />
                    <Text style={s.status}>{online ? C.online : C.offline}</Text>
                  </>
                )}
              </View>
            </View>
          </View>

          <Text style={s.tagline}>{creator.tagline}</Text>

          {/* stats */}
          <View style={s.stats}>
            {stats.map((st, i) => (
              <View key={st.label} style={[s.stat, i > 0 && s.statDivider]}>
                <Text style={s.statValue}>{st.value}</Text>
                <Text style={s.statLabel}>{st.label}</Text>
              </View>
            ))}
          </View>

          {/* actions */}
          <View style={s.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: followed }}
              onPress={() => void mark('follow')}
              style={({ pressed }) => [s.followBtn, followed && s.followedBtn, pressed && { opacity: 0.85 }]}>
              <Ionicons name={followed ? 'checkmark' : 'person-add'} size={17} color={followed ? colors.ink : colors.white} />
              <Text style={[s.followText, followed && { color: colors.ink }]}>{followed ? C.following : C.follow}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={C.morningCall} onPress={() => (guest ? showSignIn() : router.push(`/morning-call?creator=${creator.id}`))} style={s.iconAction}>
              <Ionicons name="alarm-outline" size={21} color={colors.ink} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={C.share} onPress={() => void share()} style={s.iconAction}>
              <Ionicons name="share-outline" size={20} color={colors.ink} />
            </Pressable>
          </View>

          {/* about */}
          <View style={s.block}>
            <Text style={s.blockTitle}>{C.about}</Text>
            <Text style={s.bio}>{demo === undefined ? creator.tagline : fmt(C.bio, { name: creator.name, tagline: creator.tagline })}</Text>
            <View style={s.tags}>
              {interests.map((tag) => (
                <View key={tag} style={s.tag}>
                  <Text style={s.tagText}>{tag}</Text>
                </View>
              ))}
              {/* required AI disclosure (spec 12.1) */}
            <Text style={s.note}>{d(lang).profileNote(creator.name)}</Text>
          </View>
          </View>

          {/* membership */}
          <Pressable accessibilityRole="button" onPress={() => (guest ? showSignIn() : router.push(`/subscriptions?creator=${creator.id}`))} style={({ pressed }) => [s.member, pressed && { opacity: 0.9 }]}>
            <LinearGradient colors={['#2a1f36', '#1d1626']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={s.memberIcon}>
              <Ionicons name="diamond" size={20} color={colors.amber} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.memberTitle}>{fmt(t.memberships.join, { name: creator.name })}</Text>
              <Text style={s.memberBody} numberOfLines={2}>{fmt(t.memberships.perks, { n: MEMBERSHIP.credits })}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.7)" />
          </Pressable>

          {/* moments */}
          {moments.length > 0 && <View style={{ gap: 10 }}>
            <View style={s.sectionRow}>
              <Text style={s.blockTitle}>{C.moments}</Text>
              <Text style={s.previewTag}>{t.home.preview}</Text>
            </View>
            <View style={s.moments}>
              {moments.map((src, k) => (
                <Pressable
                  key={k}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={fmt(C.viewMoment, { n: k + 1 })}
                  onPress={() => setViewer({ images: moments.map((source) => ({ source })), start: k })}
                  style={[s.moment, { width: momentSize, height: Math.round(momentSize * 1.25) }]}>
                  <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                </Pressable>
              ))}
            </View>
          </View>}
        </View>
      </ScrollView>

      {/* top bar over the photo */}
      <View style={[s.topBar, { top: insets.top + 6 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={C.back}
          onPress={goBack}
          style={s.glassBtn}>
          <Ionicons name="chevron-back" size={22} color={colors.white} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={C.like} accessibilityState={{ selected: liked }} onPress={() => void mark('like')} style={s.glassBtn}>
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? colors.coral : colors.white} />
        </Pressable>
      </View>

      {/* sticky chat bar */}
      <View style={[s.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {failed && (
          <Text accessibilityLiveRegion="polite" style={s.error}>
            {C.chatFailed}
          </Text>
        )}
        <Pressable accessibilityRole="button" accessibilityState={{ busy: opening }} disabled={opening} onPress={() => void goChat()}>
          <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.chatBtn}>
            {opening ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="chatbubble-ellipses" size={18} color={colors.white} />}
            <Text style={s.chatBtnText} numberOfLines={1}>
              {fmt(C.chatCta, { name: creator.name })}
            </Text>
          </LinearGradient>
        </Pressable>
      </View>
      {viewer && <ImageViewer {...viewer} title={creator.name} onClose={() => setViewer(undefined)} />}
      {overlay}
    </View>
  );
}

const d = (lang: Locale) => DISCLOSURE[lang];
const AVATAR = 76;

const s = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.cream },
  emptyText: { fontSize: 15, color: colors.inkSoft, textAlign: 'center' },
  emptyBtn: { backgroundColor: colors.ink, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 11 },
  error: { fontSize: 13, lineHeight: 18, color: colors.danger, textAlign: 'center', marginBottom: 8 },
  body: { paddingHorizontal: 20, gap: 20, marginTop: -60 },
  identity: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
  ring: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, padding: 3 },
  ringInner: { flex: 1, borderRadius: AVATAR / 2, borderWidth: 3, borderColor: colors.cream, overflow: 'hidden', backgroundColor: colors.white },
  onlineDot: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#22c55e',
    borderWidth: 3,
    borderColor: colors.cream,
  },
  name: { fontSize: 28, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  status: { fontSize: 13, color: colors.inkSoft, flexShrink: 1 },
  tagline: { fontSize: 15.5, lineHeight: 22, color: colors.ink, marginTop: -6 },
  stats: { flexDirection: 'row', backgroundColor: colors.white, borderRadius: 18, paddingVertical: 14 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: '#ece5dc' },
  statValue: { fontSize: 17, fontWeight: '800', color: colors.ink },
  statLabel: { fontSize: 12, color: colors.inkSoft },
  actions: { flexDirection: 'row', gap: 10 },
  followBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.ink,
    borderRadius: 14,
    height: 48,
  },
  followedBtn: { backgroundColor: colors.sand },
  followText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  iconAction: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  block: { backgroundColor: colors.white, borderRadius: 18, padding: 16, gap: 10 },
  blockTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  bio: { fontSize: 14.5, lineHeight: 21, color: colors.inkSoft },
  note: { fontSize: 12, lineHeight: 17, color: '#857a90' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { backgroundColor: colors.sand, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  tagText: { fontSize: 13, fontWeight: '600', color: colors.ink },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  previewTag: { fontSize: 12, fontWeight: '600', color: '#9a90a3' },
  moments: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  moment: { borderRadius: 14, overflow: 'hidden', backgroundColor: colors.sand },
  member: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, padding: 16, overflow: 'hidden' },
  memberIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(255,181,71,0.15)', alignItems: 'center', justifyContent: 'center' },
  memberTitle: { color: colors.white, fontSize: 15.5, fontWeight: '800' },
  memberBody: { color: 'rgba(255,255,255,0.75)', fontSize: 13, lineHeight: 18 },
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  glassBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(29,22,38,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: 'rgba(251,247,242,0.97)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: '#ece5dc',
  },
  chatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 16,
  },
  chatBtnText: { color: colors.white, fontSize: 16, fontWeight: '800' },
});
