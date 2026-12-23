import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, type ImageSource } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from './i18n';
import { colors } from './theme';

/** `badge`: the required mark on AI-made pictures (spec 12.3). */
export type ViewerImage = { source: ImageSource | string; badge?: string };

/** Full-screen pictures, uncropped. Swipe (or use the arrows in a browser) to go through them. */
/** `onDelete`: shows a delete button for the picture on screen (the fan's own photos). */
export function ImageViewer({ images, start, title, onClose, onDelete }: { images: ViewerImage[]; start: number; title: string; onClose: () => void; onDelete?: (index: number) => void }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(start);
  const list = useRef<FlatList<ViewerImage>>(null);
  const badge = images[index]?.badge;

  function go(to: number) {
    setIndex(to);
    list.current?.scrollToIndex({ index: to, animated: true });
  }

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait']}>
      <StatusBar style="light" />
      <View style={s.screen}>
        <FlatList
          key={width} // a resized window starts again at the same picture
          ref={list}
          data={images}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={index}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(_, i) => String(i)}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          onScroll={Platform.OS === 'web' ? (e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width)) : undefined}
          scrollEventThrottle={50}
          renderItem={({ item }) => <Image source={item.source} style={{ width, height }} contentFit="contain" transition={150} accessibilityLabel={title} />}
        />

        <View style={[s.top, { paddingTop: insets.top + 8 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t.common.close} onPress={onClose} hitSlop={8} style={s.btn}>
            <Ionicons name="close" size={24} color={colors.white} />
          </Pressable>
          <Text accessibilityRole="header" style={s.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={s.count}>{images.length > 1 ? `${index + 1} / ${images.length}` : ''}</Text>
          {onDelete && (
            <Pressable accessibilityRole="button" accessibilityLabel={t.gallery.delete} onPress={() => onDelete(index)} hitSlop={8} style={s.btn}>
              <Ionicons name="trash-outline" size={20} color={colors.white} />
            </Pressable>
          )}
        </View>

        {Platform.OS === 'web' && index > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel={t.creator.previous} onPress={() => go(index - 1)} style={[s.btn, s.arrow, { left: 16 }]}>
            <Ionicons name="chevron-back" size={24} color={colors.white} />
          </Pressable>
        )}
        {Platform.OS === 'web' && index < images.length - 1 && (
          <Pressable accessibilityRole="button" accessibilityLabel={t.creator.next} onPress={() => go(index + 1)} style={[s.btn, s.arrow, { right: 16 }]}>
            <Ionicons name="chevron-forward" size={24} color={colors.white} />
          </Pressable>
        )}

        {badge && (
          <View style={[s.badge, { bottom: Math.max(insets.bottom, 16) + 8 }]} pointerEvents="none">
            <Text style={s.badgeText}>{badge}</Text>
          </View>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  btn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(29,22,38,0.6)', alignItems: 'center', justifyContent: 'center' },
  arrow: { position: 'absolute', top: '50%', marginTop: -21 },
  title: { flex: 1, textAlign: 'center', color: colors.white, fontSize: 16, fontWeight: '700' },
  count: { width: 42, textAlign: 'right', color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600' },
  badge: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(29,22,38,0.75)', borderRadius: 99, paddingHorizontal: 11, paddingVertical: 4 },
  badgeText: { color: colors.white, fontSize: 12, fontWeight: '800' },
});
