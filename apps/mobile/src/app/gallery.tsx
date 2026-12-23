import Ionicons from '@expo/vector-icons/Ionicons';
import { INTL_LOCALE, fmt } from '@twinme/shared';
import { Image } from 'expo-image';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError, api } from '@/lib/api';
import { CreatorPhotos } from '@/lib/creator-photos';
import { deviceUrl } from '@/lib/creator-setup/upload';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { ConfirmDialog } from '@/lib/identity';
import { ImageViewer } from '@/lib/image-viewer';
import { PhotoSourceSheet, pickPhotos, settingsLink, type Source } from '@/lib/pick-photo';
import { useSession } from '@/lib/session';
import { colors, headline } from '@/lib/theme';
import { Button, Message } from '@/lib/ui';

type Mine = { id: string; at: string; url: string | null; width: number | null; height: number | null };

/** Photos: the fan's own album, and the photos they got from creators. */
export default function Gallery() {
  const { session, loading } = useSession();
  const { tab: start } = useLocalSearchParams<{ tab?: string }>();
  const { lang, t } = useI18n();
  const G = t.gallery;
  const [tab, setTab] = useState<'mine' | 'creators'>(start === 'creators' ? 'creators' : 'mine');
  if (!loading && !session) return <Redirect href="/sign-in" />;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={['top']}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.chat.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <Text accessibilityRole="header" style={[s.title, headline(lang)]}>{t.media.photos}</Text>
      </View>
      <View style={{ paddingHorizontal: 20 }}>
      <View style={s.tabs} accessibilityRole="tablist">
        {(['mine', 'creators'] as const).map((k) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={[s.tab, tab === k && s.tabOn]}>
            <Text style={[s.tabText, tab === k && { color: colors.ink }]}>{k === 'mine' ? G.mine : G.fromCreators}</Text>
          </Pressable>
        ))}
      </View>
      </View>
      {tab === 'mine' ? <MyPhotos /> : <CreatorPhotos />}
    </SafeAreaView>
  );
}

function MyPhotos() {
  const { session } = useSession();
  const { lang, t } = useI18n();
  const G = t.gallery;
  const { width } = useWindowDimensions();
  const { notify, overlay } = useGate(32);
  const [photos, setPhotos] = useState<Mine[]>();
  const [failed, setFailed] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [progress, setProgress] = useState<{ done: number; of: number }>();
  const [problem, setProblem] = useState('');
  const [problemCode, setProblemCode] = useState('');
  const [viewing, setViewing] = useState<number>();
  const [deleting, setDeleting] = useState<Mine>();

  const load = useCallback(
    () =>
      api<{ photos: Mine[] }>('/me/photos').then(
        (r) => {
          setPhotos(r.photos);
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

  async function add(source: Source) {
    setChoosing(false);
    setProblem('');
    setProblemCode('');
    let picked;
    try {
      picked = await pickPhotos(source, { many: true, size: 1600 });
    } catch (e) {
      const denied = e instanceof Error && e.message.endsWith('_denied');
      setProblem(denied ? (e.message === 'camera_denied' ? t.photoPicker.cameraDenied : t.photoPicker.libraryDenied) : G.errors.other);
      if (denied) setProblemCode(e.message);
      return;
    }
    if (!picked.length) return;
    const refused: string[] = [];
    let other = 0;
    for (const [i, p] of picked.entries()) {
      setProgress({ done: i, of: picked.length });
      try {
        await api('/me/photos', { method: 'POST', body: JSON.stringify(p) });
      } catch (e) {
        const code = e instanceof ApiError ? e.code : '';
        if (code === 'picture_refused') refused.push(code);
        else if (code === 'album_full') {
          setProblem(G.errors.full);
          break;
        } else other++;
      }
    }
    setProgress(undefined);
    await load();
    if (refused.length) setProblem(fmt(refused.length === 1 ? G.errors.refusedOne : G.errors.refused, { n: refused.length }));
    else if (other) setProblem(G.errors.other);
    else notify(picked.length === 1 ? G.added : fmt(G.addedMany, { n: picked.length }));
  }

  const ready = (photos ?? []).filter((p) => p.url);
  const cols = width >= 900 ? 5 : width >= 600 ? 4 : 3;
  const size = Math.floor((Math.min(width, 1000) - 40 - 6 * (cols - 1)) / cols);
  return (
    <>
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.addRow}>
          <Text style={s.lead}>{G.mineBody}</Text>
        </View>
        {problem !== '' && <Message tone="error" text={problem} action={settingsLink(problemCode, t.photoPicker.openSettings)} />}
        {progress && (
          <View style={s.progress}>
            <ActivityIndicator size="small" color={colors.coral} />
            <Text style={s.progressText}>{fmt(G.uploading, { n: progress.done + 1, of: progress.of })}</Text>
          </View>
        )}
        {!photos && !failed && <ActivityIndicator color={colors.coral} style={{ marginTop: 50 }} />}
        {failed && !photos && <Message tone="error" text={t.auth.errors.network} />}
        {photos && (
          <View style={s.grid}>
            <Pressable accessibilityRole="button" accessibilityLabel={G.add} disabled={Boolean(progress)} onPress={() => setChoosing(true)} style={[s.addTile, { width: size, height: size }]}>
              <Ionicons name="add" size={30} color={colors.coral} />
              <Text style={s.addText}>{G.add}</Text>
            </Pressable>
            {ready.map((p, i) => (
              <Pressable key={p.id} accessibilityRole="imagebutton" accessibilityLabel={fmt(G.myPhoto, { n: i + 1 })} onPress={() => setViewing(i)} style={[s.tile, { width: size, height: size }]}>
                <Image source={{ uri: deviceUrl(p.url!), cacheKey: p.id }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
              </Pressable>
            ))}
          </View>
        )}
        {photos?.length === 0 && !progress && (
          <View style={s.empty}>
            <Text style={s.emptyTitle}>{G.mineEmptyTitle}</Text>
            <Text style={s.emptyText}>{G.mineEmptyBody}</Text>
            <View style={{ alignSelf: 'stretch' }}>
              <Button title={G.add} onPress={() => setChoosing(true)} />
            </View>
          </View>
        )}
        {photos && photos.length > 0 && (
          <Text style={s.note}>{photos.length === 1 ? G.countOne : fmt(G.count, { n: photos.length })} · {G.private}</Text>
        )}
      </ScrollView>
      {choosing && <PhotoSourceSheet title={G.add} onPick={(src) => void add(src)} onClose={() => setChoosing(false)} />}
      {viewing !== undefined && ready[viewing] && (
        <ImageViewer
          images={ready.map((p) => ({ source: { uri: deviceUrl(p.url!), cacheKey: p.id } }))}
          start={viewing}
          title={new Date(ready[viewing].at).toLocaleDateString(INTL_LOCALE[lang], { year: 'numeric', month: 'long', day: 'numeric' })}
          onDelete={(i) => setDeleting(ready[i])}
          onClose={() => setViewing(undefined)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={G.deleteTitle}
          body={G.deleteMine}
          action={G.delete}
          danger
          onConfirm={async () => {
            await api(`/me/photos/${deleting.id}`, { method: 'DELETE' });
            setViewing(undefined);
            await load();
            notify(G.deleted);
          }}
          onClose={() => setDeleting(undefined)}
        />
      )}
      {overlay}
    </>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  title: { flex: 1, fontSize: 22, color: colors.ink },
  tabs: { flexDirection: 'row', gap: 4, marginBottom: 10, padding: 4, backgroundColor: colors.sand, borderRadius: 14, width: '100%', maxWidth: 480, alignSelf: 'center' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 11 },
  tabOn: { backgroundColor: colors.white },
  tabText: { fontSize: 14, fontWeight: '700', color: colors.inkSoft },
  body: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 40, gap: 14, width: '100%', maxWidth: 1000, alignSelf: 'center', flexGrow: 1 },
  addRow: { gap: 4 },
  lead: { fontSize: 13.5, lineHeight: 19, color: colors.inkSoft },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 14, padding: 12 },
  progressText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  addTile: { borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', gap: 4 },
  addText: { fontSize: 12.5, fontWeight: '700', color: colors.coral },
  tile: { borderRadius: 14, overflow: 'hidden', backgroundColor: colors.sand },
  empty: { alignItems: 'center', gap: 8, paddingTop: 24, maxWidth: 420, width: '100%', alignSelf: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  emptyText: { fontSize: 14, lineHeight: 20, color: colors.inkSoft, textAlign: 'center', marginBottom: 10 },
  note: { fontSize: 12.5, lineHeight: 18, color: '#857a90', textAlign: 'center' },
});
