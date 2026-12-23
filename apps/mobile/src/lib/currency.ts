import AsyncStorage from '@react-native-async-storage/async-storage';
import { INTL_LOCALE, CURRENCIES, DEFAULT_CURRENCY, type Currency, type Locale } from '@twinme/shared';
import { useSyncExternalStore } from 'react';

/** The currency this phone shows prices in and buys with. Vietnamese dong until the fan picks another. */
const KEY = 'twinme.currency';
let currency: Currency = DEFAULT_CURRENCY;
let picked = false;
const listeners = new Set<() => void>();

AsyncStorage.getItem(KEY)
  .then((saved) => {
    if (picked || !saved || !(saved in CURRENCIES)) return;
    currency = saved as Currency;
    listeners.forEach((l) => l());
  })
  .catch(() => {});

export function setCurrency(next: Currency) {
  picked = true;
  currency = next;
  listeners.forEach((l) => l());
  void AsyncStorage.setItem(KEY, next).catch(() => {});
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const read = () => currency;
export const useCurrency = () => useSyncExternalStore(subscribe, read, read);

/** Dong and won have no smaller unit, so amounts are whole numbers. */
export const money = (amount: number, unit: Currency, lang: Locale) =>
  new Intl.NumberFormat(INTL_LOCALE[lang], { style: 'currency', currency: unit, maximumFractionDigits: 0 }).format(amount);
