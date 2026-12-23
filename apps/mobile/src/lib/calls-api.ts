import AsyncStorage from '@react-native-async-storage/async-storage';
import { CURRENCIES, type Currency, DISCLOSURE, MEMBERSHIP, MONTHLY_SPENDING_MAX, type Membership, type MembershipList, MORNING_CALL_CREDITS, dictionaries, fmt, type Alarm, type AlarmInput, type AlarmList, type CallStep, type Locale, type Wallet } from '@twinme/shared';
import { ApiError, api } from './api';
import { fetchCreator } from './preview-creators';
import { supabase } from './supabase';

/**
 * Owner's decision (2026-12-17): screens and flow first, the real calls later. While this is on, morning calls and the wallet
 * live only on this device: nothing reaches the server, no money moves and nothing rings by itself.
 * EXPO_PUBLIC_MORNING_CALLS=live switches to the finished server side. Release builds never use the preview.
 */
export const CALLS_PREVIEW = __DEV__ && process.env.EXPO_PUBLIC_MORNING_CALLS !== 'live';
/** The "Preview call" button on morning calls: EXPO_PUBLIC_PREVIEW_CALL=true shows it. Never in release builds. */
export const SHOW_PREVIEW_CALL = __DEV__ && process.env.EXPO_PUBLIC_PREVIEW_CALL === 'true';
/** Memberships have no server side yet: in development they stay on this device, also when the calls are live. */
export const MEMBERSHIPS_PREVIEW = __DEV__;

/** Same paths and answers as the API, so the screens don't change when the real calls are switched on. */
export function callsApi<T>(path: string, init: { method?: string; body?: string } = {}): Promise<T> {
  return (path.startsWith('/subscriptions') ? MEMBERSHIPS_PREVIEW : CALLS_PREVIEW) ? (preview(path, init) as Promise<T>) : api<T>(path, init);
}

/** "Preview call" while the real calls are on (development only): a sample text in a ready-made voice, or silent if that fails. Free. */
export async function previewCallStep(step: string, creator: { id: string; name: string }, lang: Locale): Promise<CallStep> {
  if (step === 'intro' || step === 'heard') {
    try {
      return await api<CallStep>('/calls/sample', { method: 'POST', body: JSON.stringify({ creatorId: creator.id, step, lang }) });
    } catch (e) {
      console.warn('sample voice unavailable', e);
    }
  }
  return sampleCallStep(step, creator.name, lang);
}

function sampleCallStep(step: string, name: string, lang: Locale): CallStep {
  if (step === 'intro') return { state: 'ringing', text: DISCLOSURE[lang].spokenCallIntro(name) };
  if (step === 'heard') return { state: 'in_progress', text: fmt(dictionaries[lang].calls.sample, { name }) };
  return { state: 'completed' };
}

type Store = Pick<Wallet, 'balance' | 'monthlyLimit' | 'history'> & { alarms: Alarm[]; spent: { at: string; price: number }[]; memberships: Membership[] };
const EMPTY: Store = { balance: 0, monthlyLimit: MONTHLY_SPENDING_MAX, history: [], alarms: [], spent: [], memberships: [] };
const inMonth = (from: string) => {
  const d = new Date(from);
  d.setMonth(d.getMonth() + 1);
  return d.toISOString();
};
const PACKS: Wallet['packs'] = [
  { id: 'p30', credits: 30, price: 2500, currency: 'KRW' },
  { id: 'p70', credits: 70, price: 4900, currency: 'KRW' },
  { id: 'p300', credits: 300, price: 14900, currency: 'KRW' },
  { id: 'v30', credits: 30, price: 45000, currency: 'VND' },
  { id: 'v70', credits: 70, price: 89000, currency: 'VND' },
  { id: 'v300', credits: 300, price: 269000, currency: 'VND' },
];
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const refuse = (code: string) => new ApiError(code, code, 409);

function nextAt(time: string, days: number[]): string {
  const [h, m] = time.split(':').map(Number) as [number, number];
  const d = new Date();
  d.setHours(h, m, 0, 0);
  while (d.getTime() <= Date.now() || !days.includes(d.getDay() || 7)) d.setDate(d.getDate() + 1);
  return d.toISOString();
}

async function preview(path: string, { method = 'GET', body }: { method?: string; body?: string }): Promise<unknown> {
  const { data } = await supabase.auth.getSession();
  const key = `morning-calls-preview:${data.session?.user.id ?? ''}`;
  const saved = await AsyncStorage.getItem(key);
  const st: Store = { ...EMPTY, ...(saved ? (JSON.parse(saved) as Store) : {}) };
  const save = () => AsyncStorage.setItem(key, JSON.stringify(st));
  const input = body ? JSON.parse(body) : {};
  const [, area, id] = path.split('?')[0]!.split('/');
  const note = (delta: number, reason: string, at = new Date().toISOString()) => {
    st.balance += delta;
    st.history = [{ id: newId(), delta, reason, at }, ...st.history].slice(0, 50);
  };
  const month = new Date().toISOString().slice(0, 7);
  // Limits are in won and count both currencies together, like on the server.
  const pay = (amount: number, currency: Currency) => {
    const price = amount / CURRENCIES[currency].perWon;
    const spent = st.spent.filter((x) => x.at.startsWith(month));
    if (spent.reduce((n, x) => n + x.price, price) > st.monthlyLimit) throw refuse('monthly_spending');
    st.spent = [...spent, { at: new Date().toISOString(), price }];
  };
  // Memberships renew by themselves, with new credits each time; a cancelled one ends at its date.
  let renewed = false;
  st.memberships = st.memberships.flatMap((x) => {
    let m = x;
    while (Date.parse(m.renewsAt) <= Date.now()) {
      if (m.canceled) return [];
      note(MEMBERSHIP.credits, 'membership', m.renewsAt);
      m = { ...m, renewsAt: inMonth(m.renewsAt) };
      renewed = true;
    }
    return [m];
  });
  if (renewed) await save();

  if (area === 'subscriptions') {
    // Memberships saved before there were two currencies were in won.
    if (method === 'GET') return { memberships: st.memberships.map((m) => ({ ...m, currency: m.currency ?? 'KRW' })), prices: MEMBERSHIP.prices, credits: MEMBERSHIP.credits, test: true } satisfies MembershipList;
    if (method === 'POST') {
      if (st.memberships.some((x) => x.creatorId === input.creatorId)) throw refuse('already_member');
      const currency: Currency = input.currency;
      pay(MEMBERSHIP.prices[currency], currency);
      const k = await fetchCreator(input.creatorId);
      const now = new Date().toISOString();
      st.memberships = [...st.memberships, { creatorId: input.creatorId, creatorName: k?.display_name ?? '', avatarUrl: k?.avatar_url ?? null, since: now, renewsAt: inMonth(now), canceled: false, currency }];
      note(MEMBERSHIP.credits, 'membership');
    } else st.memberships = st.memberships.map((x) => (x.creatorId === id ? { ...x, canceled: Boolean(input.canceled) } : x));
    await save();
    return {};
  }

  if (area === 'alarms') {
    if (method === 'GET') {
      const alarms = st.alarms.map((a) => ({ ...a, nextAt: nextAt(a.time, a.days) })).sort((a, b) => a.time.localeCompare(b.time));
      return { alarms, balance: st.balance, cost: MORNING_CALL_CREDITS, test: true, available: true } satisfies AlarmList;
    }
    if (method === 'DELETE') st.alarms = st.alarms.filter((a) => a.id !== id);
    else {
      const { time, timezone, days, topic, active } = input as AlarmInput;
      if (active && st.balance < MORNING_CALL_CREDITS) throw refuse('need_credits');
      const change = { time, timezone, days, topic, active };
      if (id) st.alarms = st.alarms.map((a) => (a.id === id ? { ...a, ...change } : a));
      else {
        if (st.alarms.length >= 5) throw refuse('too_many_alarms');
        const k = await fetchCreator(input.creatorId);
        st.alarms = [...st.alarms, { id: newId(), creatorId: input.creatorId, creatorName: k?.display_name ?? '', avatarUrl: k?.avatar_url ?? null, nextAt: '', ...change }];
      }
    }
    await save();
    return {};
  }
  if (area === 'wallet') {
    if (method === 'GET') {
      return { balance: st.balance, cost: MORNING_CALL_CREDITS, test: true, canBuy: true, monthlyLimit: st.monthlyLimit, packs: PACKS, history: st.history } satisfies Wallet;
    }
    st.monthlyLimit = input.monthly;
    await save();
    return {};
  }
  if (area === 'checkout') {
    const pack = PACKS.find((p) => p.id === input.productId)!;
    pay(pack.price, pack.currency as Currency);
    note(pack.credits, 'purchase');
    await save();
    return { balance: st.balance };
  }
  // calls/<creator name>: the AI notice first, then the greeting and the credits, like the real call.
  const lang: Locale = input.lang;
  const name = decodeURIComponent(id ?? '');
  if (input.step === 'intro') {
    if (st.balance < MORNING_CALL_CREDITS) throw refuse('need_credits');
  }
  if (input.step === 'heard') {
    note(-MORNING_CALL_CREDITS, 'alarm');
    await save();
  }
  return sampleCallStep(input.step, name, lang);
}
