import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export type GoogleResult = 'signed_in' | 'cancelled';

let googleOpen = false;
/** Google's answer is handled below; on Android it also opens the auth/callback screen, which must leave it alone. */
export const isGoogleOpen = () => googleOpen;

/**
 * Where Google sign-in comes back to. In Expo Go this holds the Mac's address, and Supabase refuses a bare
 * IP number (it sends people to the Site URL instead). iOS only matches the scheme and never opens the
 * host, so any name works there. Builds of our own use twinme:// and are left alone.
 */
function returnUrl() {
  const url = Linking.createURL('auth/callback');
  return Platform.OS === 'ios' ? url.replace(/^(exps?:\/\/)\d+(?:\.\d+){3}(?=[:/])/, '$1localhost') : url;
}

/**
 * Google sign-in through Supabase (PKCE): open Google in the system auth browser,
 * then exchange the returned code for a session. Works in Expo Go and dev builds.
 */
export async function signInWithGoogle(): Promise<GoogleResult> {
  const redirectTo = returnUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) throw error ?? new Error('Google sign-in is unavailable');

  googleOpen = true;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo).finally(() => setTimeout(() => (googleOpen = false), 1000));
  if (result.type !== 'success') return 'cancelled';

  const { queryParams } = Linking.parse(result.url);
  const code = typeof queryParams?.code === 'string' ? queryParams.code : null;
  if (!code) throw new Error(String(queryParams?.error_description ?? "Google sign-in didn't complete"));

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
  return 'signed_in';
}
