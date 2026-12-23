import Ionicons from '@expo/vector-icons/Ionicons';
import { DISCLOSURE, fmt, type PhotoOptions } from '@twinme/shared';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from './api';
import { deviceUrl, uploadFile, type UploadSlot } from './creator-setup/upload';
import { useI18n } from './i18n';
import { supabase } from './supabase';
import { colors, headline } from './theme';
import { Button, Field, Message } from './ui';

type Scene = { id: string; slug: string; label: string };

/** A fan picks a scene or describes one, alone or together, and gets an AI photo made with this creator's own trained likeness. */
export function PhotoSheet({ creatorId, name, onClose, onDone }: { creatorId: string; name: string; onClose: () => void; onDone?: () => void }) {
  const { lang, t } = useI18n();
  const M = t.media;
  const insets = useSafeAreaInsets();
  const [scenes, setScenes] = useState<Scene[]>();
  const [options, setOptions] = useState<PhotoOptions>();
  const [picked, setPicked] = useState<string>();
  const [situation, setSituation] = useState('');
  const [together, setTogether] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string>();
  const [error, setError] = useState<string>();

  const say = (e: unknown) => {
    const code = e instanceof ApiError ? e.code : '';
    setError(fmt(M.errors[(code in M.errors ? code : 'other') as keyof typeof M.errors], { name }));
  };
  const loadOptions = useCallback(() => api<PhotoOptions>(`/creators/${creatorId}/photos`).then(setOptions, () => {}), [creatorId]);
  useEffect(() => {
    let on = true;
    supabase.from('scene_catalog').select('id, slug, label').order('slug').then(({ data }) => on && setScenes((data as Scene[] | null) ?? []));
    void loadOptions();
    return () => {
      on = false;
    };
  }, [loadOptions]);

  async function make() {
    setBusy(true);
    setError(undefined);
    try {
      const own = situation.trim();
      const r = await api<{ url: string | null }>(`/creators/${creatorId}/photos`, { method: 'POST', body: JSON.stringify({ ...(own ? { situation: own } : { sceneId: picked }), together }) });
      if (r.url) setPhoto(deviceUrl(r.url));
      onDone?.();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  }

  const needsSelfie = together && options && !options.hasSelfie;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel={t.common.close} />
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <ScrollView contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled">
            <View style={s.top}>
              <Text accessibilityRole="header" style={[s.title, headline(lang)]}>{needsSelfie ? M.selfieTitle : fmt(M.sheetTitle, { name })}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t.common.close} onPress={onClose} hitSlop={10}>
                <Ionicons name="close" size={24} color={colors.ink} />
              </Pressable>
            </View>
            {photo ? (
              <View style={s.frame}>
                <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={fmt(M.sheetTitle, { name })} />
                <View style={s.chip}>
                  <Text style={s.chipText}>{DISCLOSURE[lang].imageBadge}</Text>
                </View>
              </View>
            ) : needsSelfie ? (
              <Selfie onBack={() => setTogether(false)} onDone={loadOptions} error={error} setError={setError} say={say} />
            ) : (
              <>
                <Text style={s.body}>{fmt(M.sheetBody, { name })}</Text>
                {!scenes && <ActivityIndicator color={colors.coral} />}
                <View style={s.scenes}>
                  {scenes?.map((x) => {
                    const on = picked === x.id && !situation.trim();
                    return (
                      <Pressable
                        key={x.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        disabled={busy}
                        onPress={() => { setPicked(x.id); setSituation(''); }}
                        style={[s.scene, on && { backgroundColor: colors.ink }]}>
                        <Text style={[s.sceneText, on && { color: colors.white }]}>{M.scenes[x.slug as keyof typeof M.scenes] ?? x.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {options?.situations && (
                  <Field label={M.situationLabel} value={situation} onChangeText={setSituation} placeholder={M.situationHint} maxLength={300} multiline editable={!busy} autoCapitalize="sentences" />
                )}
                {options?.together && (
                  <View style={s.toggle}>
                    <Text style={s.toggleText}>{M.together}</Text>
                    <Switch accessibilityLabel={M.together} value={together} disabled={busy} onValueChange={(v) => { setTogether(v); setError(undefined); }}
                      trackColor={{ true: colors.mint, false: '#d9d0c6' }} thumbColor={colors.white} {...(Platform.OS === 'web' && { activeThumbColor: colors.white })} />
                  </View>
                )}
                {error && <Message tone="error" text={error} />}
                <Button title={busy ? M.making : M.askPhoto} busy={busy} disabled={!picked && situation.trim().length < 3} onPress={() => void make()} />
                {busy && <Text style={[s.body, { textAlign: 'center' }]}>{M.makingHint}</Text>}
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** The fan's own face, taken now with the front camera (never from the photo library), and only after they agree. */
function Selfie({ onBack, onDone, error, setError, say }: { onBack: () => void; onDone: () => Promise<void>; error?: string; setError: (e?: string) => void; say: (e: unknown) => void }) {
  const { t } = useI18n();
  const M = t.media;
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function take() {
    setError(undefined);
    if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) return setError(M.cameraOff);
    const r = await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.front, mediaTypes: ['images'], quality: 0.9 });
    const shot = r.canceled ? null : r.assets[0];
    if (!shot) return;
    setBusy(true);
    try {
      const slot = await api<UploadSlot>('/me/selfie');
      await uploadFile(slot, shot.uri, 'image/jpeg');
      await api('/me/selfie', { method: 'POST', body: JSON.stringify({ path: slot.path }) });
      await onDone();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Text style={s.body}>{M.selfieBody}</Text>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed(!agreed)} style={s.agree}>
        <Ionicons name={agreed ? 'checkbox' : 'square-outline'} size={24} color={agreed ? colors.coral : colors.inkSoft} />
        <Text style={s.toggleText}>{M.selfieAgree}</Text>
      </Pressable>
      {error && <Message tone="error" text={error} />}
      <Button title={M.selfieTake} busy={busy} disabled={!agreed} onPress={() => void take()} />
      <Pressable accessibilityRole="button" onPress={onBack} style={{ paddingVertical: 8 }}>
        <Text style={[s.body, { textAlign: 'center', fontWeight: '600' }]}>{t.common.cancel}</Text>
      </Pressable>
    </>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, minHeight: 60, backgroundColor: 'rgba(29,22,38,0.45)' },
  sheet: { maxHeight: '88%', backgroundColor: colors.cream, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontSize: 21, color: colors.ink },
  body: { fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  scenes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scene: { backgroundColor: colors.white, borderRadius: 99, paddingHorizontal: 16, paddingVertical: 11 },
  sceneText: { fontSize: 14.5, fontWeight: '600', color: colors.ink },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12 },
  toggleText: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.ink },
  agree: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  frame: { alignSelf: 'center', width: 300, height: 386, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.sand },
  chip: { position: 'absolute', right: 10, top: 10, backgroundColor: 'rgba(29,22,38,0.7)', borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4 },
  chipText: { color: colors.white, fontSize: 12, fontWeight: '800' },
});
