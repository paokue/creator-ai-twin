import { INTL_LOCALE } from '@twinme/shared';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError, api } from '@/lib/api';
import { deviceUrl } from '@/lib/creator-setup/upload';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { ConfirmDialog } from '@/lib/identity';
import { LanguageSwitcher } from '@/lib/language-switcher';
import { useMe } from '@/lib/me';
import { PhotoSourceSheet, pickPhotos, settingsLink, type Source } from '@/lib/pick-photo';
import { useSession } from '@/lib/session';
import { colors, headline, sunrise } from '@/lib/theme';
import { Button, Field, FieldFrame, Message } from '@/lib/ui';
import { LinearGradient } from 'expo-linear-gradient';

const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The fan's own profile: photo, name, language and time zone. Birthday and email are shown, not changed here. */
export default function EditProfile() {
  const { session, loading } = useSession();
  const { me, refresh } = useMe();
  const { lang, t } = useI18n();
  const E = t.editProfile;
  const { notify, overlay } = useGate(32);
  // Drafts: until something is typed, the saved values are shown.
  const [draftName, setName] = useState<string>();
  const [draftZone, setZone] = useState<string>();
  const name = draftName ?? me?.display_name ?? '';
  const zone = draftZone ?? me?.timezone ?? '';
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoCode, setPhotoCode] = useState('');
  const [removing, setRemoving] = useState(false);
  const [choosing, setChoosing] = useState(false);

  if (!loading && !session) return <Redirect href="/sign-in" />;
  const nameError = tried && !name.trim() ? E.errors.name : undefined;
  const changed = Boolean(me) && (name.trim() !== me!.display_name || zone !== me!.timezone);
  const here = deviceZone();
  const locale = INTL_LOCALE[lang];

  async function pick(source: Source) {
    setChoosing(false);
    setPhotoError('');
    try {
      const [photo] = await pickPhotos(source, { square: true, size: 512 });
      if (!photo) return;
      setPhotoBusy(true);
      await api('/me/avatar', { method: 'POST', body: JSON.stringify(photo) });
      await refresh();
      notify(E.photoSaved);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : e instanceof Error ? e.message : '';
      setPhotoCode(code);
      setPhotoError(
        code === 'picture_refused' ? E.errors.refused : code === 'too_large' ? E.errors.tooLarge
          : code in t.onboarding.photos.reasons ? t.identity.errors[code as keyof typeof t.onboarding.photos.reasons] : code === 'camera_denied' ? t.photoPicker.cameraDenied : code === 'library_denied' ? t.photoPicker.libraryDenied : E.errors.photo,
      );
    } finally {
      setPhotoBusy(false);
    }
  }

  async function save() {
    setTried(true);
    if (!name.trim() || !changed) return;
    setBusy(true);
    setError('');
    try {
      await api('/me', { method: 'PATCH', body: JSON.stringify({ displayName: name.trim(), timezone: zone }) });
      await refresh();
      setName(undefined);
      setZone(undefined);
      notify(E.saved);
    } catch {
      setError(E.errors.save);
    } finally {
      setBusy(false);
    }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={['top', 'bottom']}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.chat.back} onPress={back} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <Text accessibilityRole="header" style={[s.title, headline(lang)]}>{E.title}</Text>
      </View>
      {!me ? (
        <ActivityIndicator color={colors.coral} style={{ marginTop: 60 }} />
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
            {/* photo */}
            <View style={s.photoBlock}>
              <Pressable accessibilityRole="button" accessibilityLabel={E.changePhoto} onPress={() => setChoosing(true)} disabled={photoBusy}>
                {me.avatar_url ? (
                  <Image source={deviceUrl(me.avatar_url)} style={s.photo} contentFit="cover" transition={150} />
                ) : (
                  <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.photo}>
                    <Text style={s.initial}>{[...(name || me.display_name)][0]?.toUpperCase()}</Text>
                  </LinearGradient>
                )}
                <View style={s.camera}>{photoBusy ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="camera" size={17} color={colors.white} />}</View>
              </Pressable>
              <View style={s.photoLinks}>
                <Pressable accessibilityRole="button" onPress={() => setChoosing(true)} disabled={photoBusy} hitSlop={6}>
                  <Text style={s.link}>{me.avatar_url ? E.changePhoto : E.addPhoto}</Text>
                </Pressable>
                {me.avatar_url && (
                  <Pressable accessibilityRole="button" onPress={() => setRemoving(true)} disabled={photoBusy} hitSlop={6}>
                    <Text style={[s.link, { color: colors.danger }]}>{E.removePhoto}</Text>
                  </Pressable>
                )}
              </View>
              <Text style={s.hint}>{E.photoHint}</Text>
              {photoError !== '' && <Message tone="error" text={photoError} action={settingsLink(photoCode, t.photoPicker.openSettings)} />}
            </View>

            <View style={s.card}>
              <Field label={E.name} required value={name} onChangeText={setName} maxLength={50} autoCapitalize="words" error={nameError} />
              <Text style={s.hint}>{E.nameHint}</Text>
            </View>

            <View style={s.card}>
              <Info icon="mail-outline" label={E.email} value={session?.user.email ?? ''} />
              <View style={s.line} />
              <Info
                icon="gift-outline"
                label={E.birthday}
                value={me.date_of_birth ? new Date(`${me.date_of_birth}T00:00:00`).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' }) : '—'}
              />
              <Text style={s.hint}>{E.fixedNote}</Text>
            </View>

            <View style={s.card}>
              <View style={s.rowBetween}>
                <Text style={s.label}>{t.language.label}</Text>
                <LanguageSwitcher />
              </View>
              <View style={s.line} />
              <FieldFrame label={E.timezone}>
                <View style={s.rowBetween}>
                  <Text style={s.value}>{zone.replace(/_/g, ' ')}</Text>
                  {zone !== here && (
                    <Pressable accessibilityRole="button" onPress={() => setZone(here)} style={s.small}>
                      <Text style={s.smallText}>{E.useDevice}</Text>
                    </Pressable>
                  )}
                </View>
              </FieldFrame>
              <Text style={s.hint}>{E.timezoneHint}</Text>
            </View>

            {error !== '' && <Message tone="error" text={error} />}
            <Button title={E.save} busy={busy} disabled={!changed} onPress={() => void save()} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
      {choosing && me && (
        <PhotoSourceSheet
          title={E.photoTitle}
          onPick={(src) => void pick(src)}
          onClose={() => setChoosing(false)}
          extra={me.avatar_url ? { label: E.removePhoto, danger: true, onPress: () => (setChoosing(false), setRemoving(true)) } : undefined}
        />
      )}
      {removing && (
        <ConfirmDialog
          title={E.removeTitle}
          body={E.removeBody}
          action={E.removePhoto}
          danger
          onConfirm={async () => {
            await api('/me/avatar', { method: 'DELETE' });
            await refresh();
          }}
          onClose={() => setRemoving(false)}
        />
      )}
      {overlay}
    </SafeAreaView>
  );
}

function Info({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={s.info}>
      <Ionicons name={icon} size={20} color={colors.inkSoft} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.infoLabel}>{label}</Text>
        <Text style={s.value} numberOfLines={1}>{value}</Text>
      </View>
      <Ionicons name="lock-closed" size={14} color="#b8aec0" />
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 12 },
  title: { flex: 1, fontSize: 22, color: colors.ink },
  body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40, gap: 16, width: '100%', maxWidth: 560, alignSelf: 'center' },
  photoBlock: { alignItems: 'center', gap: 10, paddingVertical: 6 },
  photo: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.sand },
  initial: { color: colors.white, fontSize: 44, fontWeight: '800' },
  camera: { position: 'absolute', right: 2, bottom: 2, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.ink, borderWidth: 3, borderColor: colors.cream, alignItems: 'center', justifyContent: 'center' },
  photoLinks: { flexDirection: 'row', gap: 22 },
  link: { fontSize: 15, fontWeight: '700', color: colors.coral },
  card: { backgroundColor: colors.white, borderRadius: 20, padding: 16, gap: 12 },
  hint: { fontSize: 12.5, lineHeight: 18, color: '#857a90', textAlign: 'center' },
  line: { height: StyleSheet.hairlineWidth, backgroundColor: '#ece5dc' },
  info: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoLabel: { fontSize: 12.5, color: colors.inkSoft },
  value: { fontSize: 15.5, color: colors.ink, flexShrink: 1 },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  small: { backgroundColor: colors.sand, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 },
  smallText: { fontSize: 13, fontWeight: '700', color: colors.ink },
});
