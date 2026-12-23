import { fmt, getDictionary, type Locale } from '@twinme/shared';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '@/lib/i18n';
import { LanguageSwitcher } from '@/lib/language-switcher';
import { markOnboarded } from '@/lib/onboarding';
import { PREVIEW_ART } from '@/lib/preview-creators';
import { colors, headline, sunrise } from '@/lib/theme';
import { Button, Glow, Logo } from '@/lib/ui';

const SLIDE_ART = [CreatorsArt, ChatArt, WakeArt];

export default function Welcome() {
  const { lang, t } = useI18n();
  const slides = t.welcome.slides.map((sl, i) => ({ ...sl, key: String(i), Art: SLIDE_ART[i] ?? CreatorsArt }));
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<(typeof slides)[number]>>(null);
  const [index, setIndex] = useState(0);
  const last = index === slides.length - 1;

  async function finish(to: '/home' | '/sign-in') {
    await markOnboarded();
    router.replace(to);
  }

  function next() {
    if (last) return finish('/home');
    list.current?.scrollToIndex({ index: index + 1, animated: true });
    setIndex(index + 1);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }}>
        <View style={s.top}>
          <Logo />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <LanguageSwitcher />
            {!last && (
              <Pressable accessibilityRole="button" onPress={() => finish('/home')} hitSlop={12}>
                <Text style={s.skip}>{t.common.skip}</Text>
              </Pressable>
            )}
          </View>
        </View>

        <FlatList
          ref={list}
          key={lang}
          data={slides}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.key}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          renderItem={({ item }) => (
            <View style={[s.slide, { width }]}>
              <View style={s.art}>
                <item.Art lang={lang} />
              </View>
              <Text style={[s.title, headline(lang)]}>
                {item.title}
                {'\n'}
                <Text style={[s.accent, headline(lang)]}>{item.accent}</Text>
              </Text>
              <Text style={s.body}>{item.body}</Text>
            </View>
          )}
        />

        <View style={s.bottom}>
          <View style={s.dots} accessibilityLabel={`${index + 1} / ${slides.length}`}>
            {slides.map((sl, i) =>
              i === index ? (
                <LinearGradient key={sl.key} colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.dot, s.dotActive]} />
              ) : (
                <View key={sl.key} style={s.dot} />
              ),
            )}
          </View>
          <Button title={last ? t.common.getStarted : t.common.next} onPress={next} />
          <Pressable accessibilityRole="button" onPress={() => finish('/sign-in')} style={{ paddingVertical: 8 }}>
            <Text style={s.signin}>
              {t.welcome.haveAccount} · <Text style={{ color: colors.coral, fontWeight: '700' }}>{t.common.signIn}</Text>
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

/* ---------- illustrations ---------- */

function Avatar({ size }: { size: number }) {
  return <Image source={PREVIEW_ART[0]!.avatar} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" />;
}

/** Three creator photos, fanned out like cards. */
function CreatorsArt({ lang }: { lang: Locale }) {
  const t = getDictionary(lang);
  return (
    <View style={a.fan3}>
      <Image source={PREVIEW_ART[10]!.cover} style={[a.photo, a.photoLeft]} contentFit="cover" />
      <Image source={PREVIEW_ART[6]!.cover} style={[a.photo, a.photoRight]} contentFit="cover" />
      <Image source={PREVIEW_ART[0]!.cover} style={[a.photo, a.photoMain]} contentFit="cover" />
      <View style={a.chip}>
        <Ionicons name="heart" size={15} color={colors.coral} />
        <Text style={a.chipText}>{t.welcome.following}</Text>
      </View>
    </View>
  );
}

function ChatArt({ lang }: { lang: Locale }) {
  const t = getDictionary(lang);
  const name = t.demo.creator;
  return (
    <View style={a.phoneCard}>
      <View style={a.chatHeader}>
        <Avatar size={38} />
        <View>
          <Text style={a.chatName}>{name}</Text>
        </View>
      </View>
      <View style={{ gap: 8, padding: 14 }}>
        <Text style={[a.bubble, a.fan]}>{t.welcome.chat.fan1}</Text>
        <Text style={[a.bubble, a.twin]}>{t.welcome.chat.twin1}</Text>
        <Text style={[a.bubble, a.fan]}>{t.welcome.chat.fan2}</Text>
      </View>
    </View>
  );
}

function WakeArt({ lang }: { lang: Locale }) {
  const t = getDictionary(lang);
  const name = t.demo.creator;
  return (
    <LinearGradient colors={['#2a2035', colors.ink]} style={a.callCard}>
      <Text style={a.callTime}>07:00</Text>
      <Text style={a.callLabel}>{t.welcome.wake.goodMorning}</Text>
      <View style={{ marginTop: 18 }}>
        <Avatar size={72} />
      </View>
      <Text style={a.callName}>{fmt(t.welcome.wake.twinName, { name })}</Text>
      <Text style={a.callSub}>{t.welcome.wake.incoming}</Text>
      <View style={{ flexDirection: 'row', gap: 28, marginTop: 18 }}>
        <View style={[a.callBtn, { backgroundColor: '#ff5f45' }]}>
          <Text style={a.callBtnText}>✕</Text>
        </View>
        <View style={[a.callBtn, { backgroundColor: colors.mint }]}>
          <Text style={a.callBtnText}>✓</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

/* ---------- styles ---------- */

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 8 },
  skip: { color: colors.inkSoft, fontSize: 15, fontWeight: '600' },
  slide: { paddingHorizontal: 28, justifyContent: 'center' },
  art: { height: 350, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  title: { fontSize: 33, lineHeight: 39, color: colors.ink },
  accent: { color: colors.coral },
  body: { marginTop: 12, fontSize: 16, lineHeight: 24, color: colors.inkSoft },
  bottom: { paddingHorizontal: 24, paddingBottom: 12, gap: 14 },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center', marginBottom: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.line },
  dotActive: { width: 26 },
  signin: { textAlign: 'center', color: colors.inkSoft, fontSize: 14 },
});

const a = StyleSheet.create({
  fan3: { width: 340, height: 330, alignItems: 'center' },
  photo: { position: 'absolute', borderRadius: 24, backgroundColor: colors.sand },
  photoMain: { width: 172, height: 258, top: 24, borderWidth: 4, borderColor: colors.cream },
  photoLeft: { width: 144, height: 216, top: 50, left: 0, transform: [{ rotate: '-8deg' }] },
  photoRight: { width: 144, height: 216, top: 50, right: 0, transform: [{ rotate: '8deg' }] },
  chip: {
    position: 'absolute',
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.white,
    borderRadius: 99,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  chipText: { fontWeight: '600', color: colors.ink },
  phoneCard: {
    width: 280,
    backgroundColor: colors.white,
    borderRadius: 28,
    overflow: 'hidden',
  },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderBottomWidth: 1, borderColor: colors.line },
  chatName: { fontWeight: '700', fontSize: 16, color: colors.ink },
  bubble: { maxWidth: '80%', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 16, fontSize: 14, overflow: 'hidden' },
  fan: { alignSelf: 'flex-end', backgroundColor: colors.ink, color: colors.white, borderBottomRightRadius: 5 },
  twin: { alignSelf: 'flex-start', backgroundColor: colors.sand, color: colors.ink, borderBottomLeftRadius: 5 },
  callCard: { width: 260, borderRadius: 32, paddingVertical: 26, alignItems: 'center' },
  callTime: { color: colors.white, fontSize: 44, fontWeight: '300', letterSpacing: 1 },
  callLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 14 },
  callName: { color: colors.white, fontWeight: '700', fontSize: 18, marginTop: 10 },
  callSub: { color: 'rgba(255,255,255,0.6)', fontSize: 13 },
  callBtn: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  callBtnText: { color: colors.white, fontSize: 22, fontWeight: '700' },
});
