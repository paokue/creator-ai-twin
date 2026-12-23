import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useI18n } from './i18n';
import { colors, headline, sunrise } from './theme';

type IconName = keyof typeof Ionicons.glyphMap;
export type BannerSlide = { kicker: string; title: string; body: string; cta: string; icon: IconName; image: ImageSource | number };

const AUTOPLAY_MS = 4500;

/** Auto-playing, swipeable banner. Pauses while the user is touching it. */
export function BannerSlider({ slides, onPress }: { slides: BannerSlide[]; onPress: (index: number) => void }) {
  const { lang } = useI18n();
  const { width } = useWindowDimensions();
  const slideWidth = width - 44;
  const list = useRef<FlatList<BannerSlide>>(null);
  const [index, setIndex] = useState(0);
  const touching = useRef(false);
  const current = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => {
      if (touching.current || slides.length < 2) return;
      const next = (current.current + 1) % slides.length;
      current.current = next;
      setIndex(next);
      list.current?.scrollToOffset({ offset: next * slideWidth, animated: true });
    }, AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [slides.length, slideWidth]);

  return (
    <View style={[s.frame, { width: slideWidth }]}>
      <FlatList
        ref={list}
        data={slides}
        horizontal
        keyExtractor={(_, i) => String(i)}
        showsHorizontalScrollIndicator={false}
        pagingEnabled
        getItemLayout={(_, i) => ({ length: slideWidth, offset: slideWidth * i, index: i })}
        onScrollBeginDrag={() => (touching.current = true)}
        onScrollEndDrag={() => (touching.current = false)}
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / slideWidth);
          current.current = i;
          setIndex(i);
        }}
        renderItem={({ item, index: i }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.title}. ${item.cta}`}
            onPress={() => onPress(i)}
            style={[s.slide, { width: slideWidth }]}>
            <Image source={item.image} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
            <LinearGradient
              colors={['rgba(29,22,38,0.88)', 'rgba(29,22,38,0.6)', 'rgba(29,22,38,0.05)']}
              locations={[0, 0.5, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={s.content}>
              <View style={s.kicker}>
                <Ionicons name={item.icon} size={13} color={colors.white} />
                <Text style={s.kickerText}>{item.kicker}</Text>
              </View>
              <Text style={[s.title, headline(lang)]} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={s.body} numberOfLines={2}>
                {item.body}
              </Text>
              <View style={s.cta}>
                <Text style={s.ctaText}>{item.cta}</Text>
                <Ionicons name="arrow-forward" size={15} color={colors.ink} />
              </View>
            </View>
          </Pressable>
        )}
      />
      <View style={s.dots} pointerEvents="none">
        {slides.map((_, i) =>
          i === index ? (
            <LinearGradient key={i} colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.dot, s.dotOn]} />
          ) : (
            <View key={i} style={s.dot} />
          ),
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  frame: { height: 186, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.ink },
  slide: { height: 186, overflow: 'hidden', backgroundColor: colors.ink },
  content: { position: 'absolute', left: 18, top: 0, bottom: 0, width: '68%', justifyContent: 'center', gap: 6 },
  kicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  kickerText: { color: colors.white, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.3 },
  title: { fontSize: 20, lineHeight: 24, color: colors.white },
  body: { color: 'rgba(255,255,255,0.8)', fontSize: 12.5, lineHeight: 17 },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.white,
    borderRadius: 99,
    paddingHorizontal: 13,
    paddingVertical: 7,
    marginTop: 3,
  },
  ctaText: { color: colors.ink, fontWeight: '800', fontSize: 12.5 },
  dots: { position: 'absolute', right: 16, bottom: 14, flexDirection: 'row', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)' },
  dotOn: { width: 18 },
});
