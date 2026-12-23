import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomTabs, useTabBarSpace } from '@/lib/bottom-tabs';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { MyChats } from '@/lib/my-chats';
import { PREVIEW_ART } from '@/lib/preview-creators';
import { colors, headline, sunrise } from '@/lib/theme';
import { Glow, SectionHeader } from '@/lib/ui';

type IconName = keyof typeof Ionicons.glyphMap;
type Kind = 'creators' | 'calls' | 'account';

// Preview notifications, matching `notifs.items` order. Filter index: 1 creators, 2 calls, 3 account.
const PREVIEW: {
  kind: Kind;
  creator?: number;
  icon: IconName;
  tint: string;
  color: string;
  unread: boolean;
  today: boolean;
}[] = [
  {
    kind: 'creators',
    creator: 0,
    icon: 'radio-button-on',
    tint: '#22c55e',
    color: colors.white,
    unread: true,
    today: true,
  },
  {
    kind: 'calls',
    icon: 'alarm',
    tint: 'rgba(255,181,71,0.22)',
    color: '#e09a1a',
    unread: true,
    today: true,
  },
  {
    kind: 'creators',
    creator: 2,
    icon: 'image',
    tint: colors.coral,
    color: colors.white,
    unread: true,
    today: true,
  },
  {
    kind: 'account',
    icon: 'sparkles',
    tint: 'rgba(91,59,140,0.12)',
    color: colors.plum,
    unread: false,
    today: false,
  },
  {
    kind: 'creators',
    creator: 3,
    icon: 'heart',
    tint: colors.coral,
    color: colors.white,
    unread: false,
    today: false,
  },
  {
    kind: 'account',
    icon: 'person-circle',
    tint: 'rgba(47,185,133,0.14)',
    color: colors.mint,
    unread: false,
    today: false,
  },
];
const FILTER_KINDS: (Kind | null)[] = [null, 'creators', 'calls', 'account'];

/** Notifications: visible to everyone; real notifications need an account. */
export default function Notifications() {
  const { lang, t } = useI18n();
  const space = useTabBarSpace();
  const { guest, open, showSignIn, overlay } = useGate(space.overlayBottom);
  const [filter, setFilter] = useState(0);

  const items = PREVIEW.map((p, i) => ({
    ...p,
    ...t.notifs.items[i]!,
    key: i,
  })).filter((n) => FILTER_KINDS[filter] === null || n.kind === FILTER_KINDS[filter]);
  const groups = [
    { label: t.notifs.today, list: items.filter((n) => n.today) },
    { label: t.notifs.earlier, list: items.filter((n) => !n.today) },
  ].filter((g) => g.list.length > 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView
          contentContainerStyle={[s.scroll, { paddingBottom: space.contentPad }]}
          showsVerticalScrollIndicator={false}>
          {/* header */}
          <View style={s.header}>
            <Text style={[s.title, headline(lang)]}>{t.notifs.title}</Text>
            {guest && (
              <Pressable accessibilityRole="button" onPress={open} hitSlop={8}>
                <Text style={s.markAll}>{t.notifs.markAll}</Text>
              </Pressable>
            )}
          </View>

          {/* signed in: real messages. The rest below is sample content for guests. */}
          {!guest && <MyChats title={t.notifs.messages} incoming />}

          {/* filters */}
          {guest && <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 22 }}
            style={{ marginHorizontal: -22 }}>
            {t.notifs.filters.map((label, i) => {
              const on = i === filter;
              return (
                <Pressable
                  key={label}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => setFilter(i)}
                  style={[s.chip, on && s.chipOn]}>
                  <Text style={[s.chipText, on && s.chipTextOn]}>{label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>}

          {/* guest card */}
          {guest && (
            <LinearGradient colors={['#2a2035', colors.ink]} style={s.guestCard}>
              <LinearGradient
                colors={['rgba(255,95,69,0.5)', 'rgba(255,95,69,0)']}
                start={{ x: 1, y: 0 }}
                end={{ x: 0.3, y: 0.8 }}
                style={StyleSheet.absoluteFill}
              />
              <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.guestIcon}>
                <Ionicons name="notifications" size={24} color={colors.white} />
              </LinearGradient>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[s.guestTitle, headline(lang)]}>{t.notifs.guestTitle}</Text>
                <Text style={s.guestBody}>{t.notifs.guestBody}</Text>
                <Pressable accessibilityRole="button" onPress={showSignIn} style={s.guestCta}>
                  <Text style={s.guestCtaText}>{t.notifs.guestCta}</Text>
                  <Ionicons name="arrow-forward" size={15} color={colors.ink} />
                </Pressable>
              </View>
            </LinearGradient>
          )}

          {/* grouped list */}
          {guest && groups.length === 0 && <Text style={s.empty}>{t.notifs.empty}</Text>}
          {guest && groups.map((g) => (
            <View key={g.label} style={{ gap: 10 }}>
              <SectionHeader title={g.label} preview />
              <View style={s.list}>
                {g.list.map((n, i) => (
                  <View key={n.key}>
                    {i > 0 && <View style={s.divider} />}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${n.title}. ${n.body}`}
                      onPress={n.creator !== undefined ? () => router.push(`/creator/${n.creator}`) : open}
                      style={({ pressed }) => [
                        s.row,
                        n.unread && s.rowUnread,
                        pressed && { backgroundColor: colors.sand },
                      ]}>
                      {n.creator !== undefined ? (
                        <View>
                          <View style={s.avatar}>
                            <Image source={PREVIEW_ART[n.creator]!.avatar} style={s.fill} contentFit="cover" />
                          </View>
                          <View style={[s.kindBadge, { backgroundColor: n.tint }]}>
                            <Ionicons name={n.icon} size={10} color={n.color} />
                          </View>
                        </View>
                      ) : (
                        <View style={[s.iconTile, { backgroundColor: n.tint }]}>
                          <Ionicons name={n.icon} size={22} color={n.color} />
                        </View>
                      )}
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[s.rowTitle, n.unread && { fontWeight: '800' }]} numberOfLines={1}>
                          {n.title}
                        </Text>
                        <Text style={s.rowBody} numberOfLines={2}>
                          {n.body}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 6 }}>
                        <Text style={s.time}>{n.time}</Text>
                        {n.unread && <View style={s.unreadDot} />}
                      </View>
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
      <BottomTabs active="notifications" />
      {overlay}
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 22, gap: 18 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.ink,
  },
  markAll: { color: colors.coral, fontWeight: '700', fontSize: 14 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 99,
    backgroundColor: colors.white,
  },
  chipOn: { backgroundColor: colors.ink },
  chipText: { fontSize: 13.5, fontWeight: '600', color: colors.inkSoft },
  chipTextOn: { color: colors.white },
  guestCard: {
    flexDirection: 'row',
    gap: 14,
    padding: 18,
    borderRadius: 18,
    overflow: 'hidden',
  },
  guestIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: colors.white,
  },
  guestBody: {
    fontSize: 13.5,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.75)',
  },
  guestCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.white,
    borderRadius: 99,
    paddingHorizontal: 15,
    paddingVertical: 8,
    marginTop: 6,
  },
  guestCtaText: { color: colors.ink, fontWeight: '800', fontSize: 13 },
  list: { backgroundColor: colors.white, borderRadius: 18, overflow: 'hidden' },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#ece5dc',
    marginLeft: 74,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rowUnread: { backgroundColor: 'rgba(255,95,69,0.05)' },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: colors.sand,
  },
  fill: { width: '100%', height: '100%' },
  kindBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconTile: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  rowBody: { fontSize: 13, lineHeight: 18, color: colors.inkSoft },
  time: { fontSize: 12, color: '#9a90a3' },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.coral,
  },
  empty: { textAlign: 'center', color: colors.inkSoft, marginTop: 30 },
});
