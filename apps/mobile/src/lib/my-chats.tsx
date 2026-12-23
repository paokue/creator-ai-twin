import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar } from './avatar';
import { isRead, useChatLine, useChats } from './chats';
import { useI18n } from './i18n';
import { creatorLook } from './preview-creators';
import { Receipt } from './receipt';
import { colors } from './theme';
import { SectionHeader } from './ui';

/** The signed-in fan's real conversations, live. `incoming` keeps only those whose last message came from the other side. */
export function MyChats({ title, incoming }: { title?: string; incoming?: boolean }) {
  const { lang, t } = useI18n();
  const { chats: all, typing } = useChats();
  const lineOf = useChatLine();

  if (!all) return <ActivityIndicator color={colors.coral} style={{ marginTop: 40 }} />;
  // A chat that was opened but has no message yet isn't listed.
  const chats = all.filter((c) => c.last_sender && !(incoming && c.last_sender === 'fan'));
  if (!chats.length) {
    return (
      <View style={s.empty}>
        <Text style={s.emptyTitle}>{incoming ? t.notifs.empty : t.chats.none}</Text>
        {!incoming && <Text style={s.emptyBody}>{t.chats.noneBody}</Text>}
      </View>
    );
  }
  const when = (v: string) => {
    const d = new Date(v);
    const today = d.toDateString() === new Date().toDateString();
    return d.toLocaleString(lang, today ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric' });
  };

  return (
    <View style={{ gap: 12 }}>
      <SectionHeader title={title ?? t.chats.yours} />
      <View style={s.list}>
        {chats.map((c, i) => {
          const line = lineOf(c);
          const look = creatorLook(t, c.creator_id, c.creator_name, c.avatar_url);
          const unread = c.unread > 0;
          // Nothing unread: a message from the other side has been read by the fan; the fan's own depends on the team.
          const read = c.last_sender !== 'fan' || isRead(c, c.last_message_at);
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={`${look.name}. ${line}`}
              onPress={() => router.push(`/chat/${c.id}`)}
              style={({ pressed }) => [s.row, i > 0 && s.divider, pressed && { backgroundColor: colors.sand }]}>
              <Avatar name={look.name} image={look.avatar} size={52} />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={s.line}>
                  <Text style={s.name} numberOfLines={1}>
                    {look.name}
                  </Text>
                  {c.last_message_at && <Text style={[s.time, unread && s.timeUnread]}>{when(c.last_message_at)}</Text>}
                </View>
                <View style={s.line}>
                  <Text style={[s.msg, unread && s.msgUnread, typing.has(c.id) && s.typing]} numberOfLines={1}>
                    {typing.has(c.id) ? t.chat.typing : line}
                  </Text>
                  {unread ? (
                    <View style={s.badge}>
                      <Text style={s.badgeText}>{c.unread > 99 ? '99+' : c.unread}</Text>
                    </View>
                  ) : (
                    <Receipt read={read} />
                  )}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  list: { backgroundColor: colors.white, borderRadius: 18, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ece5dc' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 15.5, fontWeight: '700', color: colors.ink },
  time: { fontSize: 12, color: '#857b8e' },
  timeUnread: { color: colors.coral, fontWeight: '700' },
  msg: { flex: 1, fontSize: 13.5, color: colors.inkSoft },
  typing: { color: colors.coral, fontWeight: '600' },
  msgUnread: { color: colors.ink, fontWeight: '600' },
  badge: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.white, fontSize: 11, fontWeight: '800' },
  empty: { alignItems: 'center', gap: 6, backgroundColor: colors.white, borderRadius: 18, paddingVertical: 40, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  emptyBody: { fontSize: 14, lineHeight: 20, color: colors.inkSoft, textAlign: 'center' },
});
