import Ionicons from '@expo/vector-icons/Ionicons';
import { LIVENESS_POSES, type LivenessPose } from '@twinme/shared';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import { colors } from '../theme';
import { Button } from '../ui';

const DIAMETER = 250;
const TICKS = 60;
const PER_POSE = TICKS / LIVENESS_POSES.length;
const POSE_MS = 1600;

export type ScanFrames = Record<LivenessPose, string>;

/**
 * Live face scan, styled like setting up Face ID: a round camera view inside a ring of
 * ticks that fills as the user follows each head-pose prompt (center, left, right, up).
 * One frame is captured per pose. In test mode the poses are timed; with AWS Face Liveness
 * (development build) the movement is detected for real and the frames go to AWS.
 */
export function FaceScanModal({
  visible,
  onClose,
  onDone,
}: {
  visible: boolean;
  onClose: () => void;
  onDone: (frames: ScanFrames) => void;
}) {
  const { t } = useI18n();
  const T = t.onboarding.identity;
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [phase, setPhase] = useState<'ready' | 'scanning' | 'done'>('ready');
  const [poseIndex, setPoseIndex] = useState(0);
  const [lit, setLit] = useState(0);
  const cancelled = useRef(false);

  useEffect(() => {
    if (visible && permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [visible, permission, requestPermission]);

  // Stop any running scan when the modal is hidden.
  useEffect(() => {
    if (!visible) cancelled.current = true;
  }, [visible]);

  function reset() {
    setPhase('ready');
    setPoseIndex(0);
    setLit(0);
  }

  function close() {
    cancelled.current = true;
    reset();
    onClose();
  }

  async function run() {
    cancelled.current = false;
    reset();
    setPhase('scanning');
    const frames: Partial<ScanFrames> = {};
    for (let i = 0; i < LIVENESS_POSES.length; i++) {
      if (cancelled.current) return;
      setPoseIndex(i);
      // Fill this pose's quarter of the ring while the user turns, then capture a frame.
      const start = i * PER_POSE;
      for (let k = 1; k <= PER_POSE; k++) {
        await new Promise((r) => setTimeout(r, POSE_MS / PER_POSE));
        if (cancelled.current) return;
        setLit(start + k);
      }
      const photo = await camera.current?.takePictureAsync({ quality: 0.6, shutterSound: false });
      if (!photo?.uri) return setPhase('ready');
      frames[LIVENESS_POSES[i]!] = photo.uri;
    }
    setPhase('done');
    setTimeout(() => {
      if (cancelled.current) return;
      reset();
      onDone(frames as ScanFrames);
    }, 700);
  }

  const denied = permission && !permission.granted;
  const pose = LIVENESS_POSES[poseIndex]!;
  const prompt = phase === 'done' ? T.complete : phase === 'scanning' ? T.prompts[pose] : T.positionHint;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} presentationStyle="fullScreen">
      <SafeAreaView style={s.screen}>
        <View style={s.top}>
          <Pressable accessibilityRole="button" accessibilityLabel={t.common.close} onPress={close} style={s.close} hitSlop={10}>
            <Ionicons name="close" size={22} color={colors.white} />
          </Pressable>
        </View>

        <View style={s.center}>
          <Text style={s.title}>{T.title}</Text>

          <View style={s.ringWrap} accessibilityLabel={prompt}>
            {/* tick ring */}
            {Array.from({ length: TICKS }, (_, i) => (
              <View
                key={i}
                style={[
                  s.tick,
                  {
                    backgroundColor: i < lit ? (phase === 'done' ? colors.mint : '#7ee2b8') : 'rgba(255,255,255,0.2)',
                    transform: [{ rotate: `${(360 / TICKS) * i}deg` }, { translateY: -(DIAMETER / 2 + 22) }],
                  },
                ]}
              />
            ))}

            {/* round camera */}
            <View style={s.lens}>
              {denied ? (
                <View style={s.lensFallback}>
                  <Ionicons name="camera-outline" size={40} color="rgba(255,255,255,0.6)" />
                </View>
              ) : (
                <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="front" mirror />
              )}
              {phase === 'done' && (
                <View style={s.doneOverlay}>
                  <Ionicons name="checkmark-circle" size={84} color={colors.mint} />
                </View>
              )}
            </View>
          </View>

          <Text style={s.prompt}>{denied ? T.cameraError : prompt}</Text>
          {phase === 'scanning' && (
            <Text style={s.step}>
              {poseIndex + 1} / {LIVENESS_POSES.length}
            </Text>
          )}
        </View>

        <View style={s.bottom}>
          {denied ? (
            <Button title={T.start} onPress={requestPermission} />
          ) : phase === 'ready' ? (
            <>
              <View style={s.tips}>
                {T.tips.map((tip) => (
                  <View key={tip} style={s.tipRow}>
                    <Ionicons name="checkmark" size={14} color="#7ee2b8" />
                    <Text style={s.tipText}>{tip}</Text>
                  </View>
                ))}
              </View>
              <Button title={T.start} onPress={run} />
            </>
          ) : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0f0b14' },
  top: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingTop: 6 },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
  title: { color: colors.white, fontSize: 22, fontWeight: '800' },
  ringWrap: { width: DIAMETER + 70, height: DIAMETER + 70, alignItems: 'center', justifyContent: 'center' },
  tick: { position: 'absolute', width: 3, height: 14, borderRadius: 2 },
  lens: { width: DIAMETER, height: DIAMETER, borderRadius: DIAMETER / 2, overflow: 'hidden', backgroundColor: '#221a2b' },
  lensFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  doneOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15,11,20,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prompt: { color: colors.white, fontSize: 19, fontWeight: '700', textAlign: 'center', paddingHorizontal: 32, minHeight: 50 },
  step: { color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: '700', marginTop: -16 },
  bottom: { paddingHorizontal: 20, paddingBottom: 12, gap: 16, minHeight: 150, justifyContent: 'flex-end' },
  tips: { gap: 8 },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tipText: { color: 'rgba(255,255,255,0.78)', fontSize: 14 },
});
