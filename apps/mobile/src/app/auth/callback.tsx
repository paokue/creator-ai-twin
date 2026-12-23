import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { isGoogleOpen } from '@/lib/google';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

/** Where the link in the confirmation email opens the app. (Google sign-in handles its own answer in lib/google.ts.) */
export default function AuthCallback() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [fromEmail] = useState(() => Boolean(code) && !isGoogleOpen());

  useEffect(() => {
    if (!fromEmail) return;
    supabase.auth.exchangeCodeForSession(code!).then(
      // An error means another device signed up: the email is confirmed all the same, so they can sign in.
      ({ data, error }) => router.replace(error ? '/sign-in' : data.user?.user_metadata.account_type === 'creator' ? '/creator-setup' : '/home'),
      () => router.replace('/sign-in'),
    );
  }, [code, fromEmail]);

  if (!fromEmail) return <Redirect href="/" />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream }}>
      <ActivityIndicator color={colors.coral} />
    </View>
  );
}
