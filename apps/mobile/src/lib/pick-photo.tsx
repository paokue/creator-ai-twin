import Ionicons from '@expo/vector-icons/Ionicons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from './i18n';
import { colors } from './theme';

export type Picked = { image: string; type: 'image/jpeg'; width: number; height: number };
export type Source = 'camera' | 'library';

/** Opens the camera or the photo library. Throws 'camera_denied' / 'library_denied' when the phone said no. */
export async function pickPhotos(source: Source, opts: { square?: boolean; many?: boolean; size: number }): Promise<Picked[]> {
  const common: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 1,
    ...(opts.square ? { allowsEditing: true, aspect: [1, 1] as [number, number] } : {}),
    ...(opts.many && !opts.square && source === 'library' ? { allowsMultipleSelection: true, selectionLimit: 10 } : {}),
  };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    if (Platform.OS !== 'web' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('camera_denied');
    result = await ImagePicker.launchCameraAsync({ ...common, cameraType: ImagePicker.CameraType.back });
  } else {
    if (Platform.OS !== 'web' && !(await ImagePicker.requestMediaLibraryPermissionsAsync()).granted) throw new Error('library_denied');
    result = await ImagePicker.launchImageLibraryAsync(common);
  }
  if (result.canceled) return [];
  // Smaller copies: quick to send, and nothing more of the original than needed (no location data either).
  return Promise.all(
    result.assets.map(async (a) => {
      const ctx = ImageManipulator.manipulate(a.uri);
      if (Math.max(a.width, a.height) > opts.size || !a.width) ctx.resize(a.width >= a.height ? { width: opts.size } : { height: opts.size });
      const out = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
      return { image: out.base64!, type: 'image/jpeg' as const, width: out.width, height: out.height };
    }),
  );
}

/** "Take photo / Choose from library" sheet. */
export function PhotoSourceSheet({ title, onPick, onClose, extra }: { title: string; onPick: (s: Source) => void; onClose: () => void; extra?: { label: string; danger?: boolean; onPress: () => void } }) {
  const { t } = useI18n();
  const P = t.photoPicker;
  const insets = useSafeAreaInsets();
  const rows: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; danger?: boolean }[] = [
    { icon: 'camera-outline', label: P.camera, onPress: () => onPick('camera') },
    { icon: 'images-outline', label: P.library, onPress: () => onPick('library') },
    ...(extra ? [{ icon: 'trash-outline' as const, ...extra }] : []),
  ];
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel={t.common.cancel} />
      <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 6 }]} accessibilityViewIsModal>
        <View style={s.handle} />
        <Text accessibilityRole="header" style={s.title}>{title}</Text>
        <View style={s.group}>
          {rows.map((r, i) => (
            <Pressable key={r.label} accessibilityRole="button" onPress={r.onPress} style={({ pressed }) => [s.row, i > 0 && s.line, pressed && { backgroundColor: '#f6f1ea' }]}>
              <Ionicons name={r.icon} size={22} color={r.danger ? colors.danger : colors.ink} />
              <Text style={[s.rowText, r.danger && { color: colors.danger }]}>{r.label}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityRole="button" onPress={onClose} style={[s.group, s.cancel]}>
          <Text style={s.cancelText}>{t.common.cancel}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

/** Opens this app's page in the phone's Settings. */
export const openSettings = () => void Linking.openSettings();
/** For a refused permission: a link to the Settings (not in a browser, which has none). */
export function settingsLink(code: string, label: string) {
  return Platform.OS !== 'web' && code.endsWith('_denied') ? { label, onPress: openSettings } : undefined;
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(29,22,38,0.45)' },
  sheet: { backgroundColor: colors.cream, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 10, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#ddd3c7' },
  title: { fontSize: 16, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  group: { backgroundColor: colors.white, borderRadius: 18, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, minHeight: 56 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ece5dc' },
  rowText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  cancel: { alignItems: 'center', justifyContent: 'center', minHeight: 54 },
  cancelText: { fontSize: 16, fontWeight: '700', color: colors.inkSoft },
});
