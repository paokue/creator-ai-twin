import Ionicons from '@expo/vector-icons/Ionicons';
import { INTL_LOCALE, CURRENCIES, MEMBERSHIP, MONTHLY_SPENDING_CHOICES, fmt, type Currency, type Wallet as WalletData } from '@twinme/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '@/lib/api';
import { callsApi } from '@/lib/calls-api';
import { money, setCurrency, useCurrency } from '@/lib/currency';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { colors, headline, sunrise } from '@/lib/theme';
import { Button, GhostButton, Message } from '@/lib/ui';

type Pack = WalletData['packs'][number];

/** Credits: balance, packs, the fan's own spending limit and what happened to them. */
export default function Wallet() {
  const { session, loading } = useSession();
  const { lang, t } = useI18n();
  const W = t.wallet;
  const currency = useCurrency();
  const { notify, overlay } = useGate(32);
  const [data, setData] = useState<WalletData>();
  const [failed, setFailed] = useState(false);
  const [pack, setPack] = useState<Pack>();

  const load = useCallback(
    () =>
      callsApi<WalletData>('/wallet').then(
        (d) => {
          setData(d);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [],
  );
  useEffect(() => {
    if (session) void load();
  }, [session, load]);

  if (!loading && !session) return <Redirect href="/sign-in" />;
  const locale = INTL_LOCALE[lang];

  async function limit(monthly: number) {
    const before = data;
    setData((d) => d && { ...d, monthlyLimit: monthly });
    try {
      await callsApi('/wallet', { method: 'PUT', body: JSON.stringify({ monthly }) });
    } catch {
      setData(before);
      notify(t.creator.saveFailed);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={['top']}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.chat.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <Text accessibilityRole="header" style={[s.title, headline(lang)]}>{W.title}</Text>
      </View>
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        {!data && !failed && <ActivityIndicator color={colors.coral} style={{ marginTop: 60 }} />}
        {!data && failed && <Message tone="error" text={t.auth.errors.network} />}
        {data && (
          <>
            <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.balance}>
              <Text style={s.balanceLabel}>{W.balance}</Text>
              <Text style={s.balanceValue}>{data.balance.toLocaleString(locale)}</Text>
              <Text style={s.balanceLabel}>{fmt(W.enough, { n: Math.floor(Math.max(0, data.balance) / data.cost) })}</Text>
            </LinearGradient>

            <View style={{ gap: 10 }}>
              <Text style={s.section}>{W.buyTitle}</Text>
              {!data.canBuy && <Message tone="error" text={W.unavailable} />}
              <View accessibilityRole="radiogroup" accessibilityLabel={W.currency} style={[s.chips, { marginTop: 0 }]}>
                {(Object.keys(CURRENCIES) as Currency[]).map((c) => (
                  <Pressable key={c} accessibilityRole="radio" accessibilityState={{ checked: c === currency }} onPress={() => setCurrency(c)} style={[s.chip, c === currency && { backgroundColor: colors.ink }]}>
                    <Text style={[s.chipText, c === currency && { color: colors.white }]}>{W.currencies[c]}</Text>
                  </Pressable>
                ))}
              </View>
              {data.canBuy &&
                data.packs.filter((p) => p.currency === currency).map((p) => (
                  <Pressable key={p.id} accessibilityRole="button" onPress={() => setPack(p)} style={({ pressed }) => [s.pack, pressed && { backgroundColor: '#f6f1ea' }]}>
                    <View style={s.packIcon}>
                      <Ionicons name="alarm" size={20} color={colors.coral} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.packTitle}>{fmt(W.credits, { n: p.credits })}</Text>
                      <Text style={s.sub}>{fmt(W.calls, { n: Math.floor(p.credits / data.cost) })}</Text>
                    </View>
                    <View style={s.priceTag}>
                      <Text style={s.priceText}>{money(p.price, currency, lang)}</Text>
                    </View>
                  </Pressable>
                ))}
            </View>

            <Pressable accessibilityRole="button" onPress={() => router.push('/subscriptions')} style={({ pressed }) => [s.pack, pressed && { backgroundColor: '#f6f1ea' }]}>
              <View style={[s.packIcon, { backgroundColor: '#f1e9fb' }]}>
                <Ionicons name="diamond" size={19} color={colors.plum} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.packTitle}>{t.memberships.title}</Text>
                <Text style={s.sub}>{fmt(t.memberships.walletLink, { n: MEMBERSHIP.credits })}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#c3bacb" />
            </Pressable>

            <View style={s.card}>
              <Text style={s.section}>{W.limitTitle}</Text>
              <Text style={s.sub}>{W.limitBody}</Text>
              <View style={s.chips}>
                {MONTHLY_SPENDING_CHOICES.map((n) => {
                  const on = data.monthlyLimit === n;
                  return (
                    <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => void limit(n)} style={[s.chip, on && { backgroundColor: colors.ink }]}>
                      <Text style={[s.chipText, on && { color: colors.white }]}>{money(n * CURRENCIES[currency].perWon, currency, lang)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={s.card}>
              <Text style={s.section}>{W.history}</Text>
              {data.history.length === 0 && <Text style={s.sub}>{W.noHistory}</Text>}
              {data.history.map((h, i) => (
                <View key={h.id} style={[s.row, i > 0 && s.line]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.rowTitle}>{W.reasons[(h.reason in W.reasons ? h.reason : 'other') as keyof typeof W.reasons]}</Text>
                    <Text style={s.sub}>{new Date(h.at).toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Text>
                  </View>
                  <Text style={[s.delta, h.delta > 0 && { color: '#1f8f63' }]}>{h.delta > 0 ? `+${h.delta}` : h.delta}</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
      {pack && data && (
        <BuySheet
          pack={pack}
          price={money(pack.price, currency, lang)}
          test={data.test}
          onClose={() => setPack(undefined)}
          onBought={async () => {
            await load();
            setPack(undefined);
            notify(W.bought);
          }}
        />
      )}
      {overlay}
    </SafeAreaView>
  );
}

function BuySheet({ pack, price, test, onClose, onBought }: { pack: Pack; price: string; test: boolean; onClose: () => void; onBought: () => Promise<void> }) {
  const { lang, t } = useI18n();
  const W = t.wallet;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function buy() {
    setBusy(true);
    setError('');
    try {
      await callsApi('/checkout', { method: 'POST', body: JSON.stringify({ productId: pack.id }) });
      await onBought();
    } catch (e) {
      setError(e instanceof ApiError && e.code in W.errors ? W.errors[e.code as keyof typeof W.errors] : W.errors.other);
      setBusy(false);
    }
  }
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.center}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(29,22,38,0.45)' }]} disabled={busy} onPress={onClose} accessibilityLabel={t.common.cancel} />
        <View style={s.sheet} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={[s.sheetTitle, headline(lang)]}>{fmt(W.confirmTitle, { n: pack.credits })}</Text>
          <Text style={[s.sub, { textAlign: 'center' }]}>{fmt(test ? W.confirmTest : W.confirmBody, { price })}</Text>
          {error !== '' && <Message tone="error" text={error} />}
          <Button title={`${W.buy} · ${price}`} busy={busy} onPress={() => void buy()} />
          {!busy && <GhostButton title={t.common.cancel} onPress={onClose} />}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 12 },
  title: { flex: 1, fontSize: 22, color: colors.ink },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 48, gap: 20, width: '100%', maxWidth: 640, alignSelf: 'center' },
  balance: { borderRadius: 24, padding: 22, gap: 4 },
  balanceLabel: { color: colors.white, fontSize: 14, fontWeight: '600' },
  balanceValue: { color: colors.white, fontSize: 44, fontWeight: '800', letterSpacing: -1 },
  section: { fontSize: 17, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 13.5, lineHeight: 19, color: colors.inkSoft },
  pack: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.white, borderRadius: 18, padding: 14 },
  packIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#ffeae5', alignItems: 'center', justifyContent: 'center' },
  packTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  priceTag: { backgroundColor: colors.ink, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 9 },
  priceText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  card: { backgroundColor: colors.white, borderRadius: 20, padding: 16, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: { backgroundColor: colors.sand, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 9 },
  chipText: { fontSize: 13.5, fontWeight: '700', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ece5dc' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  delta: { fontSize: 16, fontWeight: '800', color: colors.ink },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: { width: '100%', maxWidth: 380, backgroundColor: colors.white, borderRadius: 24, padding: 22, gap: 14 },
  sheetTitle: { fontSize: 20, color: colors.ink, textAlign: 'center' },
});
