import Ionicons from '@expo/vector-icons/Ionicons';
import { fmt, type AlarmList, type CallStep } from '@twinme/shared';
import { setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, AppState, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clearReminders, syncReminders } from './alarm-reminders';
import { ApiError } from './api';
import { Avatar } from './avatar';
import { callPlayer, playToEnd, stopPlayer } from './call-audio';
import { CALLS_PREVIEW, callsApi, previewCallStep } from './calls-api';
import { deviceUrl } from './creator-setup/upload';
import { useI18n } from './i18n';
import { creatorLook } from './preview-creators';
import { useSession } from './session';
import { supabase } from './supabase';
import { colors, headline } from './theme';

type Ringing = { id: string; creator_id: string; creator_name: string; avatar_url: string | null; snoozes_left: number };

type PreviewCall = (who: Pick<Ringing, 'creator_id' | 'creator_name' | 'avatar_url'>, onClosed: () => void) => void;
const isSample = (id: string) => id.startsWith('preview-');
const PreviewContext = createContext<PreviewCall>(() => {});
/** Shows how a call looks, without waiting for its time (development only). */
export const usePreviewCall = () => use(PreviewContext);

/** Watches for a morning call that is ringing and puts it on top of whatever is open. */
export function CallsProvider({ children }: { children: ReactNode }) {
  const { session, loading } = useSession();
  const { t } = useI18n();
  const userId = session?.user.id;
  const [call, setCall] = useState<(Ringing & { userId: string }) | null>(null);
  const answered = useRef(false);
  const closed = useRef(new Set<string>());
  const { reminder, reminderBody } = t.calls;

  const load = useCallback(async () => {
    // A call in progress is never replaced or closed from here.
    if (!userId || answered.current) return;
    const { data, error } = await supabase.rpc('my_ringing_call');
    if (error || answered.current) return;
    const next = (data as Ringing[])[0];
    // A real call takes over from a preview; without one the preview stays.
    setCall((now) => (next && !closed.current.has(next.id) ? { ...next, userId } : now && isSample(now.id) ? now : null));
  }, [userId]);

  useEffect(() => {
    if (!userId || CALLS_PREVIEW) return;
    const channel = supabase
      .channel(`calls-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, ({ new: c }) => {
        // After "5 more minutes" the same call rings again.
        if ('status' in c && c.status === 'scheduled') closed.current.delete(c.id);
        void load();
      })
      .subscribe((status) => {
        if (status !== 'CLOSED') void load();
      });
    const app = AppState.addEventListener('change', (st) => st === 'active' && void load());
    return () => {
      app.remove();
      void supabase.removeChannel(channel);
    };
  }, [userId, load]);

  // The phone's reminders follow the account.
  useEffect(() => {
    if (loading || CALLS_PREVIEW) return;
    if (!userId) return void clearReminders();
    callsApi<AlarmList>('/alarms').then((r) => syncReminders(r.alarms, { title: reminder, body: reminderBody }), () => {});
  }, [userId, loading, reminder, reminderBody]);

  const onClosed = useRef<(() => void) | null>(null);
  const preview = useCallback<PreviewCall>(
    (who, done) => {
      if (!userId) return;
      onClosed.current = done;
      // One call at a time: a second tap keeps the one that is already open.
      setCall((now) => (now?.userId === userId ? now : { ...who, id: `preview-${Date.now()}`, snoozes_left: 2, userId }));
    },
    [userId],
  );

  const close = useCallback((id: string) => {
    onClosed.current?.();
    onClosed.current = null;
    closed.current.add(id);
    answered.current = false;
    setCall(null);
    // A real call may have started ringing behind an answered preview.
    if (isSample(id) && !CALLS_PREVIEW) void load();
  }, [load]);

  return (
    <PreviewContext value={preview}>
      {children}
      {call && call.userId === userId && <CallScreen key={call.id} call={call} onAnswer={() => (answered.current = true)} onClose={() => close(call.id)} />}
    </PreviewContext>
  );
}

type Phase = 'ringing' | 'connecting' | 'talking' | 'done' | 'error';

function CallScreen({ call, onAnswer, onClose }: { call: Ringing; onAnswer: () => void; onClose: () => void }) {
  const { lang, t } = useI18n();
  const C = t.calls;
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>('ringing');
  const [caption, setCaption] = useState('');
  const [silent, setSilent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const over = useRef(false);
  const picked = useRef(false);
  const player = useRef<AudioPlayer | null>(null);
  const [pulse] = useState(() => new Animated.Value(0));
  const { name, avatar: picture } = creatorLook(t, call.creator_id, call.creator_name, call.avatar_url);

  const quiet = useCallback(() => {
    Vibration.cancel();
    stopPlayer(player.current);
    player.current = null;
  }, []);

  // Ring until something is decided.
  useEffect(() => {
    if (phase !== 'ringing') return;
    let on = true;
    void (async () => {
      await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      if (!on) return;
      const ring = callPlayer(require('@/assets/sounds/morning-call.wav'));
      ring.loop = true;
      ring.play();
      player.current = ring;
    })();
    if (Platform.OS !== 'web') Vibration.vibrate([0, 700, 900], true);
    return () => {
      on = false;
      quiet();
    };
  }, [phase, quiet]);

  useEffect(() => {
    if (phase !== 'ringing' && phase !== 'talking') return;
    const a = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }));
    a.start();
    return () => {
      a.stop();
      pulse.setValue(0);
    };
  }, [phase, pulse]);

  useEffect(() => {
    over.current = false;
    return () => {
      over.current = true;
      quiet();
    };
  }, [quiet]);

  const step = (kind: string) =>
    isSample(call.id) && !CALLS_PREVIEW
      ? previewCallStep(kind, { id: call.creator_id, name }, lang)
      : callsApi<CallStep>(`/calls/${CALLS_PREVIEW ? encodeURIComponent(name) : call.id}`, { method: 'POST', body: JSON.stringify(CALLS_PREVIEW ? { step: kind, lang } : { step: kind }) });

  /** Plays one part to its end. Without a recording (test mode) the words stay up long enough to read. */
  async function say(part: CallStep) {
    setCaption(part.text ?? '');
    setSilent(!part.url);
    if (!part.url) return new Promise<void>((done) => setTimeout(done, Math.max(2500, (part.text ?? '').length * (lang === 'ko' ? 110 : 55))));
    quiet();
    const p = callPlayer({ uri: deviceUrl(part.url) });
    player.current = p;
    // The opening notice has to be really heard: if nothing starts, the call stops here and costs nothing.
    await playToEnd(p, () => player.current === p);
  }

  function fail(e: unknown) {
    if (over.current) return;
    quiet();
    const code = e instanceof ApiError ? e.code : e instanceof Error && e.message === 'audio' ? 'audio' : 'other';
    setError((code in C.errors ? C.errors[code as keyof typeof C.errors] : C.errors.other).replace('{n}', '10'));
    setPhase('error');
  }

  async function answer() {
    // A double tap must not answer (and charge) twice.
    if (picked.current || over.current) return;
    picked.current = true;
    onAnswer();
    setPhase('connecting');
    try {
      const intro = await step('intro');
      if (over.current) return;
      setPhase('talking');
      await say(intro);
      if (over.current) return;
      const greeting = await step('heard');
      if (over.current) return;
      await say(greeting);
      if (over.current) return;
      setPhase('done');
      void step('end').catch(() => {});
      setTimeout(() => !over.current && onClose(), 2500);
    } catch (e) {
      fail(e);
    }
  }

  async function snooze() {
    if (picked.current || over.current) return;
    picked.current = true;
    setBusy(true);
    quiet();
    try {
      await step('snooze');
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  /** Declines a ringing call or ends an answered one. Closes at once, whatever the connection does. */
  function hangUp() {
    if (over.current) return;
    over.current = true;
    quiet();
    // Before the greeting nothing was charged: the call is simply declined.
    void step(phase === 'talking' ? 'end' : 'decline').catch(() => {});
    onClose();
  }

  const live = phase === 'ringing' || phase === 'talking';
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={hangUp}>
      <View style={s.screen}>
        {picture && <Image source={picture} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} />}
        <LinearGradient colors={['rgba(29,22,38,0.55)', 'rgba(29,22,38,0.75)', 'rgba(29,22,38,0.95)']} style={StyleSheet.absoluteFill} />
        <View style={[s.content, { paddingTop: insets.top + 56, paddingBottom: insets.bottom + 36 }]}>
          <View style={s.top}>
            <View style={s.kicker}>
              <Ionicons name="sunny" size={15} color={colors.amber} />
              <Text style={s.kickerText}>{C.incoming}</Text>
            </View>
            <Text accessibilityRole="header" style={[s.name, headline(lang)]} numberOfLines={1}>{name}</Text>
          </View>

          <View style={s.portrait}>
            {live && <Animated.View style={[s.pulse, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }] }]} />}
            <Avatar name={name} image={picture} size={164} />
          </View>

          <View style={s.words}>
            {phase === 'connecting' && <ActivityIndicator color={colors.white} />}
            {phase === 'connecting' && <Text style={s.soft}>{C.connecting}</Text>}
            {phase === 'talking' && (
              <ScrollView contentContainerStyle={s.captionBox} showsVerticalScrollIndicator={false}>
                <Text accessibilityLiveRegion="polite" style={s.caption}>{caption}</Text>
                {(silent || isSample(call.id)) && <Text style={s.soft}>{silent ? C.noVoice : fmt(C.sampleVoice, { name })}</Text>}
              </ScrollView>
            )}
            {phase === 'done' && <Text style={s.caption}>{C.done}</Text>}
            {phase === 'error' && <Text accessibilityRole="alert" style={s.caption}>{error}</Text>}
          </View>

          {phase === 'ringing' ? (
            <View style={{ gap: 26, alignItems: 'center' }}>
              {call.snoozes_left > 0 && (
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void snooze()} style={s.snooze}>
                  <Ionicons name="time-outline" size={18} color={colors.white} />
                  <Text style={s.snoozeText}>{C.snooze}</Text>
                </Pressable>
              )}
              <View style={s.actions}>
                <Round icon="close" color="#e5484d" label={C.decline} disabled={busy} onPress={hangUp} />
                <Round icon="call" color="#2fb36d" label={C.answer} disabled={busy} onPress={() => void answer()} />
              </View>
            </View>
          ) : (
            <View style={s.actions}>
              {phase === 'error' ? <Round icon="close" color="rgba(255,255,255,0.22)" label={t.common.close} onPress={onClose} /> : phase !== 'done' && <Round icon="call" turned color="#e5484d" label={C.end} onPress={hangUp} />}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

function Round({ icon, color, label, onPress, disabled, turned }: { icon: keyof typeof Ionicons.glyphMap; color: string; label: string; onPress: () => void; disabled?: boolean; turned?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.roundWrap, pressed && { opacity: 0.8 }]}>
      <View style={[s.round, { backgroundColor: color }]}>
        <Ionicons name={icon} size={30} color={colors.white} style={turned && { transform: [{ rotate: '135deg' }] }} />
      </View>
      <Text style={s.roundText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  content: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, width: '100%', maxWidth: 520, alignSelf: 'center' },
  top: { alignItems: 'center', gap: 10 },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kickerText: { color: 'rgba(255,255,255,0.85)', fontSize: 15, fontWeight: '600' },
  name: { color: colors.white, fontSize: 36 },
  portrait: { marginTop: 28, alignItems: 'center', justifyContent: 'center' },
  pulse: { position: 'absolute', width: 164, height: 164, borderRadius: 82, backgroundColor: colors.amber },
  words: { flex: 1, minHeight: 120, marginVertical: 20, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 10 },
  captionBox: { flexGrow: 1, justifyContent: 'center', gap: 10 },
  caption: { color: colors.white, fontSize: 17, lineHeight: 25, textAlign: 'center', fontWeight: '500' },
  soft: { color: 'rgba(255,255,255,0.7)', fontSize: 13, textAlign: 'center' },
  snooze: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 99, paddingHorizontal: 20, paddingVertical: 12 },
  snoozeText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 88, minHeight: 100 },
  roundWrap: { alignItems: 'center', gap: 8 },
  round: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center' },
  roundText: { color: colors.white, fontSize: 14, fontWeight: '600' },
});
