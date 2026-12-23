import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { StoryCreator } from './story-card';
import { colors, sunrise } from './theme';

/**
 * "Recommended for you" card: the creator's photo fills the whole card, with the name and
 * tagline over a soft fade at the bottom, and a heart at the top right (filled once the fan liked them).
 * Flat (no border or drop shadow).
 */
export function CreatorTile({ creator, width, liked, onPress }: { creator: StoryCreator; liked?: boolean; width: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${creator.name}, ${creator.tagline}`}
      onPress={onPress}
      style={({ pressed }) => [
        s.card,
        { width, height: Math.round(width * 1.5), transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}>
      {creator.cover ? (
        <Image source={creator.cover} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      ) : (
        <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, s.empty]}>
          <Text style={[s.initial, { fontSize: width * 0.42 }]}>{[...creator.name][0]?.toUpperCase()}</Text>
        </LinearGradient>
      )}
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.15)', 'rgba(0,0,0,0.78)']}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View style={s.heart} pointerEvents="none">
        <Ionicons name={liked ? 'heart' : 'heart-outline'} size={16} color={liked ? colors.coral : colors.white} />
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
  card: { borderRadius: 18, overflow: 'hidden', backgroundColor: colors.sand },
  empty: { alignItems: 'center', justifyContent: 'center', paddingBottom: 30 },
  initial: { fontWeight: '800', color: colors.white },
  heart: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(29,22,38,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: { position: 'absolute', left: 12, right: 12, bottom: 12, gap: 2 },
  name: { fontSize: 16.5, fontWeight: '800', color: colors.white },
  tagline: { fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,0.88)' },
});
