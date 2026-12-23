import { CREATOR_CATEGORIES, SUPPORTED_LOCALES } from '@twinme/shared';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NO_FILTERS, type CreatorFilters } from './creator-search';
import { useI18n } from './i18n';
import { colors, headline } from './theme';
import { Button } from './ui';

type Props = { value: CreatorFilters; onApply: (f: CreatorFilters) => void; onClose: () => void };

/** Bottom sheet with the creator filters. Choices apply with "Show creators"; "Reset" applies at once. */
export function FilterSheet({ visible, ...props }: Props & { visible: boolean }) {
  const { t } = useI18n();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={props.onClose} statusBarTranslucent>
      <Pressable style={s.backdrop} onPress={props.onClose} accessibilityRole="button" accessibilityLabel={t.common.close} />
      {/* Mounted anew each time it opens, so it starts from the filters in use. */}
      <Sheet {...props} />
    </Modal>
  );
}

function Sheet({ value, onApply, onClose }: Props) {
  const { lang, t } = useI18n();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(value);
  const flip = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  function apply(filters: CreatorFilters) {
    onApply(filters);
    onClose();
  }

  return (
    <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
      <View style={s.handle} />
      <View style={s.top}>
        <Text accessibilityRole="header" style={[s.title, headline(lang)]}>
          {t.home.filter.title}
        </Text>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => apply(NO_FILTERS)}>
          <Text style={s.reset}>{t.home.filter.reset}</Text>
        </Pressable>
      </View>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
        <Text style={s.label}>{t.identity.category}</Text>
        <View style={s.chips}>
          {CREATOR_CATEGORIES.map((c) => (
            <Chip
              key={c}
              label={t.identity.categories[c]}
              on={draft.categories.includes(c)}
              onPress={() => setDraft({ ...draft, categories: flip(draft.categories, c) })}
            />
          ))}
        </View>
        <Text style={s.label}>{t.home.filter.speaks}</Text>
        <View style={s.chips}>
          {SUPPORTED_LOCALES.map((l) => (
            <Chip
              key={l}
              label={t.language[l]}
              on={draft.languages.includes(l)}
              onPress={() => setDraft({ ...draft, languages: flip(draft.languages, l) })}
            />
          ))}
        </View>
      </ScrollView>
      <Button
        title={t.home.filter.apply}
        onPress={() => apply(draft)}
      />
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={[s.chip, on && { backgroundColor: colors.ink }]}>
      <Text style={[s.chipText, on && { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(29,22,38,0.45)' },
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.cream,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 24,
    paddingTop: 12,
    gap: 16,
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontSize: 24, color: colors.ink },
  reset: { fontSize: 15, fontWeight: '700', color: colors.coral },
  label: { fontSize: 14, fontWeight: '700', color: colors.inkSoft, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: colors.white, borderRadius: 99, paddingHorizontal: 16, paddingVertical: 11 },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
});
