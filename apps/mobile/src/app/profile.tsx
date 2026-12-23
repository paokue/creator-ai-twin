import Ionicons from '@expo/vector-icons/Ionicons';
import { fmt } from '@twinme/shared';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import type { Wallet } from '@twinme/shared';
import { callsApi } from '@/lib/calls-api';
import { deviceUrl } from '@/lib/creator-setup/upload';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomTabs, useTabBarSpace } from '@/lib/bottom-tabs';
import { useGate } from '@/lib/gate';
import { useI18n } from '@/lib/i18n';
import { LanguageSwitcher } from '@/lib/language-switcher';
import { useChats } from '@/lib/chats';
import { useMarks } from '@/lib/marks';
import { useMe } from '@/lib/me';
import { Image } from 'expo-image';
import { SignOutDialog } from '@/lib/sign-out-dialog';
import { colors, headline, sunrise } from '@/lib/theme';
import { Button, Glow } from '@/lib/ui';

type IconName = keyof typeof Ionicons.glyphMap;
type Row = { icon: IconName; label: string; onPress?: () => void; right?: React.ReactNode };

const HAIRLINE = '#ece5dc';

/** Profile: visible to everyone. Account rows need sign-in; language and support work for guests. */
export default function Profile() {
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const { lang, t } = useI18n();
  const space = useTabBarSpace();
  const { guest, session, open, overlay } = useGate(space.overlayBottom);
  const P = t.profile;
  const { following } = useMarks();
  const { me } = useMe();
  const { chats } = useChats();
  const [calls, setCalls] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (guest) return setCalls(0);
      callsApi<Wallet>('/wallet').then((w) => setCalls(w.history.filter((h) => h.reason === 'alarm').length), () => {});
    }, [guest]),
  );
  const edit = guest ? open : () => router.push('/edit-profile');

  const name: string = guest ? t.home.guest : (me?.display_name ?? session?.user.user_metadata?.display_name ?? session?.user.email ?? '');
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const sections: { title: string; rows: Row[] }[] = [
    {
      title: P.sections.account,
      rows: [
        { icon: 'person-outline', label: P.items.editProfile, onPress: edit },
        { icon: 'images-outline', label: t.media.photos, onPress: guest ? open : () => router.push('/gallery') },
        { icon: 'wallet-outline', label: P.items.wallet, onPress: guest ? open : () => router.push('/wallet') },
        { icon: 'star-outline', label: P.items.subscriptions, onPress: guest ? open : () => router.push('/subscriptions') },
      ],
    },
    {
      title: P.sections.preferences,
      rows: [
        { icon: 'language-outline', label: t.language.label, right: <LanguageSwitcher /> },
        { icon: 'notifications-outline', label: P.items.notifications, onPress: guest ? open : () => router.push('/notification-settings') },
        { icon: 'alarm-outline', label: P.items.morningCalls, onPress: guest ? open : () => router.push('/morning-call') },
      ],
    },
    {
      title: P.sections.support,
      rows: [
        { icon: 'help-circle-outline', label: P.items.help, onPress: () => router.push('/help') },
        { icon: 'shield-checkmark-outline', label: P.items.privacy, onPress: () => router.push('/privacy') },
        { icon: 'document-text-outline', label: P.items.terms, onPress: () => router.push('/terms') },
      ],
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={[s.scroll, { paddingBottom: space.contentPad }]} showsVerticalScrollIndicator={false}>
          <Text style={[s.title, headline(lang)]}>{P.title}</Text>

          {/* identity */}
          <View style={s.group}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={P.items.editProfile}
              onPress={edit}
              style={({ pressed }) => [s.identity, pressed && s.pressed]}>
              {guest ? (
                <View style={[s.avatar, { backgroundColor: colors.sand }]}>
                  <Ionicons name="person" size={28} color="#b8aec0" />
                </View>
              ) : me?.avatar_url ? (
                <Image source={deviceUrl(me.avatar_url)} style={s.avatar} contentFit="cover" />
              ) : (
                <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.avatar}>
                  <Text style={s.avatarText}>{name.charAt(0).toUpperCase()}</Text>
                </LinearGradient>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.name} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={s.sub} numberOfLines={guest ? 2 : 1}>
                  {guest ? P.guestBody : session?.user.email}
                </Text>
              </View>
              {!guest && <Ionicons name="chevron-forward" size={18} color="#c3bacb" />}
            </Pressable>

            <View style={s.divider} />
            <View style={s.stats}>
              {P.stats.map((label, i) => (
                <View key={label} style={[s.stat, i > 0 && s.statDivider]}>
                  <Text style={s.statValue}>{i === 0 ? following : i === 1 ? (chats?.length ?? 0) : calls}</Text>
                  <Text style={s.statLabel}>{label}</Text>
                </View>
              ))}
            </View>
          </View>

          {guest && (
            <View style={s.authRow}>
              <View style={{ flex: 1 }}>
                <Button title={t.common.createAccount} onPress={() => router.push('/sign-up')} />
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/sign-in')}
                style={({ pressed }) => [s.outlineBtn, pressed && { backgroundColor: '#f6f1ea' }]}>
                <Text style={s.outlineBtnLabel}>{t.common.signIn}</Text>
              </Pressable>
            </View>
          )}

          {/* menu */}
          {sections.map((sec) => (
            <View key={sec.title} style={{ gap: 8 }}>
              <Text style={s.section}>{sec.title}</Text>
              <View style={s.group}>
                {sec.rows.map((r, i) => (
                  <View key={r.label}>
                    {i > 0 && <View style={[s.divider, { marginLeft: 52 }]} />}
                    <Pressable
                      accessibilityRole={r.onPress ? 'button' : undefined}
                      onPress={r.onPress}
                      disabled={!r.onPress}
                      style={({ pressed }) => [s.row, pressed && r.onPress && s.pressed]}>
                      <Ionicons name={r.icon} size={21} color={colors.inkSoft} style={{ width: 24 }} />
                      <Text style={s.rowLabel}>{r.label}</Text>
                      {r.right ?? <Ionicons name="chevron-forward" size={17} color="#c3bacb" />}
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ))}

          {!guest && (
            <Pressable accessibilityRole="button" onPress={() => setConfirmSignOut(true)} style={[s.group, s.signOut]}>
              <Text style={s.signOutText}>{t.common.signOut}</Text>
            </Pressable>
          )}

          <Text style={s.version}>{fmt(P.version, { v: version })}</Text>
        </ScrollView>
      </SafeAreaView>
      <BottomTabs active="profile" />
      <SignOutDialog visible={confirmSignOut} onClose={() => setConfirmSignOut(false)} />
      {overlay}
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 8, gap: 22 },
  title: { fontSize: 30, fontWeight: '800', color: colors.ink, letterSpacing: -0.5 },
  group: { backgroundColor: colors.white, borderRadius: 18, overflow: 'hidden' },
  pressed: { backgroundColor: '#f6f1ea' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  avatar: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.white, fontSize: 24, fontWeight: '800' },
  name: { fontSize: 18, fontWeight: '700', color: colors.ink },
  sub: { fontSize: 13.5, lineHeight: 18, color: colors.inkSoft },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: HAIRLINE },
  stats: { flexDirection: 'row', paddingVertical: 14 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: HAIRLINE },
  statValue: { fontSize: 18, fontWeight: '700', color: colors.ink },
  statLabel: { fontSize: 12, color: colors.inkSoft },
  authRow: { flexDirection: 'row', gap: 10 },
  outlineBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 99,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  outlineBtnLabel: { fontSize: 16, fontWeight: '700', color: colors.ink },
  section: { fontSize: 13, fontWeight: '600', color: '#9a90a3', marginLeft: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, minHeight: 54 },
  rowLabel: { flex: 1, fontSize: 15.5, color: colors.ink },
  signOut: { alignItems: 'center', justifyContent: 'center', minHeight: 54 },
  signOutText: { fontSize: 15.5, fontWeight: '600', color: '#d9452f' },
  version: { textAlign: 'center', fontSize: 12, color: '#a59cae' },
});
