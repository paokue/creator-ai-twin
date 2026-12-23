import { Redirect } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useI18n } from '@/lib/i18n';
import { hasOnboarded } from '@/lib/onboarding';
import { useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

/** Launch router: native splash stays visible until we know the destination. */
export default function Index() {
  const { session, loading } = useSession();
  const i18n = useI18n();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);

  useEffect(() => {
    hasOnboarded().then(setOnboarded);
  }, []);

  const ready = !loading && onboarded !== null && i18n.ready;
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.cream }} />;
  // Home is open to guests (features are locked there); first launch shows the welcome pages.
  if (!session && !onboarded) return <Redirect href="/welcome" />;
  return <Redirect href="/home" />;
}
