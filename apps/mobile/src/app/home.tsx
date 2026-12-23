import Ionicons from '@expo/vector-icons/Ionicons';
import { fmt } from '@twinme/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type NativeScrollEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { BottomTabs, useTabBarSpace } from '@/lib/bottom-tabs';
import { useGate } from '@/lib/gate';
import { BannerSlider, type BannerSlide } from '@/lib/banner-slider';
import { useI18n } from '@/lib/i18n';
import { LanguageSwitcher } from '@/lib/language-switcher';
import { NO_FILTERS, cleanSearch, useCreatorList } from '@/lib/creator-search';
import { CreatorTile } from '@/lib/creator-tile';
import { FilterSheet } from '@/lib/filter-sheet';
import { useMarks } from '@/lib/marks';
import { fetchOnline, toCreator, type CreatorRow } from '@/lib/preview-creators';
import { PulseDot } from '@/lib/pulse-dot';
import { useSession } from '@/lib/session';
import { colors, headline, sunrise } from '@/lib/theme';
import { StoryCard } from '@/lib/story-card';
import { Glow, SectionHeader } from '@/lib/ui';

type Me = { profile: { display_name: string; role: string; timezone: string }; needsProfile: boolean };
type IconName = keyof typeof Ionicons.glyphMap;

const SLIDE_ART: { icon: IconName; image: number }[] = [
  { icon: 'alarm', image: require('@/assets/images/banners/morning.jpg') },
  { icon: 'chatbubbles', image: require('@/assets/images/banners/chats.jpg') },
  { icon: 'compass', image: require('@/assets/images/banners/discover.jpg') },
];

/**
 * Home: open to everyone after the welcome pages. Guests can look around and search, but every
 * other feature is locked behind sign-in (LockSheet). Signed-in users see "coming soon" for now.
 */
export default function Home() {
  const { session } = useSession();
  const { lang, t } = useI18n();
  const space = useTabBarSpace();
  const { guest, open, overlay } = useGate(space.overlayBottom);
  const marks = useMarks();
  const [me, setMe] = useState<Me | null>(null);
  const { width } = useWindowDimensions();
  const tileWidth = Math.floor((width - 44 - 12) / 2);

  const [online, setOnline] = useState<CreatorRow[]>([]);
  const [text, setText] = useState('');
  const [term, setTerm] = useState(''); // what is searched for: follows `text` after a short pause
  const [filters, setFilters] = useState(NO_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterCount = filters.categories.length + filters.languages.length;
  const finding = term !== '' || filterCount > 0;
  // "Recommended for you" or the search results: auto-loads as the user nears the bottom.
  const { items: recs, next, status, loadMore: loadMoreCreators } = useCreatorList(t, term, filters);

  useEffect(() => {
    const timer = setTimeout(() => setTerm(cleanSearch(text)), 300);
    return () => clearTimeout(timer);
  }, [text]);

  function clearText() {
    setText('');
    setTerm('');
  }

  function clearAll() {
    clearText();
    setFilters(NO_FILTERS);
  }

  useEffect(() => {
    void fetchOnline().then(setOnline, () => {});
  }, []);

  function loadMore() {
    loadMoreCreators();
    if (!online.length) void fetchOnline().then(setOnline, () => {});
  }

  function onScroll({ nativeEvent: e }: { nativeEvent: NativeScrollEvent }) {
    if (status === 'idle' && e.layoutMeasurement.height + e.contentOffset.y >= e.contentSize.height - 600) loadMore();
  }

  useEffect(() => {
    if (!session) return;
    api<Me>('/me').then(
      (m) => {
        if (m?.needsProfile) router.replace('/complete-profile');
        else if (m?.profile?.role === 'creator') router.replace('/creator'); // creators get their own dashboard
        else if (m?.profile) setMe(m); // ignore incomplete replies instead of crashing
      },
      () => {},
    );
  }, [session]);

  const name = guest ? t.home.guest : (me?.profile?.display_name ?? session?.user.user_metadata?.display_name ?? '');
  const hour = new Date().getHours();
  const g = t.common.greeting;
  const hello = hour < 12 ? g.morning : hour < 18 ? g.afternoon : g.evening;

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView
          contentContainerStyle={[s.scroll, { paddingBottom: space.contentPad }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onScroll={onScroll}
          scrollEventThrottle={200}>
          {/* header */}
          <View style={s.header}>
            <View style={{ flex: 1 }}>
              <Text style={s.hello}>{hello} 👋</Text>
              <Text style={[s.name, headline(lang)]} numberOfLines={1}>
                {name}
              </Text>
            </View>
            <LanguageSwitcher />
            <Pressable accessibilityRole="button" accessibilityLabel={t.home.tabs.profile} onPress={() => router.replace('/profile')}>
              {guest ? (
                <View style={[s.avatar, s.avatarGuest]}>
                  <Ionicons name="person-outline" size={20} color={colors.ink} />
                </View>
              ) : (
                <LinearGradient colors={sunrise} style={s.avatar}>
                  <Text style={s.avatarText}>{String(name).charAt(0).toUpperCase()}</Text>
                </LinearGradient>
              )}
            </Pressable>
          </View>

          {/* search */}
          <View style={s.search}>
            <Ionicons name="search" size={19} color={colors.inkSoft} />
            <TextInput
              value={text}
              onChangeText={setText}
              onSubmitEditing={() => setTerm(cleanSearch(text))}
              placeholder={t.home.search}
              placeholderTextColor="#a59cae"
              accessibilityLabel={t.home.search}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={60}
              returnKeyType="search"
              style={s.searchInput}
            />
            {text !== '' && (
              <Pressable accessibilityRole="button" accessibilityLabel={t.home.clearSearch} hitSlop={8} onPress={clearText}>
                <Ionicons name="close-circle" size={19} color={colors.inkSoft} />
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={filterCount ? fmt(t.home.filter.open, { n: filterCount }) : t.home.filter.title}
              hitSlop={12}
              onPress={() => {
                Keyboard.dismiss();
                setFilterOpen(true);
              }}>
              <Ionicons name="options-outline" size={21} color={filterCount ? colors.coral : colors.inkSoft} />
              {filterCount > 0 && (
                <View style={s.count} pointerEvents="none">
                  <Text style={s.countText}>{filterCount}</Text>
                </View>
              )}
            </Pressable>
          </View>

          {/* banner slider (makes room for the results while searching) */}
          {!finding && <BannerSlider
            slides={t.home.slides.map((sl, i): BannerSlide => ({
              ...sl,
              cta: guest ? t.home.heroCtaGuest : sl.cta,
              ...(SLIDE_ART[i] ?? SLIDE_ART[0]!),
            }))}
            onPress={(i) => (i === 0 && !guest ? router.push('/morning-call') : open())}
          />}

          {/* online now */}
          {!finding && online.length > 0 && (
            <>
              <SectionHeader title={t.home.online} lead={<PulseDot />} preview />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingHorizontal: 22 }}
                style={{ marginHorizontal: -22 }}>
                {online.map((r) => (
                  <StoryCard key={r.creator_id} creator={toCreator(t, r)} onPress={() => router.push(`/creator/${r.creator_id}`)} />
                ))}
              </ScrollView>
            </>
          )}

          {/* recommended for you, or the results: 2 per row, auto-loads on scroll */}
          <View style={s.listHead}>
            <View style={{ flex: 1 }}>
              <SectionHeader title={finding ? t.home.results : t.home.recommended} />
            </View>
            {finding && (
              <Pressable accessibilityRole="button" hitSlop={10} onPress={clearAll}>
                <Text style={s.clearAll}>{t.home.clearAll}</Text>
              </Pressable>
            )}
          </View>
          <View style={s.recGrid}>
            {recs.map((r) => (
              <CreatorTile
                key={r.creator_id}
                creator={toCreator(t, r)}
                width={tileWidth}
                liked={marks.has('like', r.creator_id!)}
                onPress={() => router.push(`/creator/${r.creator_id}`)}
              />
            ))}
          </View>
          {status === 'loading' && <ActivityIndicator color={colors.coral} style={{ marginVertical: 8 }} />}
          {status === 'failed' && (
            <View style={s.failed}>
              <Text style={s.caughtUp}>{t.home.loadFailed}</Text>
              <Pressable accessibilityRole="button" onPress={loadMore} style={s.retry}>
                <Text style={s.retryText}>{t.chat.retry}</Text>
              </Pressable>
            </View>
          )}
          {status === 'idle' && next === null && finding && !recs.length && (
            <View style={s.none} accessibilityLiveRegion="polite">
              <Text style={s.noneTitle}>{t.home.noResults}</Text>
              <Text style={s.noneBody}>{t.home.noResultsBody}</Text>
            </View>
          )}
          {status === 'idle' && next === null && !(finding && !recs.length) && (
            <Text style={s.caughtUp}>{recs.length ? t.home.caughtUp : t.home.noCreators}</Text>
          )}
        </ScrollView>
      </SafeAreaView>

      <BottomTabs active="home" />
      <FilterSheet visible={filterOpen} value={filters} onApply={setFilters} onClose={() => setFilterOpen(false)} />
      {overlay}
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 22, gap: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hello: { color: colors.inkSoft, fontSize: 14 },
  name: { fontSize: 28, color: colors.ink },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarGuest: { backgroundColor: colors.white },
  avatarText: { color: colors.white, fontSize: 19, fontWeight: '800' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: 16,
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 15, paddingVertical: 14 },
  count: {
    position: 'absolute',
    top: -7,
    right: -8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: colors.white, fontSize: 10, fontWeight: '800' },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  clearAll: { color: colors.coral, fontSize: 14, fontWeight: '700', marginTop: 6 },
  none: { alignItems: 'center', gap: 6, paddingVertical: 40 },
  noneTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  noneBody: { fontSize: 14, color: colors.inkSoft, textAlign: 'center' },

  failed: { alignItems: 'center', gap: 8 },
  retry: { backgroundColor: colors.ink, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 11 },
  retryText: { color: colors.white, fontWeight: '700' },
  recGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  caughtUp: { textAlign: 'center', color: colors.inkSoft, fontSize: 13, fontWeight: '600', marginVertical: 6 },
});
