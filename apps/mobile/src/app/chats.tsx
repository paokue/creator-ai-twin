import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomTabs, useTabBarSpace } from '@/lib/bottom-tabs';
import { useGate } from '@/lib/gate';
import { MyChats } from '@/lib/my-chats';
import { useI18n } from '@/lib/i18n';
import { ONLINE_PREVIEW, PREVIEW_ART } from '@/lib/preview-creators';
import { colors, headline, sunrise } from '@/lib/theme';
import { Glow, SectionHeader } from '@/lib/ui';

// Preview conversations: creator pool index, unread count, online.
const PREVIEW_THREADS = [
  { creator: 0, unread: 2, online: true },
  { creator: 1, unread: 1, online: true },
  { creator: 2, unread: 0, online: true },
  { creator: 3, unread: 0, online: false },
  { creator: 4, unread: 0, online: false },
  { creator: 5, unread: 0, online: false },
];

/** Chats: visible to everyone; opening a chat or starting one needs an account. */
export default function Chats() {
  const { lang, t } = useI18n();
  const space = useTabBarSpace();
  const { guest, open, showSignIn, overlay } = useGate(space.overlayBottom);

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView
          contentContainerStyle={[s.scroll, { paddingBottom: space.contentPad }]}
          showsVerticalScrollIndicator={false}>
          {/* header */}
          <View style={s.header}>
            <Text style={[s.title, headline(lang)]}>{t.chats.title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.chats.guestCta}
              onPress={() => (guest ? showSignIn() : router.replace('/home'))}
              style={s.iconBtn}>
              <Ionicons name="create-outline" size={21} color={colors.ink} />
            </Pressable>
          </View>

          {/* search */}
          <Pressable accessibilityRole="search" onPress={open} style={s.search}>
            <Ionicons name="search" size={19} color={colors.inkSoft} />
            <Text style={s.searchText}>{t.chats.search}</Text>
          </Pressable>

          {/* online now strip (sample creators, guests only) */}
          {guest && <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 16, paddingHorizontal: 22 }}
            style={{ marginHorizontal: -22 }}>
            {ONLINE_PREVIEW.map((idx) => {
              const c = t.home.creators[idx]!;
              return (
                <Pressable
                  key={idx}
                  accessibilityRole="button"
                  accessibilityLabel={c.name}
                  onPress={() => router.push(`/chat/${idx}`)}
                  style={s.onlineItem}>
                  <View>
                    <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.ring}>
                      <View style={s.ringInner}>
                        <Image source={PREVIEW_ART[idx]!.avatar} style={s.fill} contentFit="cover" />
                      </View>
                    </LinearGradient>
                    <View style={s.dotLg} />
                  </View>
                  <Text style={s.onlineName} numberOfLines={1}>
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>}

          {/* guest card */}
          {guest && (
            <View style={s.guestCard}>
              <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.guestIcon}>
                <Ionicons name="chatbubbles" size={24} color={colors.white} />
              </LinearGradient>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[s.guestTitle, headline(lang)]}>{t.chats.guestTitle}</Text>
                <Text style={s.guestBody}>{t.chats.guestBody}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={showSignIn}
                  style={{ alignSelf: 'flex-start', marginTop: 6 }}>
                  <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.guestCta}>
                    <Text style={s.guestCtaText}>{t.chats.guestCta}</Text>
                    <Ionicons name="arrow-forward" size={15} color={colors.white} />
                  </LinearGradient>
                </Pressable>
              </View>
            </View>
          )}

          {!guest && <MyChats />}

          {/* sample conversations, guests only: a signed-in fan sees real ones */}
          {guest && <SectionHeader title={t.chats.recent} preview />}
          {guest && <View style={s.list}>
            {PREVIEW_THREADS.map((th, i) => {
              const c = t.home.creators[th.creator]!;
              const p = t.chats.preview[i]!;
              const unread = th.unread > 0;
              return (
                <View key={th.creator}>
                  {i > 0 && <View style={s.divider} />}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${c.name}. ${p.msg}`}
                    onPress={() => router.push(`/chat/${th.creator}`)}
                    style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.sand }]}>
                    <View>
                      <View style={[s.avatar, unread && s.avatarUnread]}>
                        <Image source={PREVIEW_ART[th.creator]!.avatar} style={s.fill} contentFit="cover" />
                      </View>
                      {th.online && <View style={s.dot} />}
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={s.rowTop}>
                        <Text style={s.rowName} numberOfLines={1}>
                          {c.name}
                        </Text>
                        <Text
                          style={[
                            s.time,
                            unread && {
                              color: colors.coral,
                              fontWeight: '700',
                            },
                          ]}>
                          {p.time}
                        </Text>
                      </View>
                      <View style={s.rowTop}>
                        <Text style={[s.msg, unread && s.msgUnread]} numberOfLines={1}>
                          {p.msg}
                        </Text>
                        {unread && (
                          <View style={s.unread}>
                            <Text style={s.unreadText}>{th.unread}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>}
        </ScrollView>
      </SafeAreaView>
      <BottomTabs active="chats" />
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
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  searchText: { flex: 1, color: '#a59cae', fontSize: 15 },
  onlineItem: { alignItems: 'center', gap: 6, width: 64 },
  ring: { width: 62, height: 62, borderRadius: 31, padding: 2.5 },
  ringInner: {
    flex: 1,
    borderRadius: 29,
    borderWidth: 2.5,
    borderColor: colors.cream,
    overflow: 'hidden',
    backgroundColor: colors.white,
  },
  fill: { width: '100%', height: '100%' },
  dotLg: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#22c55e',
    borderWidth: 2.5,
    borderColor: colors.cream,
  },
  onlineName: { fontSize: 12, fontWeight: '600', color: colors.ink },
  guestCard: {
    flexDirection: 'row',
    gap: 14,
    padding: 18,
    borderRadius: 18,
    backgroundColor: colors.white,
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
    color: colors.ink,
  },
  guestBody: { fontSize: 13.5, lineHeight: 19, color: colors.inkSoft },
  guestCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 99,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  guestCtaText: { color: colors.white, fontWeight: '700', fontSize: 13.5 },
  list: { backgroundColor: colors.white, borderRadius: 18, overflow: 'hidden' },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#ece5dc',
    marginLeft: 80,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    overflow: 'hidden',
    backgroundColor: colors.sand,
    borderWidth: 2,
    borderColor: colors.white,
  },
  avatarUnread: { borderColor: colors.coral },
  dot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#22c55e',
    borderWidth: 2,
    borderColor: colors.white,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowName: { flex: 1, fontSize: 15.5, fontWeight: '700', color: colors.ink },
  time: { fontSize: 12, color: '#9a90a3' },
  msg: { flex: 1, fontSize: 13.5, color: colors.inkSoft },
  msgUnread: { color: colors.ink, fontWeight: '600' },
  unread: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { color: colors.white, fontSize: 11, fontWeight: '800' },
});
