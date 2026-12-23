import Ionicons from '@expo/vector-icons/Ionicons';
import { CHAT_SHARING_VERSION, DISCLOSURE, fmt } from '@twinme/shared';
import type { ImageSource } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from './avatar';
import { useI18n } from './i18n';
import { supabase } from './supabase';
import { colors, headline } from './theme';
import { Button } from './ui';

type Sharing = { chatId: string; on: boolean; onChange: (on: boolean) => void };

/**
 * Conversation info, opened from the chat header. Carries the required AI disclosure (spec 12.1), so the chat itself
 * stays free of labels: keep the notice here and the header's info button.
 */
export function ChatInfo({ name, avatar, note, profile, sharing, onClose }: { name: string; avatar?: ImageSource | string; note?: string; profile?: string; sharing?: Sharing; onClose: () => void }) {
  const { lang, t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel={t.common.close} />
      <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.common.close} onPress={onClose} hitSlop={10} style={s.close}>
          <Ionicons name="close" size={24} color={colors.ink} />
        </Pressable>
        <Avatar name={name} image={avatar} size={76} />
        <Text accessibilityRole="header" style={[s.name, headline(lang)]}>{name}</Text>
        <Text style={s.body}>{DISCLOSURE[lang].chatNotice(name)}</Text>
        {note && <Text style={s.body}>{note}</Text>}
        {sharing && <SharingSwitch name={name} {...sharing} />}
        {profile && (
          <View style={{ alignSelf: 'stretch', marginTop: 8 }}>
            <Button title={t.chat.viewProfile} onPress={() => { onClose(); router.push(`/creator/${profile}`); }} />
          </View>
        )}
      </View>
    </Modal>
  );
}

/** Whether the creator may read this chat. Off until the fan turns it on here; every change is logged in the database. */
function SharingSwitch({ name, chatId, on, onChange }: Sharing & { name: string }) {
  const { t } = useI18n();
  const S = t.chat.share;
  const title = fmt(S.title, { name });
  const [next, setNext] = useState<boolean>(); // what is being saved
  const [failed, setFailed] = useState(false);

  async function change(value: boolean) {
    if (next !== undefined) return;
    setNext(value);
    setFailed(false);
    const { error } = await supabase.rpc('set_chat_sharing', { p_conversation: chatId, p_share: value, p_version: CHAT_SHARING_VERSION });
    if (error) setFailed(true);
    else onChange(value);
    setNext(undefined);
  }

  return (
    <View style={s.sharing}>
      <View style={s.sharingRow}>
        <Text style={s.sharingTitle}>{title}</Text>
        <Switch accessibilityLabel={title} value={next ?? on} disabled={next !== undefined} onValueChange={(v) => void change(v)} trackColor={{ true: colors.coral, false: '#d8cfc4' }} />
      </View>
      <Text style={s.sharingBody}>{fmt(S.body, { name })}</Text>
      {failed && (
        <Text accessibilityLiveRegion="polite" style={[s.sharingBody, { color: colors.danger }]}>
          {t.media.errors.other}
        </Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(29,22,38,0.45)' },
  sheet: { width: '100%', maxWidth: 520, alignSelf: 'center', alignItems: 'center', gap: 10, backgroundColor: colors.cream, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22 },
  close: { position: 'absolute', right: 18, top: 18, zIndex: 1 },
  name: { fontSize: 23, color: colors.ink },
  sharing: { alignSelf: 'stretch', backgroundColor: colors.white, borderRadius: 18, padding: 16, gap: 8, marginTop: 6 },
  sharingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sharingTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  sharingBody: { fontSize: 13, lineHeight: 18, color: colors.inkSoft },
  body: { fontSize: 15, lineHeight: 22, color: colors.inkSoft, textAlign: 'center' },
});
