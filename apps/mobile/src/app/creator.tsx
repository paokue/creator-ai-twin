import Ionicons from '@expo/vector-icons/Ionicons';
import { CONSENT_VERSIONS, MIN_TRAINING_PHOTOS, VOICE_SCRIPT_MIN_SECONDS, fmt } from '@twinme/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import type { Onboarding } from '@/lib/creator-setup/steps';
import { useI18n } from '@/lib/i18n';
import { ConfirmDialog, identityApi, type IdentityState } from '@/lib/identity';
import { LanguageSwitcher } from '@/lib/language-switcher';
import { useSession } from '@/lib/session';
import { SignOutDialog } from '@/lib/sign-out-dialog';
import { colors, headline, sunrise } from '@/lib/theme';
import { GhostButton, Glow } from '@/lib/ui';

type IconName = keyof typeof Ionicons.glyphMap;
type Dashboard = Onboarding & { twin?: { status: string; personaVersion: number }; stats?: { fans: number } };

const STATUS_COLOR: Record<string, string> = {
  draft: '#a59cae',
  training: colors.amber,
  review: colors.plum,
  live: colors.mint,
  paused: colors.coral,
};
const STAT_ICONS: IconName[] = ['heart', 'chatbubbles', 'alarm', 'cash'];

/** Creator dashboard: AI status, setup progress, stats (counts only) and controls. */
export default function CreatorDashboard() {
  const { session, loading } = useSession();
  const { lang, t } = useI18n();
  const insets = useSafeAreaInsets();
  const D = t.creatorDash;
  const [data, setData] = useState<Dashboard | null>(null);
  const [identity, setIdentity] = useState<IdentityState>();
  const [asking, setAsking] = useState<'pause' | 'resume' | 'delete'>();
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api<Dashboard>('/creator/onboarding');
      setData(d);
      if (d.creator) setIdentity(await identityApi());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  // Also when coming back from setup or the identity screen.
  useFocusEffect(
    useCallback(() => {
      if (session) void load();
    }, [session, load]),
  );

  if (!loading && !session) return <Redirect href="/sign-in" />;
  if (data?.step === 'fan_account') return <Redirect href="/home" />;

  const name: string = session?.user.user_metadata?.display_name ?? session?.user.email ?? '';
  const hour = new Date().getHours();
  const g = t.common.greeting;
  const hello = hour < 12 ? g.morning : hour < 18 ? g.afternoon : g.evening;

  const status = identity?.status ?? data?.twin?.status ?? 'draft';
  // Photos and voice are optional: not shown as to-do when they aren't allowed.
  const photosOff = Boolean(data?.consents?.decided && !data.consents.likeness);
  const voiceOff = Boolean(data?.consents?.decided && !data.consents.voice);
  const personalityReady = identity?.systems.personality.state === 'ready';
  const accepted = (data?.photos ?? []).filter((p) => p.status === 'accepted').length;
  const checklist: { key: keyof typeof D.checklist; done: boolean; detail?: string }[] = [
    { key: 'face', done: data?.creator?.verificationStatus === 'verified' },
    { key: 'consent', done: Boolean(data?.consents?.decided) },
    ...(photosOff ? [] : [{ key: 'photos' as const, done: accepted >= MIN_TRAINING_PHOTOS, detail: fmt(D.photosCount, { n: accepted, min: MIN_TRAINING_PHOTOS }) }]),
    ...(voiceOff ? [] : [{ key: 'voice' as const, done: Boolean(data?.voice?.livePhraseOk && (data?.voice?.scriptSeconds ?? 0) >= VOICE_SCRIPT_MIN_SECONDS) }]),
    { key: 'personality', done: personalityReady },
    { key: 'publish', done: status === 'live', detail: D.publishNote },
  ];
  const core = checklist.filter((c) => c.key !== 'personality' && c.key !== 'publish');
  const coreDone = core.filter((c) => c.done).length;
  const setupDone = data?.step === 'done';
  const nextItem = core.find((c) => !c.done);
  const statusLabel = t.dashboard.status[status as keyof typeof t.dashboard.status] ?? status;

  const goSetup = () => router.push('/creator-setup');
  const goIdentity = () => router.push('/creator-identity');
  async function setPaused(paused: boolean) {
    setIdentity(await identityApi('/pause', 'POST', { paused }));
  }
  // Taking storage back removes the AI, all materials and everything made from them.
  async function deleteAi() {
    await api('/me/consents', { method: 'POST', body: JSON.stringify({ type: 'training_storage', version: CONSENT_VERSIONS.training_storage, granted: false }) });
    await load();
  }
  const controls = [
    ...(status === 'live' ? [{ icon: 'pause-circle-outline' as IconName, title: D.pause, body: D.pauseBody, danger: false, ask: 'pause' as const }] : []),
    ...(status === 'paused' && !identity?.onHold && personalityReady ? [{ icon: 'play-circle-outline' as IconName, title: t.identity.resume, body: t.identity.resumeBody, danger: false, ask: 'resume' as const }] : []),
    ...(identity?.permissions.training_storage.granted ? [{ icon: 'trash-outline' as IconName, title: D.deleteAi, body: D.deleteBody, danger: true, ask: 'delete' as const }] : []),
  ];
  const statValues = [String(data?.stats?.fans ?? 0), '0', '0', '—'];

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView
          contentContainerStyle={[s.scroll, { paddingBottom: 40 + insets.bottom }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }>
          {/* header */}
          <View style={s.header}>
            <View style={{ flex: 1 }}>
              <Text style={s.hello}>{hello} 👋</Text>
              <Text style={[s.name, headline(lang)]} numberOfLines={1}>
                {name}
              </Text>
              {data?.creator?.handle && <Text style={s.handle}>@{data.creator.handle}</Text>}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={D.settings} onPress={() => setSettingsOpen(true)} style={s.iconBtn}>
              <Ionicons name="settings-outline" size={21} color={colors.ink} />
            </Pressable>
          </View>

          {failed && (
            <Pressable onPress={load} style={s.errorBox}>
              <Text style={s.errorText}>{t.auth.errors.network}</Text>
            </Pressable>
          )}

          {/* AI status card */}
          <View style={s.aiCard}>
            <LinearGradient
              colors={['rgba(255,95,69,0.55)', 'rgba(255,181,71,0)']}
              start={{ x: 1, y: 0 }}
              end={{ x: 0.3, y: 0.9 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={s.aiTop}>
              <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.aiAvatar}>
                <Text style={s.aiAvatarText}>{name.charAt(0).toUpperCase() || '✦'}</Text>
              </LinearGradient>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.aiLabel}>{D.yourAi}</Text>
                <View style={s.statusChip}>
                  <View style={[s.statusDot, { backgroundColor: STATUS_COLOR[status] ?? '#a59cae' }]} />
                  <Text style={s.statusText}>{statusLabel}</Text>
                </View>
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <View style={s.rowBetween}>
                <Text style={s.aiMuted}>{t.dashboard.setupProgress}</Text>
                <Text style={s.aiStrong}>
                  {coreDone}/{core.length}
                </Text>
              </View>
              <View style={s.segments}>
                {core.map((c) => (
                  <View key={c.key} style={[s.segment, c.done && s.segmentDone]} />
                ))}
              </View>
            </View>

            {setupDone ? (
              <Pressable accessibilityRole="button" onPress={goIdentity} style={s.nextBox}>
                <Ionicons name="checkmark-circle" size={20} color={colors.mint} />
                <View style={{ flex: 1 }}>
                  <Text style={s.aiStrong}>{D.setupDone}</Text>
                  <Text style={s.aiMuted}>{personalityReady ? t.identity.title : D.personalityNext}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.white} />
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" onPress={goSetup} style={s.nextBox}>
                <View style={{ flex: 1 }}>
                  <Text style={s.aiKicker}>{D.nextUp}</Text>
                  <Text style={s.aiStrong}>{nextItem ? D.checklist[nextItem.key] : t.onboarding.apply.title}</Text>
                </View>
                <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.continueBtn}>
                  <Text style={s.continueText}>{t.dashboard.continueSetup}</Text>
                  <Ionicons name="arrow-forward" size={15} color={colors.white} />
                </LinearGradient>
              </Pressable>
            )}
          </View>

          {/* stats */}
          <Text style={[s.section, lang === 'ko' && s.sectionKo]}>{D.statsTitle}</Text>
          <View style={s.statsGrid}>
            {t.dashboard.stats.map((st, i) => (
              <View key={st.label} style={s.stat}>
                <View style={s.statIcon}>
                  <Ionicons name={STAT_ICONS[i] ?? 'stats-chart'} size={16} color={colors.coral} />
                </View>
                <Text style={s.statValue}>{statValues[i]}</Text>
                <Text style={s.statLabel} numberOfLines={1}>
                  {st.label}
                </Text>
              </View>
            ))}
          </View>
          <View style={[s.rowCenter, { gap: 6, marginTop: -6 }]}>
            <Ionicons name="lock-closed" size={12} color={colors.inkSoft} />
            <Text style={s.note}>{D.privacyNote}</Text>
          </View>

          <Pressable accessibilityRole="button" onPress={() => router.push('/creator-chats')} style={s.testCard}>
            <View style={s.testIcon}>
              <Ionicons name="chatbubbles" size={20} color={colors.plum} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.checkLabel}>{D.chatsTitle}</Text>
              <Text style={s.checkDetail}>{D.chatsBody}</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color="#c3bacb" />
          </Pressable>

          {/* checklist */}
          <Text style={[s.section, lang === 'ko' && s.sectionKo]}>{D.checklistTitle}</Text>
          <View style={s.group}>
            {checklist.map((c, i) => (
              <View key={c.key}>
                {i > 0 && <View style={s.divider} />}
                <Pressable
                  accessibilityRole="button"
                  disabled={c.done && c.key !== 'personality' && c.key !== 'publish'}
                  onPress={c.key === 'personality' || c.key === 'publish' ? goIdentity : goSetup}
                  style={({ pressed }) => [s.checkRow, pressed && { backgroundColor: '#f6f1ea' }]}>
                  <View style={[s.checkIcon, c.done ? s.checkDone : s.checkTodo]}>
                    <Ionicons
                      name={c.done ? 'checkmark' : 'ellipse-outline'}
                      size={c.done ? 15 : 14}
                      color={c.done ? colors.white : colors.coral}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.checkLabel, c.done && { color: colors.inkSoft }]}>{D.checklist[c.key]}</Text>
                    {c.detail && <Text style={s.checkDetail}>{c.detail}</Text>}
                  </View>
                  {!c.done && <Ionicons name="chevron-forward" size={17} color="#c3bacb" />}
                </Pressable>
              </View>
            ))}
          </View>

          {/* test your AI */}
          <Pressable accessibilityRole="button" onPress={() => (personalityReady ? router.push('/creator-try') : goIdentity())} style={s.testCard}>
            <View style={s.testIcon}>
              <Ionicons name="sparkles" size={20} color={colors.plum} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.checkLabel}>{D.testTitle}</Text>
              <Text style={s.checkDetail}>{D.testBody}</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color="#c3bacb" />
          </Pressable>

          {/* controls */}
          <Text style={[s.section, lang === 'ko' && s.sectionKo]}>{D.controlsTitle}</Text>
          <View style={s.group}>
            {controls.length === 0 && <Text style={[s.note, { padding: 16 }]}>{D.availableLater}</Text>}
            {controls.map((c, i) => (
              <View key={c.title}>
                {i > 0 && <View style={s.divider} />}
                <Pressable accessibilityRole="button" onPress={() => setAsking(c.ask)} style={({ pressed }) => [s.checkRow, pressed && { backgroundColor: '#f6f1ea' }]}>
                  <Ionicons name={c.icon} size={22} color={c.danger ? colors.coral : colors.ink} style={{ width: 26 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={[s.checkLabel, c.danger && { color: colors.coral }]}>{c.title}</Text>
                    <Text style={s.checkDetail}>{c.body}</Text>
                  </View>
                </Pressable>
              </View>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>

      {/* settings sheet */}
      <Modal visible={settingsOpen} transparent animationType="slide" onRequestClose={() => setSettingsOpen(false)}>
        <Pressable style={s.backdrop} onPress={() => setSettingsOpen(false)} accessibilityLabel={t.common.close} />
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={s.handleBar} />
          <Text style={[s.sheetTitle, headline(lang)]}>{D.settings}</Text>
          <View style={[s.group, { alignSelf: 'stretch' }]}>
            <View style={s.checkRow}>
              <Ionicons name="language-outline" size={21} color={colors.inkSoft} style={{ width: 26 }} />
              <Text style={[s.checkLabel, { flex: 1 }]}>{t.language.label}</Text>
              <LanguageSwitcher />
            </View>
          </View>
          <View style={{ alignSelf: 'stretch' }}>
            <GhostButton
              title={t.common.signOut}
              onPress={() => setConfirmSignOut(true)}
            />
          </View>
        </View>
        <SignOutDialog
          visible={confirmSignOut}
          onClose={() => setConfirmSignOut(false)}
          onSignedOut={() => {
            setSettingsOpen(false);
            router.replace('/home');
          }}
        />
      </Modal>
      {asking && (
        <ConfirmDialog
          title={asking === 'pause' ? D.pause : asking === 'resume' ? t.identity.resume : D.deleteAi}
          body={asking === 'pause' ? D.pauseBody : asking === 'resume' ? t.identity.resumeBody : t.identity.revokeBody.training_storage}
          action={asking === 'pause' ? D.pause : asking === 'resume' ? t.identity.resume : D.deleteAi}
          danger={asking === 'delete'}
          onConfirm={() => (asking === 'delete' ? deleteAi() : setPaused(asking === 'pause'))}
          onClose={() => setAsking(undefined)}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 8, gap: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hello: { color: colors.inkSoft, fontSize: 14 },
  name: { fontSize: 28, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 },
  handle: { color: colors.coral, fontSize: 14, fontWeight: '700' },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  errorBox: { backgroundColor: 'rgba(255,95,69,0.1)', borderRadius: 14, padding: 12 },
  errorText: { color: colors.coral, fontSize: 13.5 },
  aiCard: { backgroundColor: colors.ink, borderRadius: 24, padding: 18, gap: 16, overflow: 'hidden' },
  aiTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  aiAvatar: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  aiAvatarText: { color: colors.white, fontSize: 24, fontWeight: '800' },
  aiLabel: { color: colors.white, fontSize: 20, fontWeight: '800' },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { color: colors.white, fontSize: 12.5, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  aiMuted: { color: 'rgba(255,255,255,0.65)', fontSize: 13, lineHeight: 18 },
  aiStrong: { color: colors.white, fontSize: 14.5, fontWeight: '700' },
  aiKicker: { color: 'rgba(255,255,255,0.5)', fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  segments: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.14)' },
  segmentDone: { backgroundColor: colors.mint },
  nextBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 16,
    padding: 14,
  },
  continueBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 9 },
  continueText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  section: { fontSize: 13, fontWeight: '700', color: '#9a90a3', marginLeft: 4, marginBottom: -8 },
  sectionKo: { fontSize: 14 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { width: '48.2%', backgroundColor: colors.white, borderRadius: 18, padding: 14, gap: 4 },
  statIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(255,95,69,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  statValue: { fontSize: 24, fontWeight: '800', color: colors.ink },
  statLabel: { fontSize: 12.5, color: colors.inkSoft },
  note: { fontSize: 12, color: colors.inkSoft },
  group: { backgroundColor: colors.white, borderRadius: 18, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: '#ece5dc', marginLeft: 56 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13, minHeight: 56 },
  checkIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  checkDone: { backgroundColor: colors.mint },
  checkTodo: { backgroundColor: 'rgba(255,95,69,0.1)' },
  checkLabel: { fontSize: 15.5, fontWeight: '600', color: colors.ink },
  checkDetail: { fontSize: 12.5, color: colors.inkSoft, marginTop: 1 },
  testCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, borderRadius: 18, padding: 16 },
  testIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(91,59,140,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(29,22,38,0.45)' },
  sheet: {
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    alignItems: 'center',
    gap: 14,
  },
  handleBar: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: colors.ink, alignSelf: 'flex-start' },
});
