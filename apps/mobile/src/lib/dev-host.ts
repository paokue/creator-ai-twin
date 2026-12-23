import Constants from 'expo-constants';
import { Platform } from 'react-native';

const LOCAL = /^(https?:\/\/)(localhost|127\.0\.0\.1|10(?:\.\d+){3}|192\.168(?:\.\d+){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d+){2})(?=[:/]|$)/;

/**
 * Development only: a local server address is swapped for the computer this app was loaded from, so a new Wi-Fi
 * doesn't cut the phone off. Deployed (non-local) addresses and release builds are never changed.
 */
export function devHost(url: string): string {
  if (!__DEV__) return url;
  // In a browser: the computer the page came from (often localhost).
  const host = Platform.OS === 'web' ? globalThis.location?.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
  return host && LOCAL.test(`http://${host}`) ? url.replace(LOCAL, `$1${host}`) : url;
}
