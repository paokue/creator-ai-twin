import { Platform, type TextStyle } from 'react-native';

/** Same "sunrise" palette as the web app. */
export const colors = {
  cream: '#fbf7f2',
  sand: '#f3ebe1',
  line: '#e8ddd0',
  ink: '#1d1626',
  inkSoft: '#5e5468',
  coral: '#ff5f45',
  amber: '#ffb547',
  plum: '#5b3b8c',
  mint: '#2fb985',
  white: '#ffffff',
  danger: '#d92d20',
};

export const sunrise = ['#ff5f45', '#ff8a4c', '#ffb547'] as const;

// System UI font: SF + Apple SD Gothic Neo on iOS, Noto Sans CJK on Android.
const SYSTEM_SANS = Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' });

export const fonts = { display: SYSTEM_SANS };

/** Headline style: heavy, upright system type. Hangul needs slightly tighter tracking than Latin. */
export function headline(lang: string): TextStyle {
  return { fontFamily: SYSTEM_SANS, fontWeight: '800', letterSpacing: lang === 'ko' ? -0.6 : -0.5 };
}
