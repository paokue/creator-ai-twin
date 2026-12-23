import Ionicons from '@expo/vector-icons/Ionicons';
import { SUPPORTED_LOCALES, CONSENT_VERSIONS, CREATOR_CATEGORIES, CREATOR_PERMISSIONS, IDENTITY_SYSTEMS, MATERIAL_KINDS, MIN_OWN_WORDS, fmt, type CreatorPermission, type IdentitySystem, type MaterialKind } from '@twinme/shared';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { Avatar } from '@/lib/avatar';
import { deviceUrl, imageType, uploadFile, type UploadSlot } from '@/lib/creator-setup/upload';
import { useI18n } from '@/lib/i18n';
import { ConfirmDialog, identityApi, useIdentityError, type IdentityState, type Material } from '@/lib/identity';
import { PhotoSourceSheet, pickPhotos, settingsLink, type Source } from '@/lib/pick-photo';
import { useSession } from '@/lib/session';
import { colors, headline } from '@/lib/theme';
import { Button, Field, FieldFrame, Message } from '@/lib/ui';

type Step = { state: IdentityState; set: (s: IdentityState) => void };
const ICONS: Record<IdentitySystem, keyof typeof Ionicons.glyphMap> = { personality: 'chatbubbles', appearance: 'image', voice: 'mic' };
const STATE_COLOR = { none: '#857b8e', processing: '#a86500', ready: '#1d8a60', failed: colors.danger };

/** The creator's digital identity: what they allow, what they add, what was really built from it, and going public. */
export default function CreatorIdentity() {
  const { session, loading } = useSession();
  const { lang, t } = useI18n();
  const T = t.identity;
  const [state, setState] = useState<IdentityState>();
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => identityApi().then((s) => { setState(s); setFailed(false); }, () => setFailed(true)), []);
  useEffect(() => {
    if (session) void load();
  }, [session, load]);

  // Building goes on at the server: look again until it is done.
  const building = IDENTITY_SYSTEMS.some((x) => state?.systems[x].state === 'processing');
  useEffect(() => {
    if (!building) return;
    const timer = setInterval(() => void load(), 4000);
    return () => clearInterval(timer);
  }, [building, load]);

  if (!loading && !session) return <Redirect href="/sign-in" />;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={['top']}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.common.close} onPress={() => (router.canGoBack() ? router.back() : router.replace('/creator'))} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={{ gap: 6 }}>
            <Text accessibilityRole="header" style={[s.title, headline(lang)]}>{T.title}</Text>
            <Text style={s.body}>{T.subtitle}</Text>
          </View>
          {failed && <Message tone="error" text={t.auth.errors.network} />}
          {!state && !failed && <ActivityIndicator color={colors.coral} style={{ marginTop: 60 }} />}
          {state && (
            <>
              <Systems state={state} set={setState} />
              <Materials state={state} set={setState} />
              <Permissions state={state} set={setState} />
              <Profile state={state} set={setState} />
              <Learned state={state} />
              <Publish state={state} set={setState} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Section({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  const { lang } = useI18n();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 3 }}>
        <Text accessibilityRole="header" style={[s.section, headline(lang)]}>{title}</Text>
        {body && <Text style={s.body}>{body}</Text>}
      </View>
      {children}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[s.chip, on && { backgroundColor: colors.ink }]}>
      <Text style={[s.chipText, on && { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

// ---------- the three systems ----------
function Systems({ state, set }: Step) {
  const { lang, t } = useI18n();
  const T = t.identity;
  const say = useIdentityError();
  const [busy, setBusy] = useState<IdentitySystem>();
  const [error, setError] = useState<{ system: IdentitySystem; text: string }>();

  async function build(system: IdentitySystem) {
    setBusy(system);
    setError(undefined);
    try {
      set(await identityApi('/build', 'POST', { system }));
    } catch (e) {
      setError({ system, text: say(e) });
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <Section title={T.systemsTitle}>
      {IDENTITY_SYSTEMS.map((name) => {
        const x = state.systems[name];
        const blocked = !x.allowed ? fmt(T.needsPermission, { list: x.needs.map((p) => T.permissions[p].title).join(', ') })
          : !x.connected ? T.notConnected
          : x.missing.length ? x.missing.map((m) => fmt(T.missing[m as keyof typeof T.missing], { n: MIN_OWN_WORDS })).join('\n')
          : null;
        const problem = error?.system === name ? error.text : x.error ? say(x.error) : null;
        return (
          <View key={name} style={s.card}>
            <View style={s.row}>
              <View style={s.icon}>
                <Ionicons name={ICONS[name]} size={20} color={colors.plum} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.strong}>{T.systems[name].title}</Text>
                <Text style={s.small}>{T.systems[name].body}</Text>
              </View>
              {x.state === 'processing' && <ActivityIndicator size="small" color="#a86500" />}
              <Text style={[s.state, { color: STATE_COLOR[x.state] }]}>{T.state[x.state]}</Text>
            </View>
            {x.state === 'ready' && x.builtAt && <Text style={s.small}>{fmt(T.builtFrom, { n: x.builtFrom, date: new Date(x.builtAt).toLocaleDateString(lang) })}</Text>}
            {x.state === 'ready' && x.changed && <Text style={[s.small, { color: '#a86500' }]}>{T.changed}</Text>}
            {problem && <Text accessibilityLiveRegion="polite" style={[s.small, { color: colors.danger }]}>{problem}</Text>}
            {blocked && x.state !== 'processing' && <Text style={s.small}>{blocked}</Text>}
            <View style={s.buttons}>
              {!blocked && x.state !== 'processing' && (x.state !== 'ready' || x.changed) && (
                <Pressable accessibilityRole="button" accessibilityLabel={`${x.state === 'ready' ? T.rebuild : T.build}: ${T.systems[name].title}`} disabled={Boolean(busy)} onPress={() => void build(name)} style={[s.dark, busy && { opacity: 0.6 }]}>
                  {busy === name && <ActivityIndicator size="small" color={colors.white} />}
                  <Text style={s.darkText}>{x.state === 'ready' ? T.rebuild : T.build}</Text>
                </Pressable>
              )}
              {name === 'personality' && x.state === 'ready' && (
                <Pressable accessibilityRole="button" onPress={() => router.push('/creator-try')} style={s.light}>
                  <Text style={s.lightText}>{T.tryTitle}</Text>
                </Pressable>
              )}
            </View>
          </View>
        );
      })}
    </Section>
  );
}

// ---------- materials ----------
function Materials({ state, set }: Step) {
  const { t } = useI18n();
  const T = t.identity;
  const [editing, setEditing] = useState<Material | 'new'>();
  const [removing, setRemoving] = useState<Material>();
  const allowed = state.permissions.training_storage.granted;
  return (
    <Section title={T.materialsTitle} body={T.materialsBody}>
      <View style={s.list}>
        {state.materials.length === 0 && <Text style={[s.small, { padding: 16 }]}>{allowed ? T.materialsEmpty : fmt(T.needsPermission, { list: T.permissions.training_storage.title })}</Text>}
        {state.materials.map((m, i) => (
          <View key={m.id} style={[s.item, i > 0 && s.line]}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${T.edit}: ${T.materialKinds[m.kind]}`} onPress={() => setEditing(m)} style={{ flex: 1, gap: 2 }}>
              <Text style={s.strong}>{m.title ? `${T.materialKinds[m.kind]} · ${m.title}` : T.materialKinds[m.kind]}</Text>
              <Text style={s.small} numberOfLines={2}>{m.content}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`${T.remove}: ${T.materialKinds[m.kind]}`} onPress={() => setRemoving(m)} hitSlop={8} style={s.trash}>
              <Ionicons name="trash-outline" size={19} color={colors.inkSoft} />
            </Pressable>
          </View>
        ))}
      </View>
      {allowed && (
        <Pressable accessibilityRole="button" accessibilityLabel={`${T.add}: ${T.materialsTitle}`} onPress={() => setEditing('new')} style={[s.light, { alignSelf: 'flex-start' }]}>
          <Ionicons name="add" size={18} color={colors.ink} />
          <Text style={s.lightText}>{T.add}</Text>
        </Pressable>
      )}
      {editing && <MaterialEditor material={editing === 'new' ? undefined : editing} set={set} onClose={() => setEditing(undefined)} />}
      {removing && (
        <ConfirmDialog title={T.remove} body={removing.content.slice(0, 140)} action={T.remove} danger onClose={() => setRemoving(undefined)}
          onConfirm={async () => set(await identityApi(`/materials/${removing.id}`, 'DELETE'))} />
      )}
    </Section>
  );
}

function MaterialEditor({ material, set, onClose }: { material?: Material; set: Step['set']; onClose: () => void }) {
  const { lang, t } = useI18n();
  const T = t.identity;
  const say = useIdentityError();
  const [kind, setKind] = useState<MaterialKind>(material?.kind ?? 'own_words');
  const [title, setTitle] = useState(material?.title ?? '');
  const [content, setContent] = useState(material?.content ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function save() {
    if (!content.trim()) return setError(T.required);
    setBusy(true);
    try {
      set(await (material ? identityApi(`/materials/${material.id}`, 'PATCH', { title, content }) : identityApi('/materials', 'POST', { kind, title, content })));
      onClose();
    } catch (e) {
      setError(say(e));
      setBusy(false);
    }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
            <View style={s.row}>
              <Text accessibilityRole="header" style={[s.section, headline(lang), { flex: 1 }]}>{material ? T.materialKinds[material.kind] : T.materialsTitle}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t.common.close} onPress={onClose} hitSlop={10}>
                <Ionicons name="close" size={24} color={colors.ink} />
              </Pressable>
            </View>
            {!material && (
              <View style={s.chips}>
                {MATERIAL_KINDS.map((k) => <Chip key={k} label={T.materialKinds[k]} on={kind === k} onPress={() => setKind(k)} />)}
              </View>
            )}
            <Text style={s.body}>{fmt(T.materialHints[kind], { n: MIN_OWN_WORDS })}</Text>
            <Field label={T.materialTitle} value={title} onChangeText={setTitle} maxLength={120} autoCapitalize="sentences" />
            <Field label={T.materialContent} required value={content} error={error} multiline maxLength={20000} autoCapitalize="none"
              onChangeText={(v) => { setContent(v); setError(undefined); }} style={{ minHeight: 220, maxHeight: 420, textAlignVertical: 'top' }} />
            <Button title={T.save} busy={busy} onPress={() => void save()} />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

// ---------- permissions ----------
function Permissions({ state, set }: Step) {
  const { lang, t } = useI18n();
  const T = t.identity;
  const [revoking, setRevoking] = useState<CreatorPermission>();
  const [saving, setSaving] = useState<CreatorPermission>();
  const [failed, setFailed] = useState(false);
  const decide = async (type: CreatorPermission, granted: boolean) => {
    await api('/me/consents', { method: 'POST', body: JSON.stringify({ type, version: CONSENT_VERSIONS[type], granted }) });
    set(await identityApi());
  };
  async function allow(type: CreatorPermission) {
    setSaving(type);
    setFailed(false);
    await decide(type, true).catch(() => setFailed(true));
    setSaving(undefined);
  }
  return (
    <Section title={T.permissionsTitle} body={T.permissionsBody}>
      <View style={s.list}>
        {CREATOR_PERMISSIONS.map((x, i) => {
          const p = state.permissions[x];
          return (
            <View key={x} style={[s.item, i > 0 && s.line]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.strong}>{T.permissions[x].title}</Text>
                <Text style={s.small}>{T.permissions[x].body}</Text>
                <Text style={[s.small, { color: p.granted ? '#1d8a60' : '#857b8e' }]}>
                  {p.granted && p.at ? fmt(T.allowedSince, { date: new Date(p.at).toLocaleDateString(lang) }) : T.notAllowed}
                </Text>
              </View>
              <Switch accessibilityLabel={T.permissions[x].title} value={p.granted || saving === x} disabled={Boolean(saving)}
                trackColor={{ true: colors.mint, false: '#d9d0c6' }} thumbColor={colors.white} {...(Platform.OS === 'web' && { activeThumbColor: colors.white })} onValueChange={(v) => (v ? void allow(x) : setRevoking(x))} />
            </View>
          );
        })}
      </View>
      {failed && <Message tone="error" text={T.errors.other} />}
      {revoking && <ConfirmDialog title={T.revokeTitle} body={T.revokeBody[revoking]} action={T.revoke} danger onClose={() => setRevoking(undefined)} onConfirm={() => decide(revoking, false)} />}
    </Section>
  );
}

// ---------- public profile ----------
const split = (v: string) => [...new Set(v.split(/[,，、\n]/).map((x) => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 30);

/** What fans see on the creator's card. The server checks that it shows only this creator. */
function ProfilePicture({ state, set }: Step) {
  const { t } = useI18n();
  const T = t.identity;
  const say = useIdentityError();
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code: string; text: string }>();
  const url = state.profile.avatarUrl;

  async function pick(source: Source) {
    setChoosing(false);
    setError(undefined);
    try {
      const [photo] = await pickPhotos(source, { size: 1440 });
      if (!photo) return;
      setBusy(true);
      await api('/me/avatar', { method: 'POST', body: JSON.stringify(photo) });
      set(await identityApi());
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setError({ code, text: code === 'camera_denied' ? t.photoPicker.cameraDenied : code === 'library_denied' ? t.photoPicker.libraryDenied : say(e) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={s.card}>
      <View style={[s.row, { gap: 16 }]}>
        <Avatar name={state.profile.professionalName} image={url ? deviceUrl(url) : undefined} size={84} />
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={s.strong}>{T.profilePhoto}</Text>
          <Text style={s.small}>{T.profilePhotoHint}</Text>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => setChoosing(true)} style={[s.light, { alignSelf: 'flex-start' }]}>
            {busy && <ActivityIndicator size="small" color={colors.ink} />}
            <Text style={s.lightText}>{url ? t.editProfile.changePhoto : t.editProfile.addPhoto}</Text>
          </Pressable>
        </View>
      </View>
      {error && <Message tone="error" text={error.text} action={settingsLink(error.code, t.photoPicker.openSettings)} />}
      {choosing && <PhotoSourceSheet title={T.profilePhoto} onPick={(x) => void pick(x)} onClose={() => setChoosing(false)} />}
    </View>
  );
}

function Profile({ state, set }: Step) {
  const { t } = useI18n();
  const T = t.identity;
  const p = state.profile;
  const [name, setName] = useState(p.professionalName);
  const [category, setCategory] = useState(p.category);
  const [languages, setLanguages] = useState(p.languages);
  const [approved, setApproved] = useState(p.approvedTopics.join(', '));
  const [avoid, setAvoid] = useState(p.topicsToAvoid.join(', '));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string }>();
  const ready = name.trim() && category && languages.length > 0;

  async function save() {
    setNote(undefined);
    if (!ready) return setNote({ ok: false, text: T.required });
    setBusy(true);
    try {
      set(await identityApi('', 'PATCH', { professionalName: name, category, languages, approvedTopics: split(approved), topicsToAvoid: split(avoid) }));
      setNote({ ok: true, text: T.saved });
    } catch {
      setNote({ ok: false, text: T.errors.other });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section title={T.profileTitle}>
      <ProfilePicture state={state} set={set} />
      <View style={[s.card, { gap: 16 }]}>
        <Field label={T.professionalName} required value={name} onChangeText={setName} maxLength={60} autoCapitalize="words" error={name.trim() ? undefined : T.required} />
        <FieldFrame label={T.category} required>
          <View style={s.chips}>
            {CREATOR_CATEGORIES.map((c) => <Chip key={c} label={T.categories[c]} on={category === c} onPress={() => setCategory(c)} />)}
          </View>
        </FieldFrame>
        <FieldFrame label={T.languages} required>
          <View style={s.chips}>
            {SUPPORTED_LOCALES.map((l) => <Chip key={l} label={t.language[l]} on={languages.includes(l)} onPress={() => setLanguages((now) => (now.includes(l) ? now.filter((x) => x !== l) : [...now, l]))} />)}
          </View>
        </FieldFrame>
        <Field label={T.approvedTopics} value={approved} onChangeText={setApproved} placeholder={T.topicsHint} multiline />
        <Field label={T.topicsToAvoid} value={avoid} onChangeText={setAvoid} placeholder={T.topicsHint} multiline />
        {note && <Message tone={note.ok ? 'ok' : 'error'} text={note.text} />}
        <Button title={T.save} busy={busy} onPress={() => void save()} />
      </View>
    </Section>
  );
}

// ---------- what was learned ----------
function Learned({ state }: { state: IdentityState }) {
  const { t } = useI18n();
  const T = t.identity;
  const L = state.learned;
  if (!L) return null;
  return (
    <Section title={T.learnedTitle} body={T.learnedBody}>
      <View style={[s.card, { gap: 16 }]}>
        <Text style={s.text}>{L.summary}</Text>
        {(['traits', 'style', 'interests', 'facts'] as const).map((k) => L[k].length > 0 && (
          <View key={k} style={{ gap: 5 }}>
            <Text style={s.strong}>{T.learned[k]}</Text>
            {L[k].map((p) => <Text key={p.point} style={s.small}>• {p.point}</Text>)}
          </View>
        ))}
        {L.phrases.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={s.strong}>{T.learned.phrases}</Text>
            {L.phrases.map((p) => <Text key={p} style={s.phrase}>{p}</Text>)}
          </View>
        )}
      </View>
    </Section>
  );
}

// ---------- going public ----------
function Publish({ state, set }: Step) {
  const { t } = useI18n();
  const T = t.identity;
  const say = useIdentityError();
  const [legalName, setLegalName] = useState('');
  const [files, setFiles] = useState<{ id?: string; authorization?: string }>({});
  const [uploading, setUploading] = useState<'id' | 'authorization'>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function pick(document: 'id' | 'authorization') {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    const a = r.canceled ? null : r.assets[0];
    if (!a) return;
    setUploading(document);
    setError(undefined);
    try {
      const contentType = imageType(a.mimeType);
      const slot = await api<UploadSlot>('/creator/verification/id-upload-url', { method: 'POST', body: JSON.stringify({ contentType, document }) });
      await uploadFile(slot, a.uri, contentType);
      setFiles((f) => ({ ...f, [document]: slot.path }));
    } catch {
      setError(T.errors.file_missing);
    } finally {
      setUploading(undefined);
    }
  }
  async function send() {
    if (!state.profile.category) return setError(T.errors.profile_first);
    if (!state.profile.avatarUrl) return setError(T.errors.photo_first);
    if (legalName.trim().length < 2 || !files.id || !files.authorization) return setError(T.required);
    setBusy(true);
    setError(undefined);
    try {
      set(await api<IdentityState>('/creator/publish', { method: 'POST', body: JSON.stringify({ legalName, idDocumentPath: files.id, authorizationPath: files.authorization }) }));
    } catch (e) {
      setError(say(e));
    } finally {
      setBusy(false);
    }
  }

  const done = state.onHold ? T.onHold : state.status === 'live' ? T.publishLive : state.status === 'paused' ? T.publishPaused : state.publish?.status === 'pending' ? T.publishWaiting : null;
  if (done) return <Section title={T.publishTitle}>{state.status === 'live' ? <Message tone="ok" text={done} /> : <Text style={[s.card, s.text]}>{done}</Text>}</Section>;
  if (state.systems.personality.state !== 'ready') return <Section title={T.publishTitle} body={T.publishBody}><Text style={s.small}>{T.tryFirst}</Text></Section>;
  return (
    <Section title={T.publishTitle} body={T.publishBody}>
      <View style={[s.card, { gap: 16 }]}>
        {state.publish?.status === 'rejected' && <Message tone="error" text={fmt(T.publishRejected, { note: state.publish.note ?? '' })} />}
        <Field label={T.legalName} required value={legalName} onChangeText={setLegalName} maxLength={120} autoCapitalize="words" />
        {(['id', 'authorization'] as const).map((d) => (
          <FieldFrame key={d} label={d === 'id' ? T.idDocument : T.authorization} required>
            {d === 'authorization' && <Text style={s.small}>{T.authorizationHint}</Text>}
            <Pressable accessibilityRole="button" accessibilityLabel={`${T.chooseFile}: ${d === 'id' ? T.idDocument : T.authorization}`} disabled={Boolean(uploading)} onPress={() => void pick(d)} style={[s.light, { backgroundColor: colors.sand, alignSelf: 'flex-start' }]}>
              {uploading === d ? <ActivityIndicator size="small" color={colors.ink} /> : <Ionicons name={files[d] ? 'checkmark-circle' : 'document-attach-outline'} size={18} color={files[d] ? '#1d8a60' : colors.ink} />}
              <Text style={s.lightText}>{files[d] ? T.chosen : T.chooseFile}</Text>
            </Pressable>
          </FieldFrame>
        ))}
        {error && <Message tone="error" text={error} />}
        <Button title={T.send} busy={busy} disabled={Boolean(uploading)} onPress={() => void send()} />
      </View>
    </Section>
  );
}

const s = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingVertical: 8 },
  scroll: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 60, gap: 28 },
  title: { fontSize: 28, color: colors.ink },
  section: { fontSize: 20, color: colors.ink },
  body: { fontSize: 14.5, lineHeight: 21, color: colors.inkSoft },
  text: { fontSize: 15, lineHeight: 22, color: colors.ink },
  strong: { fontSize: 15.5, fontWeight: '700', color: colors.ink },
  small: { fontSize: 13.5, lineHeight: 19, color: colors.inkSoft },
  card: { backgroundColor: colors.white, borderRadius: 18, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 13, backgroundColor: 'rgba(91,59,140,0.1)', alignItems: 'center', justifyContent: 'center' },
  state: { fontSize: 13.5, fontWeight: '700' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dark: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.ink, borderRadius: 99, paddingHorizontal: 18, paddingVertical: 11 },
  darkText: { color: colors.white, fontSize: 14.5, fontWeight: '700' },
  light: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: colors.sand, borderRadius: 99, paddingHorizontal: 18, paddingVertical: 11 },
  lightText: { color: colors.ink, fontSize: 14.5, fontWeight: '700' },
  list: { backgroundColor: colors.white, borderRadius: 18, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ece5dc' },
  trash: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: colors.sand, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 9 },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  phrase: { fontSize: 14, lineHeight: 20, color: colors.ink, backgroundColor: colors.cream, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
});
