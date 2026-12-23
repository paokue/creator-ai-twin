import Ionicons from '@expo/vector-icons/Ionicons';
import {
  CONSENT_VERSIONS,
  CREATOR_PERMISSIONS,
  type CreatorPermission,
  MAX_TRAINING_PHOTOS,
  MIN_TRAINING_PHOTOS,
  VOICE_SCRIPT_MAX_SECONDS,
  VOICE_SCRIPT_MIN_SECONDS,
  fmt,
  type LivenessPose,
} from '@twinme/shared';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { ApiError, api } from '../api';
import { supabase } from '../supabase';
import { useI18n } from '../i18n';
import { colors } from '../theme';
import { Button, Field, GhostButton, Message } from '../ui';
import { FaceScanModal, type ScanFrames } from './face-scan';
import { audioType, deviceUrl, imageType, uploadFile, type UploadSlot } from './upload';

export type Onboarding = {
  step: 'fan_account' | 'apply' | 'identity' | 'review' | 'rejected' | 'consent' | 'photos' | 'voice' | 'done';
  creator: { id: string; handle: string; verificationStatus: string } | null;
  verification?: { attemptsLeft: number; lastReason: string | null };
  consents?: { likeness: boolean; voice: boolean; decided: boolean };
  permissions?: Record<CreatorPermission, boolean>;
  photos?: { id: string; status: 'pending' | 'accepted' | 'rejected'; reason: string | null; url: string | null }[];
  voice?: { livePhraseOk: boolean; scriptSeconds: number };
};

function Panel({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <View style={s.panel}>
      <Text style={s.title}>{title}</Text>
      <Text style={s.body}>{body}</Text>
      <View style={{ gap: 14, marginTop: 6 }}>{children}</View>
    </View>
  );
}

function SubCard({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <View style={s.sub}>
      <View style={s.subHead}>
        <View style={s.num}>
          <Text style={s.numText}>{n}</Text>
        </View>
        <Text style={s.subTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Done({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name="checkmark-circle" size={18} color={colors.mint} />
      <Text style={{ color: colors.mint, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- 1. profile

export function ApplyStep({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const T = t.onboarding.apply;
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const h = handle.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(h)) return setError(T.invalid);
    setBusy(true);
    setError(null);
    try {
      await api('/creator/apply', { method: 'POST', body: JSON.stringify({ handle: h, bio: bio.trim() || undefined }) });
      onDone();
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'handle_taken' ? T.taken : t.auth.errors.generic);
      setBusy(false);
    }
  }

  return (
    <Panel title={T.title} body={T.body}>
      <Field label={T.handle} placeholder="mina" value={handle} onChangeText={setHandle} autoCorrect={false} />
      <Text style={s.hint}>{T.handleHint}</Text>
      <Field label={T.bio} placeholder={T.bioPh} value={bio} onChangeText={setBio} multiline maxLength={500} autoCapitalize="sentences" style={[s.multiline]} />
      {error && <Message tone="error" text={error} />}
      <Button title={busy ? t.common.busy : T.cta} onPress={submit} disabled={busy} />
    </Panel>
  );
}

// ---------------------------------------------------------------- 2. identity

export function IdentityStep({ state, onDone }: { state: Onboarding; onDone: () => void }) {
  const { t } = useI18n();
  const T = t.onboarding.identity;
  const [scanning, setScanning] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState(state.verification?.attemptsLeft ?? 3);
  const last = state.verification?.lastReason as keyof typeof T.reasons | null;

  async function verify(frames: ScanFrames) {
    setScanning(false);
    setChecking(true);
    setError(null);
    try {
      const session = await api<{ sessionId: string; bucket: string; uploads: { pose: LivenessPose; path: string; token: string }[] }>(
        '/creator/verification/liveness-session',
        { method: 'POST' },
      );
      await Promise.all(
        session.uploads.map((u) => uploadFile({ bucket: session.bucket, path: u.path, token: u.token }, frames[u.pose], 'image/jpeg')),
      );
      const res = await api<{ result: string; reason: keyof typeof T.reasons; attemptsLeft: number }>('/creator/verification/complete', {
        method: 'POST',
        body: JSON.stringify({ sessionId: session.sessionId }),
      });
      setAttemptsLeft(res.attemptsLeft);
      if (res.result === 'passed' || res.result === 'manual_review' || res.reason === 'under_age') return onDone();
      setError(T.reasons[res.reason] ?? t.auth.errors.generic);
    } catch {
      setError(t.onboarding.uploadFailed);
    } finally {
      setChecking(false);
    }
  }

  return (
    <Panel title={T.title} body={T.body}>
      <View style={s.scanHero}>
        <View style={s.scanRing}>
          <Ionicons name="scan-outline" size={58} color={colors.coral} />
        </View>
        {T.tips.map((tip) => (
          <View key={tip} style={[s.row, { alignItems: 'center', gap: 8 }]}>
            <Ionicons name="checkmark-circle" size={16} color={colors.mint} />
            <Text style={[s.small, { color: colors.ink }]}>{tip}</Text>
          </View>
        ))}
      </View>

      {(error || last) && !checking && <Message tone="error" text={error ?? T.reasons[last!] ?? t.auth.errors.generic} />}
      <Button
        title={checking ? T.checking : error || last ? T.retry : T.start}
        onPress={() => setScanning(true)}
        disabled={checking}
      />
      <Text style={[s.small, { textAlign: 'center' }]}>{fmt(T.attemptsLeft, { n: attemptsLeft })}</Text>
      <View style={[s.row, { alignItems: 'flex-start' }]}>
        <Ionicons name="lock-closed" size={13} color={colors.inkSoft} style={{ marginTop: 2 }} />
        <Text style={[s.small, { flex: 1, fontSize: 12 }]}>{T.privacy}</Text>
      </View>

      <FaceScanModal visible={scanning} onClose={() => setScanning(false)} onDone={verify} />
    </Panel>
  );
}

export function NoticeStep({ kind }: { kind: 'review' | 'rejected' | 'fanAccount' }) {
  const { t } = useI18n();
  const T = t.onboarding[kind];
  const icon = kind === 'review' ? 'hourglass-outline' : kind === 'fanAccount' ? 'person-outline' : 'hand-left-outline';

  async function startCreatorAccount() {
    // Fan and creator accounts are separate: sign out, then create a creator account.
    await supabase.auth.signOut();
    router.replace({ pathname: '/sign-up', params: { mode: 'creator' } });
  }

  return (
    <View style={[s.panel, { alignItems: 'center' }]}>
      <View style={s.noticeIcon}>
        <Ionicons name={icon} size={26} color={colors.ink} />
      </View>
      <Text style={[s.title, { textAlign: 'center' }]}>{T.title}</Text>
      <Text style={[s.body, { textAlign: 'center' }]}>{T.body}</Text>
      {kind === 'fanAccount' && (
        <View style={{ alignSelf: 'stretch', marginTop: 10 }}>
          <Button title={t.onboarding.fanAccount.cta} onPress={startCreatorAccount} />
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------- 3. consent

function ConsentRow({ checked, onChange, title, body, required }: { checked: boolean; onChange: (v: boolean) => void; title: string; body: string; required?: boolean }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={[s.consent, checked && { backgroundColor: 'rgba(255,95,69,0.06)' }]}>
      <View style={[s.check, checked && s.checkOn]}>{checked && <Ionicons name="checkmark" size={14} color={colors.white} />}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.ink, fontSize: 15, fontWeight: '700' }}>
          {title}
          {required && <Text style={{ color: colors.danger }}> *</Text>}
        </Text>
        <Text style={[s.small, { fontSize: 13.5, lineHeight: 19 }]}>{body}</Text>
      </View>
    </Pressable>
  );
}

/** Every permission on its own (nothing is ticked in advance). Only keeping the materials is needed to go on. */
export function ConsentStep({ state, onDone }: { state: Onboarding; onDone: () => void }) {
  const { t } = useI18n();
  const T = t.identity;
  const [allowed, setAllowed] = useState<Partial<Record<CreatorPermission, boolean>>>(state.permissions ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!allowed.training_storage) return setError(T.consentRequired);
    setBusy(true);
    try {
      for (const type of CREATOR_PERMISSIONS) {
        await api('/me/consents', { method: 'POST', body: JSON.stringify({ type, version: CONSENT_VERSIONS[type], granted: Boolean(allowed[type]) }) });
      }
      onDone();
    } catch {
      setError(t.auth.errors.generic);
      setBusy(false);
    }
  }

  return (
    <Panel title={T.consentTitle} body={T.consentBody}>
      {CREATOR_PERMISSIONS.map((x) => (
        <ConsentRow
          key={x}
          checked={Boolean(allowed[x])}
          onChange={(v) => setAllowed((now) => ({ ...now, [x]: v }))}
          title={T.permissions[x].title}
          body={T.permissions[x].body}
          required={x === 'training_storage'}
        />
      ))}
      {error && <Message tone="error" text={error} />}
      <Button title={t.common.continue} onPress={submit} busy={busy} />
    </Panel>
  );
}

// ---------------------------------------------------------------- 4. photos

type Local = { key: string; uri: string; status: 'uploading' | 'accepted' | 'rejected'; reason?: string };

export function PhotosStep({ state, onChange, onDone }: { state: Onboarding; onChange: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const T = t.onboarding.photos;
  const { width } = useWindowDimensions();
  const size = Math.floor((width - 40 - 36 - 16) / 3);
  const [local, setLocal] = useState<Local[]>([]);
  const [error, setError] = useState<string | null>(null);
  const server = (state.photos ?? []).filter((p) => p.status !== 'rejected');
  const accepted = server.filter((p) => p.status === 'accepted').length;

  async function uploadOne(a: ImagePicker.ImagePickerAsset) {
    const key = `${Date.now()}-${Math.random()}`;
    const type = imageType(a.mimeType);
    setLocal((l) => [...l, { key, uri: a.uri, status: 'uploading' }]);
    const set = (patch: Partial<Local>) => setLocal((l) => l.map((p) => (p.key === key ? { ...p, ...patch } : p)));
    try {
      const slot = await api<UploadSlot & { assetId: string }>('/creator/assets/upload-url', {
        method: 'POST',
        body: JSON.stringify({ kind: 'photo', contentType: type, fileName: a.fileName ?? undefined }),
      });
      await uploadFile(slot, a.uri, type);
      const res = await api<{ status: 'accepted' | 'rejected'; reason: string }>(`/creator/assets/${slot.assetId}/finalize`, {
        method: 'POST',
        body: '{}',
      });
      set({ status: res.status, reason: res.reason });
    } catch (e) {
      setLocal((l) => l.filter((p) => p.key !== key));
      setError(e instanceof ApiError && e.code === 'photo_limit' ? fmt(T.limit, { max: MAX_TRAINING_PHOTOS }) : t.onboarding.uploadFailed);
    }
  }

  async function add(fromCamera: boolean) {
    setError(null);
    const room = MAX_TRAINING_PHOTOS - server.length;
    if (room <= 0) return setError(fmt(T.limit, { max: MAX_TRAINING_PHOTOS }));
    const perm = fromCamera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setError(fromCamera ? t.onboarding.identity.cameraError : T.libraryError);
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 0.85 });
    if (res.canceled) return;
    const batch = res.assets.slice(0, room);
    for (let i = 0; i < batch.length; i += 3) await Promise.all(batch.slice(i, i + 3).map(uploadOne));
    setLocal((l) => l.filter((p) => p.status === 'rejected'));
    onChange();
  }

  async function remove(id: string) {
    await api(`/creator/assets/${id}`, { method: 'DELETE' }).catch(() => {});
    onChange();
  }

  const reasonText = (r?: string) => (r && r in T.reasons ? T.reasons[r as keyof typeof T.reasons] : '');

  return (
    <Panel title={T.title} body={fmt(T.body, { min: MIN_TRAINING_PHOTOS, max: MAX_TRAINING_PHOTOS })}>
      <View>
        <View style={[s.row, { justifyContent: 'space-between', marginBottom: 8 }]}>
          <Text style={{ fontWeight: '700', color: colors.ink }}>{fmt(T.progress, { n: accepted, min: MIN_TRAINING_PHOTOS })}</Text>
          <Text style={s.small}>
            {accepted}/{MAX_TRAINING_PHOTOS}
          </Text>
        </View>
        <View style={s.track}>
          <View style={[s.fillBar, { width: `${Math.min(100, (accepted / MIN_TRAINING_PHOTOS) * 100)}%` }]} />
        </View>
      </View>

      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Button title={T.add} onPress={() => add(false)} />
        </View>
        <View style={{ flex: 1 }}>
          <GhostButton title={T.take} onPress={() => add(true)} />
        </View>
      </View>

      {error && <Message tone="error" text={error} />}

      <View style={s.grid}>
        {server.map((p) => (
          <Pressable key={p.id} onLongPress={() => remove(p.id)} style={[s.thumb, { width: size, height: size * 1.25 }]}>
            {p.url && <Image source={{ uri: deviceUrl(p.url) }} style={StyleSheet.absoluteFill} contentFit="cover" />}
            <View style={s.okBadge}>
              <Ionicons name="checkmark" size={11} color={colors.white} />
            </View>
          </Pressable>
        ))}
        {local.map((p) => (
          <View key={p.key} style={[s.thumb, { width: size, height: size * 1.25 }]}>
            <Image source={{ uri: p.uri }} style={[StyleSheet.absoluteFill, p.status === 'rejected' && { opacity: 0.35 }]} contentFit="cover" />
            {p.status === 'rejected' ? (
              <Text style={s.rejected} numberOfLines={3}>
                {T.status.rejected} · {reasonText(p.reason)}
              </Text>
            ) : (
              <View style={s.checking}>
                <Text style={s.checkingText}>{T.status.pending}</Text>
              </View>
            )}
          </View>
        ))}
      </View>

      <View style={s.sub}>
        <Text style={s.subTitle}>{T.tipsTitle}</Text>
        {T.tips.map((tip) => (
          <Text key={tip} style={s.small}>
            • {tip}
          </Text>
        ))}
      </View>

      <Button title={T.continue} onPress={onDone} disabled={accepted < MIN_TRAINING_PHOTOS} />
    </Panel>
  );
}

// ---------------------------------------------------------------- 5. voice

/** One recorder (live phrase or script): record, stop, redo, submit. */
function Recorder({
  minSeconds,
  busy,
  onSubmit,
  onError,
}: {
  minSeconds?: number;
  busy: boolean;
  onSubmit: (uri: string, seconds: number) => void;
  onError: () => void;
}) {
  const { t } = useI18n();
  const T = t.onboarding.voice;
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const status = useAudioRecorderState(recorder, 250);
  const [result, setResult] = useState<{ uri: string; seconds: number } | null>(null);
  const live = Math.round(status.durationMillis / 1000);

  async function start() {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) return onError();
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    setResult(null);
    recorder.record();
  }

  async function stop() {
    const seconds = Math.max(1, Math.round(status.durationMillis / 1000));
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (recorder.uri) setResult({ uri: recorder.uri, seconds });
  }

  if (status.isRecording) {
    return (
      <View style={{ gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={stop} style={s.recBtn}>
          <View style={[s.recDot, { opacity: live % 2 ? 0.4 : 1 }]} />
          <Text style={s.recText}>
            {T.stop} · {fmt(T.recording, { s: live })}
          </Text>
        </Pressable>
        {minSeconds !== undefined && <Text style={s.small}>{fmt(T.scriptProgress, { n: live, min: minSeconds })}</Text>}
      </View>
    );
  }

  if (result) {
    const short = minSeconds !== undefined && result.seconds < minSeconds;
    return (
      <View style={{ gap: 10 }}>
        <Text style={s.small}>{fmt(T.recording, { s: result.seconds }).replace('…', '')}</Text>
        {short && <Text style={[s.small, { color: colors.coral }]}>{fmt(T.reasons.too_short, { min: minSeconds })}</Text>}
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <GhostButton title={T.redo} onPress={start} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title={busy ? t.common.busy : T.submit} onPress={() => onSubmit(result.uri, result.seconds)} disabled={busy || short} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <Pressable accessibilityRole="button" onPress={() => start().catch(onError)} style={s.recBtn}>
      <View style={s.recDot} />
      <Text style={s.recText}>{T.record}</Text>
    </Pressable>
  );
}

export function VoiceStep({ state, onDone }: { state: Onboarding; onDone: () => void }) {
  const { lang, t } = useI18n();
  const T = t.onboarding.voice;
  const [liveOk, setLiveOk] = useState(state.voice?.livePhraseOk ?? false);
  const [scriptOk, setScriptOk] = useState((state.voice?.scriptSeconds ?? 0) >= VOICE_SCRIPT_MIN_SECONDS);
  const [phrase, setPhrase] = useState<{ challengeId: string; phrase: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recKey, setRecKey] = useState(0); // remounts the recorder after a rejected try
  const fetched = useRef(false);

  async function newPhrase() {
    setError(null);
    setRecKey((k) => k + 1);
    setPhrase(await api(`/creator/voice/live-phrase?locale=${lang}`));
  }
  useEffect(() => {
    if (!liveOk && !fetched.current) {
      fetched.current = true;
      newPhrase().catch(() => setError(t.auth.errors.generic));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reason = (r: string) =>
    fmt(T.reasons[r as keyof typeof T.reasons] ?? t.auth.errors.generic, { min: VOICE_SCRIPT_MIN_SECONDS, max: VOICE_SCRIPT_MAX_SECONDS });

  async function submit(kind: 'voice_live_phrase' | 'voice_sample', uri: string, seconds: number) {
    setBusy(true);
    setError(null);
    try {
      const type = audioType(uri);
      const slot = await api<UploadSlot & { assetId: string }>('/creator/assets/upload-url', {
        method: 'POST',
        body: JSON.stringify({ kind, contentType: type, challengeId: kind === 'voice_live_phrase' ? phrase?.challengeId : undefined }),
      });
      await uploadFile(slot, uri, type);
      const res = await api<{ status: string; reason: string }>(`/creator/assets/${slot.assetId}/finalize`, {
        method: 'POST',
        body: JSON.stringify({ durationSeconds: seconds }),
      });
      if (res.status === 'accepted') {
        if (kind === 'voice_live_phrase') setLiveOk(true);
        else setScriptOk(true);
      } else {
        setError(reason(res.reason));
        if (kind === 'voice_live_phrase') await newPhrase();
        else setRecKey((k) => k + 1);
      }
    } catch {
      setError(t.onboarding.uploadFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title={T.title} body={T.body}>
      <SubCard n={1} title={T.liveTitle}>
        {liveOk ? (
          <Done text={T.liveOk} />
        ) : (
          <>
            <Text style={s.small}>{T.liveBody}</Text>
            <View style={s.phrase}>
              <Text style={s.phraseText}>“{phrase?.phrase ?? '…'}”</Text>
              <Pressable accessibilityRole="button" onPress={() => newPhrase()} hitSlop={8} style={[s.row, { alignItems: 'center', gap: 4 }]}>
                <Ionicons name="refresh" size={15} color={colors.coral} />
                <Text style={{ color: colors.coral, fontWeight: '700' }}>{T.newPhrase}</Text>
              </Pressable>
            </View>
            <Recorder key={`live-${recKey}`} busy={busy} onSubmit={(u, sec) => submit('voice_live_phrase', u, sec)} onError={() => setError(T.micError)} />
          </>
        )}
      </SubCard>

      <View style={!liveOk && { opacity: 0.45 }} pointerEvents={liveOk ? 'auto' : 'none'}>
        <SubCard n={2} title={T.scriptTitle}>
          {scriptOk ? (
            <Done text={T.scriptOk} />
          ) : (
            <>
              <Text style={s.small}>{fmt(T.scriptBody, { min: VOICE_SCRIPT_MIN_SECONDS, max: VOICE_SCRIPT_MAX_SECONDS })}</Text>
              <View style={s.script}>
                {T.script.map((line, i) => (
                  <View key={i} style={[s.row, { gap: 10 }]}>
                    <Text style={[s.small, { width: 18, textAlign: 'right' }]}>{i + 1}</Text>
                    <Text style={s.scriptLine}>{line}</Text>
                  </View>
                ))}
              </View>
              <Recorder
                key={`script-${recKey}`}
                minSeconds={VOICE_SCRIPT_MIN_SECONDS}
                busy={busy}
                onSubmit={(u, sec) => submit('voice_sample', u, sec)}
                onError={() => setError(T.micError)}
              />
            </>
          )}
        </SubCard>
      </View>

      {error && <Message tone="error" text={error} />}
      <Button title={T.finish} onPress={onDone} disabled={!liveOk || !scriptOk} />
    </Panel>
  );
}

const s = StyleSheet.create({
  panel: { backgroundColor: colors.white, borderRadius: 22, padding: 18, gap: 6 },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink, letterSpacing: -0.3 },
  body: { fontSize: 14.5, lineHeight: 21, color: colors.inkSoft },
  hint: { fontSize: 12.5, color: colors.inkSoft, marginTop: -8 },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  small: { fontSize: 13, lineHeight: 18, color: colors.inkSoft },
  row: { flexDirection: 'row', gap: 10 },
  sub: { backgroundColor: colors.cream, borderRadius: 18, padding: 14, gap: 10 },
  subHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  num: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  numText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  subTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  scanHero: { backgroundColor: colors.cream, borderRadius: 18, padding: 18, gap: 10, alignItems: 'flex-start' },
  scanRing: {
    alignSelf: 'center',
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 3,
    borderColor: 'rgba(255,95,69,0.25)',
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  noticeIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  consent: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.cream },
  check: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#c9bcae',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkOn: { backgroundColor: colors.coral, borderColor: colors.coral },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.sand, overflow: 'hidden' },
  fillBar: { height: '100%', borderRadius: 4, backgroundColor: colors.coral },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { borderRadius: 12, overflow: 'hidden', backgroundColor: colors.sand },
  okBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checking: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(29,22,38,0.35)', alignItems: 'center', justifyContent: 'center' },
  checkingText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  rejected: {
    position: 'absolute',
    left: 4,
    right: 4,
    bottom: 4,
    backgroundColor: colors.coral,
    color: colors.white,
    fontSize: 10,
    fontWeight: '700',
    borderRadius: 8,
    overflow: 'hidden',
    paddingHorizontal: 5,
    paddingVertical: 3,
  },
  phrase: { backgroundColor: colors.white, borderRadius: 16, padding: 14, gap: 10 },
  phraseText: { fontSize: 19, fontWeight: '800', lineHeight: 26, color: colors.ink },
  script: { backgroundColor: colors.white, borderRadius: 16, padding: 14, gap: 8 },
  scriptLine: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.ink },
  recBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.ink,
    borderRadius: 99,
    paddingVertical: 15,
  },
  recDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.coral },
  recText: { color: colors.white, fontSize: 15.5, fontWeight: '800' },
});
