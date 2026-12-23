import { SUPPORTED_LOCALES, type Locale } from '@twinme/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from './i18n';
import { colors } from './theme';

const SHORT: Record<Locale, string> = { en: 'EN', ko: '한국어', vi: 'VI' };

export function LanguageSwitcher() {
  const { lang, setLang, t } = useI18n();
  return (
    <View style={s.wrap} accessibilityRole="radiogroup" accessibilityLabel={t.language.label}>
      {SUPPORTED_LOCALES.map((l) => {
        const on = l === lang;
        return (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.language[l]}
            onPress={() => setLang(l)}
            hitSlop={6}
            style={[s.item, on && s.itemOn]}>
            <Text style={[s.text, on && s.textOn]}>{SHORT[l]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 99,
    padding: 2,
  },
  item: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 99 },
  itemOn: { backgroundColor: colors.ink },
  text: { fontSize: 12, fontWeight: '700', color: colors.inkSoft },
  textOn: { color: colors.white },
});
