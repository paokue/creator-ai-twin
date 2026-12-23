import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from './i18n';
import { colors, headline } from './theme';

const PERK_ICONS = ['chatbubble-ellipses', 'mic', 'cash'] as const;

/** Home's "become a creator" card, shown to guests only. */
export function CreatorCard({ onPress }: { onPress: () => void }) {
  const { lang, t } = useI18n();
  const C = t.profile.creator;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={C.cta}
      onPress={onPress}
      style={({ pressed }) => [s.card, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}>
      <LinearGradient colors={['#ff5f45', '#ff7a4d', '#ffb547']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[s.blob, { top: -40, right: -30, width: 150, height: 150 }]} />
      <View style={[s.blob, { bottom: -50, right: 60, width: 110, height: 110, opacity: 0.12 }]} />

      <View style={s.badge}>
        <Ionicons name="sparkles" size={13} color={colors.coral} />
        <Text style={s.badgeText}>{C.title}</Text>
      </View>
      <Text style={[s.headline, headline(lang)]}>{C.body}</Text>

      <View style={s.perks}>
          {C.perks.map((perk, i) => (
            <View key={perk} style={s.perk}>
              <Ionicons name={PERK_ICONS[i] ?? 'sparkles'} size={13} color={colors.white} />
              <Text style={s.perkText}>{perk}</Text>
            </View>
          ))}
      </View>

      <View style={s.cta}>
        <Text style={s.ctaText}>{C.cta}</Text>
        <Ionicons name="arrow-forward" size={17} color={colors.coral} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 22, overflow: 'hidden', padding: 18, gap: 12 },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: colors.white, opacity: 0.16 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: colors.white,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeText: { fontSize: 12, fontWeight: '800', color: colors.coral },
  headline: { fontSize: 20, lineHeight: 26, fontWeight: '800', color: colors.white, letterSpacing: -0.3 },
  perks: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  perk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  perkText: { fontSize: 12, lineHeight: 15, fontWeight: '700', color: colors.white },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: colors.white,
    borderRadius: 99,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  ctaText: { fontSize: 14.5, fontWeight: '800', color: colors.coral },
});
