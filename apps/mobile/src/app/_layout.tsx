import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { CallsProvider } from '@/lib/calls';
import { ChatsProvider } from '@/lib/chats';
import { I18nProvider } from '@/lib/i18n';
import { MeProvider } from '@/lib/me';
import { MarksProvider } from '@/lib/marks';
import { SessionProvider } from '@/lib/session';
import { colors } from '@/lib/theme';

// Keep the native splash up until the first screen decides where to go (see index.tsx).
SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ fade: true, duration: 450 });

export default function RootLayout() {
  // Safety net for deep links that skip index.tsx.
  useEffect(() => {
    const t = setTimeout(() => SplashScreen.hide(), 3000);
    return () => clearTimeout(t);
  }, []);

  return (
    <I18nProvider>
    <SessionProvider>
    <MeProvider>
    <MarksProvider>
    <ChatsProvider>
    <CallsProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream }, animation: 'fade' }} />
    </CallsProvider>
    </ChatsProvider>
    </MarksProvider>
    </MeProvider>
    </SessionProvider>
    </I18nProvider>
  );
}
