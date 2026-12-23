import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, AppState, Platform, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from './avatar';
import { useI18n } from './i18n';
import { getNotificationPrefs } from './notification-prefs';
import { creatorLook } from './preview-creators';
import { useSession } from './session';
import { supabase } from './supabase';
import { colors } from './theme';

export type Chat = {
  id: string;
  creator_id: string;
  creator_name: string;
  avatar_url: string | null;
  last_sender: string | null;
  last_kind: string | null;
  last_content: string | null;
  last_message_at: string | null;
  unread: number;
  /** Everything the fan sent up to here has been read. */
  team_last_read_at: string | null;
  /** The creator's AI answers here; otherwise the TwinMe team does. */
  ai_answers: boolean;
  /** The fan agreed that the creator can read this chat, and whether they were asked. */
  shared: boolean;
  sharing_decided: boolean;
};

type Value = {
  /** undefined while loading */
  chats: Chat[] | undefined;
  /** Chats with something unread (not the number of messages), for the tab badge. */
  unreadChats: number;
  /** Chats where an answer is being written right now. */
  typing: ReadonlySet<string>;
  refresh: () => void;
  /** Which chat is on screen right now: it gets no pop-up, and its messages count as read. */
  setViewing: (id: string | null) => void;
  isViewing: (id: string) => boolean;
};
const ChatsContext = createContext<Value | null>(null);

export function useChats() {
  const v = use(ChatsContext);
  if (!v) throw new Error('useChats must be used inside ChatsProvider');
  return v;
}

/** "TwinMe team: Hello", "Photo"… one line for lists and the pop-up. */
export function useChatLine() {
  const { t } = useI18n();
  return (c: Chat) => {
    const text = c.last_content ?? (c.last_kind === 'image' ? t.chat.photo : c.last_kind === 'voice_note' ? t.chat.voiceNote : t.chats.newChat);
    if (c.last_sender === 'fan') return `${t.chat.you}: ${text}`;
    return c.last_sender === 'team' ? `${t.chat.team}: ${text}` : text;
  };
}

/** Whether the other side has read a message the fan sent at `sentAt`. */
export const isRead = (chat: Chat | undefined, sentAt: string | null) =>
  Boolean(chat?.team_last_read_at && sentAt && Date.parse(sentAt) <= Date.parse(chat.team_last_read_at));

/** One live connection for the whole app: keeps the chat list and unread counts fresh and announces new messages. */
export function ChatsProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const userId = session?.user.id;
  const [state, setState] = useState<{ userId?: string; chats?: Chat[] }>({});
  const [alert, setAlert] = useState<Chat | null>(null);
  const viewing = useRef<string | null>(null);
  const [typing, setTyping] = useState<ReadonlySet<string>>(() => new Set());
  const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const showTyping = useCallback((id: string, on: boolean) => {
    const set = (chat: string, active: boolean) =>
      setTyping((prev) => {
        if (prev.has(chat) === active) return prev;
        const next = new Set(prev);
        if (active) next.add(chat);
        else next.delete(chat);
        return next;
      });
    clearTimeout(typingTimers.current.get(id));
    typingTimers.current.delete(id);
    // If the end never arrives (connection lost), the dots still stop.
    if (on) typingTimers.current.set(id, setTimeout(() => set(id, false), 45_000));
    set(id, on);
  }, []);

  const setViewing = useCallback((id: string | null) => {
    viewing.current = id;
  }, []);
  const isViewing = useCallback((id: string) => viewing.current === id, []);

  const load = useCallback(async () => {
    if (!userId) return undefined;
    const { data } = await supabase.rpc('my_conversations');
    if (data) setState({ userId, chats: data as Chat[] });
    return data as Chat[] | null;
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    // Row security means only this person's own messages arrive here.
    const channel = supabase
      .channel(`inbox-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async ({ new: m }) => {
        const list = await load();
        if (m.sender === 'fan' || viewing.current === m.conversation_id) return;
        const chat = list?.find((c) => c.id === m.conversation_id);
        if (!chat) return;
        const prefs = await getNotificationPrefs();
        if (prefs.popups) setAlert(chat);
        if (prefs.vibrate && Platform.OS !== 'web') Vibration.vibrate(150);
      })
      // The other side read the chat (ticks), is typing, or someone else answers from now on.
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations' }, ({ new: c }) => {
        showTyping(c.id, Boolean(c.ai_typing_at));
        void load();
      })
      // Loads on connect, and again after a dropped connection.
      .subscribe((status) => {
        if (status !== 'CLOSED') void load();
      });
    const app = AppState.addEventListener('change', (s) => s === 'active' && void load());
    return () => {
      app.remove();
      void supabase.removeChannel(channel);
    };
  }, [userId, load, showTyping]);

  // Another account's list is never shown, not even for a moment after switching.
  const chats = userId && state.userId === userId ? state.chats : undefined;
  const value = useMemo(
    () => ({ chats, unreadChats: chats?.filter((c) => c.unread > 0).length ?? 0, typing, refresh: () => void load(), setViewing, isViewing }),
    [chats, typing, load, setViewing, isViewing],
  );

  return (
    <ChatsContext.Provider value={value}>
      {children}
      {alert && userId && <MessageAlert key={`${alert.id}-${alert.last_message_at}`} chat={alert} onClose={() => setAlert(null)} />}
    </ChatsContext.Provider>
  );
}

/** Pop-up at the top of any screen. Tap to open the chat; closes by itself. */
function MessageAlert({ chat, onClose }: { chat: Chat; onClose: () => void }) {
  const { t } = useI18n();
  const line = useChatLine()(chat);
  const look = creatorLook(t, chat.creator_id, chat.creator_name, chat.avatar_url);
  const insets = useSafeAreaInsets();
  const [y] = useState(() => new Animated.Value(-140));
  const close = useRef(onClose);

  useEffect(() => {
    const native = Platform.OS !== 'web';
    Animated.spring(y, { toValue: 0, useNativeDriver: native, bounciness: 4 }).start();
    const timer = setTimeout(
      () => Animated.timing(y, { toValue: -160, duration: 200, useNativeDriver: native }).start(() => close.current()),
      5000,
    );
    return () => clearTimeout(timer);
  }, [y]);

  return (
    <Animated.View style={[s.wrap, { top: insets.top + 8, transform: [{ translateY: y }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${look.name}. ${line}`}
        onPress={() => {
          onClose();
          router.push(`/chat/${chat.id}`);
        }}
        style={s.card}>
        <Avatar name={look.name} image={look.avatar} size={42} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.title} numberOfLines={1}>
            {look.name}
          </Text>
          <Text style={s.body} numberOfLines={2}>
            {line}
          </Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t.common.cancel} onPress={onClose} hitSlop={8} style={s.x}>
        <Ionicons name="close" size={18} color={colors.inkSoft} />
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    maxWidth: 480,
    marginHorizontal: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 18,
    shadowColor: colors.ink,
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  card: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12, paddingVertical: 12 },
  title: { fontSize: 15, fontWeight: '700', color: colors.ink },
  body: { fontSize: 13.5, lineHeight: 18, color: colors.inkSoft },
  x: { padding: 14 },
});
