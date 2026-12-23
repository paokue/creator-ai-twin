import Ionicons from '@expo/vector-icons/Ionicons';
import { INTL_LOCALE, fmt, type Alarm, type AlarmList } from '@twinme/shared';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { syncReminders } from '@/lib/alarm-reminders';
import { ApiError } from '@/lib/api';
import { Avatar } from '@/lib/avatar';
import { usePreviewCall } from '@/lib/calls';
import { CALLS_PREVIEW, callsApi, SHOW_PREVIEW_CALL } from '@/lib/calls-api';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { ConfirmDialog } from '@/lib/identity';
import { creatorLook, fetchCreator } from '@/lib/preview-creators';
import { useSession } from '@/lib/session';
import { colors, headline } from '@/lib/theme';
import { TimeField } from '@/lib/time-field';
import { Button, Field, FieldFrame, Message } from '@/lib/ui';

type Who = { id: string; name: string; avatarUrl: string | null };
type Editing = { who: Who; alarm?: Alarm };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The fan's morning calls. `?creator=` opens it for one creator (from their profile). */
export default function MorningCalls() {
  const { creator } = useLocalSearchParams<{ creator?: string }>();
  const { session, loading } = useSession();
  const { lang, t } = useI18n();
  const C = t.calls;
  const { notify, overlay } = useGate(32);
  const previewCall = usePreviewCall();
  const [list, setList] = useState<AlarmList>();
  const [who, setWho] = useState<Who>();
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<Editing | null>();
  const [removing, setRemoving] = useState<Alarm>();
  const [switching, setSwitching] = useState<string>();

  const load = useCallback(async () => {
    try {
      const [r, k] = await Promise.all([callsApi<AlarmList>(`/alarms${creator ? `?creator=${creator}` : ''}`), creator ? fetchCreator(creator) : null]);
      const name = (id: string, fallback: string) => creatorLook(t, id, fallback).name;
      const w = k && creator ? { id: creator, name: name(creator, k.display_name ?? ''), avatarUrl: k.avatar_url } : undefined;
      r.alarms = r.alarms.map((a) => ({ ...a, creatorName: name(a.creatorId, a.creatorName) }));
      setFailed(false);
      setList(r);
      setWho(w);
      // Coming from a profile without a call yet: straight to the form.
      setEditing((e) => (e === undefined && w && r.available && !r.alarms.some((a) => a.creatorId === w.id) ? { who: w } : (e ?? null)));
      return r;
    } catch {
      setFailed(true);
    }
  }, [creator, t]);
  // Also after coming back from the wallet with new credits.
  useFocusEffect(
    useCallback(() => {
      if (session) void load();
    }, [session, load]),
  );

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const reminders = async (ask: boolean) => {
    const r = await load();
    if (r) await syncReminders(r.alarms, { title: C.reminder, body: C.reminderBody }, ask);
  };
  const back = () => {
    if (editing && list?.alarms.length) return setEditing(null);
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  };
  const text = (e: unknown) => {
    if (e instanceof ApiError && e.code === 'crisis') return e.message;
    const code = e instanceof ApiError && e.code in C.errors ? (e.code as keyof typeof C.errors) : 'other';
    return fmt(C.errors[code], { n: list?.cost ?? 0 });
  };

  async function flip(a: Alarm, active: boolean) {
    setSwitching(a.id);
    try {
      await callsApi(`/alarms/${a.id}`, { method: 'PUT', body: JSON.stringify({ time: a.time, timezone: a.timezone, days: a.days, topic: a.topic ?? '', lang, active }) });
      await reminders(active);
    } catch (e) {
      notify(text(e));
    } finally {
      setSwitching(undefined);
    }
  }

  const days = (d: number[]) => {
    const k = [...d].sort().join('');
    return k === '1234567' ? C.everyDay : k === '12345' ? C.weekdays : k === '67' ? C.weekends : [...d].sort().map((x) => C.daysShort[x - 1]).join(' · ');
  };
  const when = (a: Alarm) =>
    new Date(a.nextAt).toLocaleString(INTL_LOCALE[lang], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={['top', 'bottom']}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.chat.back} onPress={back} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} style={[s.title, headline(lang)]}>{C.title}</Text>
        {list && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${t.wallet.title}: ${fmt(C.balance, { n: list.balance })}`} onPress={() => router.push('/wallet')} style={s.pill}>
            <Ionicons name="wallet" size={15} color={colors.coral} />
            <Text style={s.pillText}>{fmt(C.balance, { n: list.balance })}</Text>
          </Pressable>
        )}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          {!list && !failed && <ActivityIndicator color={colors.coral} style={{ marginTop: 60 }} />}
          {failed && !list && <Message tone="error" text={t.auth.errors.network} />}
          {list && editing && (
            <Editor
              key={editing.alarm?.id ?? editing.who.id}
              editing={editing}
              list={list}
              errorText={text}
              onSaved={async () => {
                await reminders(true);
                setEditing(null);
                notify(C.saved);
              }}
            />
          )}
          {list && !editing && (
            <>
              {who && list.available === false && <Message tone="error" text={fmt(C.unavailable, { name: who.name })} />}
              {list.alarms.map((a) => (
                <View key={a.id} style={s.card}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${C.edit}: ${a.creatorName} ${a.time}`} onPress={() => setEditing({ who: { id: a.creatorId, name: a.creatorName, avatarUrl: a.avatarUrl }, alarm: a })} style={s.cardMain}>
                    <Avatar name={a.creatorName} image={creatorLook(t, a.creatorId, a.creatorName, a.avatarUrl).avatar} size={44} />
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text style={[s.time, !a.active && { color: '#a59cae' }]}>{a.time}</Text>
                      <Text style={s.who} numberOfLines={1}>{a.creatorName}</Text>
                      <Text style={s.sub} numberOfLines={1}>{days(a.days)}</Text>
                    </View>
                  </Pressable>
                  <Switch
                    accessibilityLabel={`${a.creatorName} ${a.time}`}
                    value={switching === a.id ? !a.active : a.active}
                    disabled={switching !== undefined}
                    onValueChange={(v) => void flip(a, v)}
                    trackColor={{ true: colors.coral, false: '#d8cfc4' }}
                    style={s.switch}
                  />
                  <View style={s.cardFoot}>
                    <Text style={[s.sub, { flex: 1 }]} numberOfLines={1}>{a.active ? fmt(C.next, { when: when(a) }) : C.off}</Text>
                    {SHOW_PREVIEW_CALL && a.active && (
                      <Pressable accessibilityRole="button" onPress={() => previewCall({ creator_id: a.creatorId, creator_name: a.creatorName, avatar_url: a.avatarUrl }, () => void load())} hitSlop={8} style={s.tryIt}>
                        <Ionicons name="call" size={11} color={colors.white} />
                        <Text style={s.tryItText}>{C.tryIt}</Text>
                      </Pressable>
                    )}
                    <Pressable accessibilityRole="button" onPress={() => setRemoving(a)} hitSlop={8}>
                      <Text style={s.remove}>{C.remove}</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
              {list.alarms.length === 0 && (
                <View style={s.empty}>
                  <View style={s.emptyIcon}>
                    <Ionicons name="alarm" size={28} color={colors.coral} />
                  </View>
                  <Text style={s.emptyTitle}>{C.emptyTitle}</Text>
                  <Text style={[s.sub, { textAlign: 'center' }]}>{C.emptyBody}</Text>
                </View>
              )}
              {who && list.available ? (
                <Button small title={fmt(C.add, { name: who.name })} onPress={() => setEditing({ who })} />
              ) : (
                <Button small title={C.choose} onPress={() => router.push('/home')} />
              )}
              {CALLS_PREVIEW ? (
                <Text style={s.hint}>{C.preview}</Text>
              ) : (
                <>
                  {list.alarms.length > 0 && <Text style={s.hint}>{C.keepOpen}</Text>}
                  {list.test && <Text style={s.hint}>{C.test}</Text>}
                </>
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      {removing && (
        <ConfirmDialog
          title={C.removeTitle}
          body={fmt(C.removeBody, { name: removing.creatorName })}
          action={C.remove}
          danger
          onConfirm={async () => {
            await callsApi(`/alarms/${removing.id}`, { method: 'DELETE' });
            await reminders(false);
          }}
          onClose={() => setRemoving(undefined)}
        />
      )}
      {overlay}
    </SafeAreaView>
  );
}

function Editor({ editing: { who, alarm }, list, errorText, onSaved }: { editing: Editing; list: AlarmList; errorText: (e: unknown) => string; onSaved: () => Promise<void> }) {
  const { lang, t } = useI18n();
  const C = t.calls;
  const [time, setTime] = useState(alarm?.time ?? '07:00');
  const [days, setDays] = useState<number[]>(alarm?.days ?? [1, 2, 3, 4, 5]);
  const [topic, setTopic] = useState(alarm?.topic ?? '');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const broke = list.balance < list.cost;
  const timeError = !TIME.test(time) && (tried || time.length === 5) ? C.errors.time : undefined;

  async function save() {
    setTried(true);
    if (!TIME.test(time) || !days.length) return;
    setBusy(true);
    setError('');
    const body = { time, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, days, topic, lang, active: true };
    try {
      if (alarm) await callsApi(`/alarms/${alarm.id}`, { method: 'PUT', body: JSON.stringify(body) });
      else await callsApi('/alarms', { method: 'POST', body: JSON.stringify({ ...body, creatorId: who.id }) });
      await onSaved();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <>
      <View style={s.person}>
        <Avatar name={who.name} image={creatorLook(t, who.id, who.name, who.avatarUrl).avatar} size={52} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.personName}>{fmt(C.with, { name: who.name })}</Text>
          <Text style={s.sub}>{fmt(C.intro, { name: who.name })}</Text>
        </View>
      </View>
      <TimeField label={C.time} value={time} onChange={setTime} error={timeError} />
      <FieldFrame label={C.days} required error={tried && !days.length ? C.errors.days : undefined}>
        <View style={s.days}>
          {C.daysShort.map((d, i) => {
            const on = days.includes(i + 1);
            return (
              <Pressable
                key={d}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={d}
                onPress={() => setDays((x) => (on ? x.filter((n) => n !== i + 1) : [...x, i + 1]))}
                style={[s.day, on && s.dayOn]}>
                <Text style={[s.dayText, on && { color: colors.white }]}>{d}</Text>
              </Pressable>
            );
          })}
        </View>
      </FieldFrame>
      <Field label={C.topic} placeholder={C.topicPh} value={topic} onChangeText={setTopic} maxLength={200} multiline autoCapitalize="sentences" style={{ minHeight: 76, textAlignVertical: 'top' }} />
      <View style={s.price}>
        <Ionicons name="pricetag" size={18} color={colors.coral} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.priceText}>{fmt(C.cost, { n: list.cost })}</Text>
          <Text style={s.sub}>{C.costNote}</Text>
        </View>
      </View>
      {broke && <Message tone="error" text={fmt(C.errors.need_credits, { n: list.cost })} />}
      {error !== '' && <Message tone="error" text={error} />}
      {broke ? <Button small title={C.addCredits} onPress={() => router.push('/wallet')} /> : <Button small title={C.save} busy={busy} onPress={() => void save()} />}
      <Text style={s.hint}>{CALLS_PREVIEW ? C.preview : C.keepOpen}</Text>
      {!CALLS_PREVIEW && list.test && <Text style={s.hint}>{C.test}</Text>}
    </>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 10 },
  title: { flex: 1, fontSize: 20, color: colors.ink },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.white, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6 },
  pillText: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { backgroundColor: colors.white, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  cardMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardFoot: { width: '100%', flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ece5dc', paddingTop: 10 },
  switch: { transform: [{ scale: 0.8 }] },
  time: { fontSize: 21, fontWeight: '800', color: colors.ink, letterSpacing: -0.3 },
  who: { fontSize: 13.5, fontWeight: '600', color: colors.ink },
  sub: { fontSize: 12.5, lineHeight: 17, color: colors.inkSoft },
  tryIt: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.ink, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5, marginRight: 12 },
  tryItText: { color: colors.white, fontSize: 11.5, fontWeight: '700' },
  remove: { fontSize: 12.5, fontWeight: '600', color: colors.danger },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 40 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#ffeae5', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  hint: { fontSize: 11.5, lineHeight: 16, color: '#857a90', textAlign: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  personName: { fontSize: 16, fontWeight: '800', color: colors.ink },
  days: { flexDirection: 'row', gap: 5 },
  day: { flex: 1, height: 38, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.ink },
  dayText: { fontSize: 12.5, fontWeight: '700', color: colors.inkSoft },
  price: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  priceText: { fontSize: 14, fontWeight: '700', color: colors.ink },
});
