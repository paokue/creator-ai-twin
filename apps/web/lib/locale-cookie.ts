/** Remember the visitor's language for bare URLs (read by proxy.ts). */
export function saveLocaleCookie(locale: string) {
  document.cookie = `NEXT_LOCALE=${locale}; path=/; max-age=31536000; samesite=lax`;
}
