import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, sunrise } from './theme';

export type StoryCreator = {
  name: string;
  tagline: string;
  avatar?: ImageSource | string; // profile picture (creator avatar_url once real creators exist)
  cover?: ImageSource | string; // full-card background (creator cover_url)
  online?: boolean;
};

/** Story-style creator card: full-bleed photo, profile picture top-left, name over a soft scrim. */
export function StoryCard({ creator, onPress }: { creator: StoryCreator; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${creator.name}, ${creator.tagline}`}
      onPress={onPress}
      style={({ pressed }) => [s.card, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <Image source={creator.cover} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      <LinearGradient
        colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.72)']}
        locations={[0, 0.35, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={s.ringWrap}>
        <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.ring}>
          <View style={s.ringInner}>
            <Image source={creator.avatar} style={s.avatar} contentFit="cover" />
          </View>
        </LinearGradient>
        {creator.online && <View style={s.onlineDot} />}
      </View>
      <View style={s.bottom}>
        <Text style={s.name} numberOfLines={1}>
          {creator.name}
        </Text>
        <Text style={s.tagline} numberOfLines={2}>
          {creator.tagline}
        </Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    width: 146,
    height: 220,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.sand,
  },
  ringWrap: { position: 'absolute', top: 10, left: 10 },
  ring: { width: 44, height: 44, borderRadius: 22, padding: 2.5 },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#22c55e',
    borderWidth: 2.5,
    borderColor: colors.white,
  },
  ringInner: { flex: 1, borderRadius: 20, borderWidth: 2, borderColor: colors.white, overflow: 'hidden', backgroundColor: colors.white },
  avatar: { width: '100%', height: '100%' },
  bottom: { position: 'absolute', left: 12, right: 12, bottom: 12, gap: 2 },
  name: { color: colors.white, fontSize: 16.5, fontWeight: '800' },
  tagline: { color: 'rgba(255,255,255,0.85)', fontSize: 12, lineHeight: 16 },
});
