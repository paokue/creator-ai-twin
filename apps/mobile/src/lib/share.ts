import { Platform, Share } from 'react-native';
import { SITE } from './api';

/** Opens the phone's share sheet with the creator's public page. Browsers without one get the link copied. */
export async function shareCreator(handle: string, text: string): Promise<'done' | 'copied'> {
  const url = `${SITE}/c/${handle}`;
  if (Platform.OS !== 'web') {
    // Android only shares the message, so the link goes inside it.
    await Share.share(Platform.OS === 'ios' ? { message: text, url } : { message: `${text}\n${url}` });
    return 'done';
  }
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text, url });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') throw e; // closed without sharing
    }
    return 'done';
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}
