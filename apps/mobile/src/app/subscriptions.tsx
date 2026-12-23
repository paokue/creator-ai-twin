import Ionicons from '@expo/vector-icons/Ionicons';
import { INTL_LOCALE, MORNING_CALL_CREDITS, fmt, type Currency, type Membership, type MembershipList } from '@twinme/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '@/lib/api';
import { Avatar } from '@/lib/avatar';
import { MEMBERSHIPS_PREVIEW, callsApi } from '@/lib/calls-api';
import { money, useCurrency } from '@/lib/currency';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { ConfirmDialog } from '@/lib/identity';
import { creatorLook, fetchCreator } from '@/lib/preview-creators';
import { useSession } from '@/lib/session';
import { colors, headline } from '@/lib/theme';
import { Button, GhostButton, Message } from '@/lib/ui';

type Who = { id: string; name: string; avatarUrl: string | null };

/** Monthly memberships with creators. `?creator=` shows that creator's offer on top. */
export default function Subscriptions() {
  const { creator } = useLocalSearchParams<{ creator?: string }>();
  const { session, loading } = useSession();
  const { lang, t } = useI18n();
  const S = t.memberships;
  const { notify, overlay } = useGate(32);
  const currency = useCurrency();
  const [list, setList] = useState<MembershipList>();
  const [offer, setOffer] = useState<Who>();
  const [failed, setFailed] = useState(false);
  const [joining, setJoining] = useState<Who>();
  const [canceling, setCanceling] = useState<Membership>();

  const load = useCallback(async () => {
    try {
      const [r, k] = await Promise.all([callsApi<MembershipList>('/subscriptions'), creator ? fetchCreator(creator) : null]);
      setList(r);
      setOffer(k && creator ? { id: creator, name: creatorLook(t, creator, k.display_name ?? '').name, avatarUrl: k.avatar_url } : undefined);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [creator, t]);
  useFocusEffect(
    useCallback(() => {
      if (session) void load();
    }, [session, load]),
  );

  if (!loading && !session) return <Redirect href="/sign-in" />;
  const locale = INTL_LOCALE[lang];
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  const price = (unit: Currency) => (list ? money(list.prices[unit], unit, lang) : '');
  const name = (m: Membership) => creatorLook(t, m.creatorId, m.creatorName).name;
  const isMember = offer && list?.memberships.some((m) => m.creatorId === offer.id);

  async function setCanceled(m: Membership, canceled: boolean) {
    await callsApi(`/subscriptions/${m.creatorId}`, { method: 'PATCH', body: JSON.stringify({ canceled }) });
    await load();
    notify(canceled ? S.canceled : S.resumed);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={['top']}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.chat.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <Text accessibilityRole="header" style={[s.title, headline(lang)]}>{S.title}</Text>
      </View>
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        {!list && !failed && <ActivityIndicator color={colors.coral} style={{ marginTop: 60 }} />}
        {!list && failed && <Message tone="error" text={t.auth.errors.network} />}
        {list && (
          <>
            {offer && !isMember && (
              <View style={s.offer}>
                <LinearGradient colors={['#2a1f36', '#1d1626']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                <View style={s.offerTop}>
                  <Avatar name={offer.name} image={creatorLook(t, offer.id, offer.name, offer.avatarUrl).avatar} size={56} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.offerName}>{fmt(S.join, { name: offer.name })}</Text>
                    <Text style={s.offerPrice}>{fmt(S.perMonth, { price: price(currency) })}</Text>
                  </View>
                </View>
                {[
                  { icon: 'sparkles' as const, text: fmt(S.credits, { n: list.credits }) },
                  { icon: 'alarm' as const, text: fmt(S.perkCalls, { n: Math.floor(list.credits / MORNING_CALL_CREDITS) }) },
                  { icon: 'calendar' as const, text: S.perkCancel },
                ].map((p) => (
                  <View key={p.icon} style={s.perk}>
                    <Ionicons name={p.icon} size={17} color={colors.amber} />
                    <Text style={s.perkText}>{p.text}</Text>
                  </View>
                ))}
                <Button title={fmt(S.subscribe, { price: price(currency) })} onPress={() => setJoining(offer)} />
              </View>
            )}

            {list.memberships.length > 0 ? (
              list.memberships.map((m) => (
                <View key={m.creatorId} style={s.card}>
                  <Pressable accessibilityRole="button" onPress={() => router.push(`/creator/${m.creatorId}`)} style={s.cardTop}>
                    <Avatar name={name(m)} image={creatorLook(t, m.creatorId, m.creatorName, m.avatarUrl).avatar} size={52} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.cardName} numberOfLines={1}>{name(m)}</Text>
                      <Text style={s.sub}>{fmt(S.since, { date: date(m.since) })}</Text>
                    </View>
                    <View style={[s.badge, m.canceled && { backgroundColor: colors.sand }]}>
                      <Ionicons name="diamond" size={12} color={m.canceled ? colors.inkSoft : colors.amber} />
                      <Text style={[s.badgeText, m.canceled && { color: colors.inkSoft }]}>{S.member}</Text>
                    </View>
                  </Pressable>
                  <View style={s.cardRow}>
                    <Text style={s.sub}>{fmt(S.perMonth, { price: price(m.currency) })} · {fmt(S.credits, { n: list.credits })}</Text>
                  </View>
                  <View style={s.cardFoot}>
                    <Text style={[s.status, m.canceled && { color: colors.danger }]}>{fmt(m.canceled ? S.ends : S.renews, { date: date(m.renewsAt) })}</Text>
                    <Pressable accessibilityRole="button" onPress={() => (m.canceled ? void setCanceled(m, false).catch(() => notify(S.errors.other)) : setCanceling(m))} hitSlop={8}>
                      <Text style={[s.action, !m.canceled && { color: colors.danger }]}>{m.canceled ? S.resume : S.cancel}</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            ) : (
              !offer && (
                <View style={s.empty}>
                  <View style={s.emptyIcon}>
                    <Ionicons name="diamond" size={32} color={colors.plum} />
                  </View>
                  <Text style={s.emptyTitle}>{S.emptyTitle}</Text>
                  <Text style={[s.sub, { textAlign: 'center' }]}>{S.emptyBody}</Text>
                </View>
              )
            )}
            {!offer && <Button title={S.find} onPress={() => router.push('/home')} />}
            <Text style={s.hint}>{S.intro}</Text>
            {MEMBERSHIPS_PREVIEW && <Text style={s.hint}>{S.preview}</Text>}
          </>
        )}
      </ScrollView>
      {joining && list && (
        <JoinSheet
          who={joining}
          price={price(currency)}
          currency={currency}
          credits={list.credits}
          onClose={() => setJoining(undefined)}
          onJoined={async () => {
            await load();
            setJoining(undefined);
            notify(fmt(S.joined, { n: list.credits }));
          }}
        />
      )}
      {canceling && (
        <ConfirmDialog
          title={fmt(S.cancelTitle, { name: name(canceling) })}
          body={fmt(S.cancelBody, { date: date(canceling.renewsAt) })}
          action={S.cancel}
          danger
          onConfirm={() => setCanceled(canceling, true)}
          onClose={() => setCanceling(undefined)}
        />
      )}
      {overlay}
    </SafeAreaView>
  );
}

function JoinSheet({ who, price, currency, credits, onClose, onJoined }: { who: Who; price: string; currency: Currency; credits: number; onClose: () => void; onJoined: () => Promise<void> }) {
  const { lang, t } = useI18n();
  const S = t.memberships;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function join() {
    setBusy(true);
    setError('');
    try {
      await callsApi('/subscriptions', { method: 'POST', body: JSON.stringify({ creatorId: who.id, currency }) });
      await onJoined();
    } catch (e) {
      setError(e instanceof ApiError && e.code in S.errors ? S.errors[e.code as keyof typeof S.errors] : S.errors.other);
      setBusy(false);
    }
  }
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.center}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(29,22,38,0.45)' }]} disabled={busy} onPress={onClose} accessibilityLabel={t.common.cancel} />
        <View style={s.sheet} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={[s.sheetTitle, headline(lang)]}>{fmt(S.confirmTitle, { name: who.name })}</Text>
          <Text style={[s.sub, { textAlign: 'center' }]}>{fmt(S.confirmBody, { price, n: credits })}</Text>
          {MEMBERSHIPS_PREVIEW && <Text style={s.hint}>{S.preview}</Text>}
          {error !== '' && <Message tone="error" text={error} />}
          <Button title={fmt(S.subscribe, { price })} busy={busy} onPress={() => void join()} />
          {!busy && <GhostButton title={t.common.cancel} onPress={onClose} />}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 12 },
  title: { flex: 1, fontSize: 22, color: colors.ink },
  body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 48, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  offer: { borderRadius: 24, padding: 18, gap: 12, overflow: 'hidden' },
  offerTop: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 4 },
  offerName: { color: colors.white, fontSize: 18, fontWeight: '800' },
  offerPrice: { color: colors.amber, fontSize: 15, fontWeight: '700' },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  perkText: { flex: 1, color: 'rgba(255,255,255,0.88)', fontSize: 14, lineHeight: 20 },
  card: { backgroundColor: colors.white, borderRadius: 20, padding: 16, gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cardName: { fontSize: 16.5, fontWeight: '800', color: colors.ink },
  cardRow: { flexDirection: 'row' },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ece5dc', paddingTop: 12 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.ink, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  status: { fontSize: 13.5, fontWeight: '600', color: colors.ink },
  action: { fontSize: 13.5, fontWeight: '700', color: colors.coral },
  sub: { fontSize: 13.5, lineHeight: 19, color: colors.inkSoft },
  hint: { fontSize: 12.5, lineHeight: 18, color: '#857a90', textAlign: 'center' },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 48 },
  emptyIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#f1e9fb', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: { width: '100%', maxWidth: 380, backgroundColor: colors.white, borderRadius: 24, padding: 22, gap: 14 },
  sheetTitle: { fontSize: 20, color: colors.ink, textAlign: 'center' },
});
