import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import {
  ApplyStep,
  ConsentStep,
  IdentityStep,
  NoticeStep,
  PhotosStep,
  VoiceStep,
  type Onboarding,
} from '@/lib/creator-setup/steps';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { colors, headline, sunrise } from '@/lib/theme';
import { Button, Message } from '@/lib/ui';

const ORDER = ['apply', 'identity', 'consent', 'photos', 'voice'] as const;

/**
 * Creator setup in the app: profile → ID + face scan → consent → photos → voice.
 * Same server checks and copy as the website's /onboarding (spec 4.1, Phase 1).
 */
export default function CreatorSetup() {
  const { session, loading } = useSession();
  const { lang, t } = useI18n();
  const T = t.onboarding;
  const [state, setState] = useState<Onboarding | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setState(await api<Onboarding>('/creator/onboarding'));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    api<Onboarding>('/creator/onboarding').then(setState, () => setFailed(true));
  }, [session]);

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const step = state?.step;
  const current =
    step === 'fan_account'
      ? 0
      : step === 'review' || step === 'rejected'
        ? 1
        : step === 'done'
          ? ORDER.length
          : ORDER.indexOf(step as (typeof ORDER)[number]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={s.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.common.close}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/creator'))}
            hitSlop={10}
            style={s.back}>
            <Ionicons name="chevron-back" size={24} color={colors.ink} />
          </Pressable>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={{ gap: 4 }}>
              <Text style={[s.title, headline(lang)]}>{T.title}</Text>
              <Text style={s.subtitle}>{T.subtitle}</Text>
            </View>

            {/* progress */}
            <View style={s.progress}>
              {T.stepsNav.map((label, i) => {
                const done = i < current;
                const active = i === current;
                return (
                  <View key={label} style={{ flex: 1, gap: 6 }}>
                    {active ? (
                      <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.bar} />
                    ) : (
                      <View style={[s.bar, { backgroundColor: done ? colors.mint : colors.line }]} />
                    )}
                    <Text
                      numberOfLines={1}
                      style={[s.barLabel, active && { color: colors.ink }, done && { color: colors.mint }]}>
                      {label}
                    </Text>
                  </View>
                );
              })}
            </View>

            {__DEV__ && (
              <View style={s.testMode}>
                <Ionicons name="flask-outline" size={15} color="#8a5a00" />
                <Text style={s.testModeText}>{T.testMode}</Text>
              </View>
            )}

            {failed && <Message tone="error" text={t.auth.errors.network} />}
            {!state && !failed && <View style={s.skeleton} />}

            {step === 'fan_account' && <NoticeStep kind="fanAccount" />}
            {step === 'apply' && <ApplyStep onDone={refresh} />}
            {step === 'identity' && state && <IdentityStep state={state} onDone={refresh} />}
            {step === 'review' && <NoticeStep kind="review" />}
            {step === 'rejected' && <NoticeStep kind="rejected" />}
            {step === 'consent' && state && <ConsentStep state={state} onDone={refresh} />}
            {step === 'photos' && state && <PhotosStep state={state} onChange={refresh} onDone={refresh} />}
            {step === 'voice' && state && <VoiceStep state={state} onDone={refresh} />}
            {step === 'done' && (
              <View style={s.done}>
                <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.doneIcon}>
                  <Ionicons name="checkmark" size={30} color={colors.white} />
                </LinearGradient>
                <Text style={[s.doneTitle, headline(lang)]}>{T.done.title}</Text>
                <Text style={s.doneBody}>{T.done.body}</Text>
                <View style={{ alignSelf: 'stretch', marginTop: 8 }}>
                  <Button title={t.common.continue} onPress={() => router.replace('/creator')} />
                </View>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  header: { paddingHorizontal: 12, paddingTop: 4 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 18 },
  title: { fontSize: 28, fontWeight: '800', color: colors.ink, letterSpacing: -0.5 },
  subtitle: { fontSize: 14.5, lineHeight: 20, color: colors.inkSoft },
  progress: { flexDirection: 'row', gap: 6 },
  bar: { height: 5, borderRadius: 3 },
  barLabel: { fontSize: 11, fontWeight: '700', color: '#a59cae' },
  testMode: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: 'rgba(255,181,71,0.16)',
    borderRadius: 14,
    padding: 12,
  },
  testModeText: { flex: 1, fontSize: 12.5, lineHeight: 17, color: '#8a5a00' },
  skeleton: { height: 320, borderRadius: 22, backgroundColor: colors.sand },
  done: { backgroundColor: colors.white, borderRadius: 22, padding: 22, alignItems: 'center', gap: 8 },
  doneIcon: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  doneTitle: { fontSize: 22, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  doneBody: { fontSize: 14.5, lineHeight: 21, color: colors.inkSoft, textAlign: 'center' },
});
