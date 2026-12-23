import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

/** Round profile picture, or the first letter of the name when there is none. */
export function Avatar({ name, image, size }: { name: string; image?: ImageSource | string; size: number }) {
  return (
    <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      {image ? (
        <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <Text style={{ fontSize: size * 0.4, fontWeight: '700', color: colors.coral }}>{[...name][0]?.toUpperCase()}</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#ffeae5' },
});
