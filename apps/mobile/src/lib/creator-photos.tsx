import Ionicons from '@expo/vector-icons/Ionicons';
import { INTL_LOCALE, CONSENT_VERSIONS, DISCLOSURE, fmt } from '@twinme/shared';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { api } from './api';
import { deviceUrl } from './creator-setup/upload';
import { useGate } from './gate';
import { useI18n } from './i18n';
import { ConfirmDialog } from './identity';
import { ImageViewer } from './image-viewer';
import { creatorLook } from './preview-creators';
import { useSession } from './session';
import { colors } from './theme';
import { Button } from './ui';

type Photo = { id: string; status: string; creatorId: string; at: string; url: string | null };

/** Photos the fan got from creators: by creator, full screen, and theirs to delete. */
export function CreatorPhotos() {
  const { session } = useSession();
  const { lang, t } = useI18n();
  const G = t.gallery;
  const { width } = useWindowDimensions();
  const { notify, overlay } = useGate(32);
  const [photos, setPhotos] = useState<Photo[]>();
  const [failed, setFailed] = useState(false);
  const [hasSelfie, setHasSelfie] = useState(false);
  const [deletingSelfie, setDeletingSelfie] = useState(false);
  const [filter, setFilter] = useState<string>();
  const [viewing, setViewing] = useState<number>();
  const [deleting, setDeleting] = useState<Photo>();

  const load = useCallback(
    () =>
      api<{ photos: Photo[]; hasSelfie: boolean }>('/me/gallery').then(
        (r) => {
          setPhotos(r.photos.filter((p) => p.status === 'ready' || p.status === 'processing'));
          setHasSelfie(r.hasSelfie);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [],
  );
  useFocusEffect(
    useCallback(() => {
      if (session) void load();
    }, [session, load]),
  );

  const name = (id: string) => creatorLook(t, id, '').name;
  const creators = [...new Set((photos ?? []).map((p) => p.creatorId))];
  const shown = (photos ?? []).filter((p) => !filter || p.creatorId === filter);
  const ready = shown.filter((p) => p.status === 'ready' && p.url);
  const cols = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const size = Math.floor((Math.min(width, 1000) - 40 - 10 * (cols - 1)) / cols);
  const locale = INTL_LOCALE[lang];

  return (
    <>
      <ScrollView contentContainerStyle={s.body}>
        {!photos && !failed && <ActivityIndicator color={colors.coral} style={{ marginTop: 60 }} />}
        {failed && !photos && <Text style={s.empty}>{t.auth.errors.network}</Text>}
        {photos?.length === 0 && (
          <View style={s.emptyBox}>
            <View style={s.emptyIcon}>
              <Ionicons name="images" size={34} color={colors.coral} />
            </View>
            <Text style={s.emptyTitle}>{G.emptyTitle}</Text>
            <Text style={s.emptyText}>{G.emptyBody}</Text>
            <View style={{ alignSelf: 'stretch' }}>
              <Button title={G.toChats} onPress={() => router.push('/chats')} />
            </View>
          </View>
        )}

        {creators.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
            {[undefined, ...creators].map((id) => {
              const on = filter === id;
              return (
                <Pressable key={id ?? 'all'} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setFilter(id)} style={[s.chip, on && s.chipOn]}>
                  <Text style={[s.chipText, on && { color: colors.white }]}>{id ? name(id) : G.all}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <View style={s.grid}>
          {shown.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="imagebutton"
              accessibilityLabel={fmt(G.photoOf, { name: name(p.creatorId) })}
              disabled={p.status !== 'ready'}
              onPress={() => setViewing(ready.indexOf(p))}
              style={[s.photo, { width: size, height: Math.round(size * 1.28) }]}>
              {p.status === 'ready' && p.url ? (
                <Image source={{ uri: deviceUrl(p.url), cacheKey: p.id }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
              ) : (
                <View style={s.making}>
                  <ActivityIndicator color={colors.coral} />
                  <Text style={s.makingText}>{t.media.making}</Text>
                </View>
              )}
              {p.status === 'ready' && (
                <View style={s.chip2}>
                  <Text style={s.chipText2}>{DISCLOSURE[lang].imageBadge}</Text>
                </View>
              )}
              <View style={s.caption}>
                <Text style={s.captionName} numberOfLines={1}>{name(p.creatorId)}</Text>
                <Text style={s.captionDate}>{new Date(p.at).toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</Text>
              </View>
            </Pressable>
          ))}
        </View>

        {photos && photos.length > 0 && (
          <Text style={s.note}>{photos.length === 1 ? G.countOne : fmt(G.count, { n: photos.length })} · {G.note}</Text>
        )}
        {hasSelfie && (
          <Pressable accessibilityRole="button" onPress={() => setDeletingSelfie(true)} style={s.selfie}>
            <Ionicons name="person-circle-outline" size={20} color={colors.danger} />
            <Text style={s.selfieText}>{t.media.selfieDelete}</Text>
          </Pressable>
        )}
      </ScrollView>

      {viewing !== undefined && ready[viewing] && (
        <ImageViewer
          images={ready.map((p) => ({ source: { uri: deviceUrl(p.url!), cacheKey: p.id }, badge: DISCLOSURE[lang].imageBadge }))}
          start={viewing}
          title={name(ready[viewing].creatorId)}
          onDelete={(i) => setDeleting(ready[i])}
          onClose={() => setViewing(undefined)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={G.deleteTitle}
          body={G.deleteBody}
          action={G.delete}
          danger
          onConfirm={async () => {
            await api(`/me/gallery/${deleting.id}`, { method: 'DELETE' });
            setViewing(undefined);
            await load();
            notify(G.deleted);
          }}
          onClose={() => setDeleting(undefined)}
        />
      )}
      {deletingSelfie && (
        <ConfirmDialog title={t.media.selfieDelete} body={t.media.selfieDeleteBody} action={t.identity.remove} danger onClose={() => setDeletingSelfie(false)}
          onConfirm={async () => {
            await api('/me/consents', { method: 'POST', body: JSON.stringify({ type: 'fan_likeness', version: CONSENT_VERSIONS.fan_likeness, granted: false }) });
            await load();
          }} />
      )}
      {overlay}
    </>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingBottom: 40, gap: 14, width: '100%', maxWidth: 1000, alignSelf: 'center', flexGrow: 1 },
  empty: { textAlign: 'center', fontSize: 15, color: colors.inkSoft, marginTop: 60 },
  emptyBox: { alignItems: 'center', gap: 8, paddingTop: 70, paddingHorizontal: 12, maxWidth: 420, width: '100%', alignSelf: 'center' },
  emptyIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#ffeae5', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  emptyText: { fontSize: 14, lineHeight: 20, color: colors.inkSoft, textAlign: 'center', marginBottom: 10 },
  chips: { gap: 8 },
  chip: { backgroundColor: colors.white, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { backgroundColor: colors.ink },
  chipText: { fontSize: 13.5, fontWeight: '700', color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photo: { borderRadius: 18, overflow: 'hidden', backgroundColor: colors.sand },
  making: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  makingText: { fontSize: 12.5, color: colors.inkSoft },
  chip2: { position: 'absolute', right: 8, top: 8, backgroundColor: 'rgba(29,22,38,0.7)', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 },
  chipText2: { color: colors.white, fontSize: 11, fontWeight: '800' },
  caption: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: 'rgba(29,22,38,0.45)' },
  captionName: { color: colors.white, fontSize: 13, fontWeight: '700' },
  captionDate: { color: 'rgba(255,255,255,0.85)', fontSize: 11.5 },
  note: { fontSize: 12.5, lineHeight: 18, color: '#857a90', textAlign: 'center' },
  selfie: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.white, borderRadius: 16, paddingVertical: 14 },
  selfieText: { fontSize: 14.5, fontWeight: '700', color: colors.danger },
});
