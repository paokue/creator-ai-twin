import type { CreatorPermission, IdentitySystem, MaterialKind, Personality } from '@twinme/shared';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError, api } from './api';
import { useI18n } from './i18n';
import { colors, headline } from './theme';

type System = {
  allowed: boolean;
  needs: CreatorPermission[];
  missing: string[];
  connected: boolean;
  state: 'none' | 'processing' | 'ready' | 'failed';
  changed: boolean;
  error: string | null;
  builtFrom: number;
  builtAt: string | null;
};
export type Material = { id: string; kind: MaterialKind; title: string | null; content: string };
/** GET /creator/identity (identityState in apps/web/lib/identity.ts). */
export type IdentityState = {
  profile: { professionalName: string; avatarUrl: string | null; category: string | null; languages: string[]; approvedTopics: string[]; topicsToAvoid: string[] };
  status: string;
  onHold: boolean;
  permissions: Record<CreatorPermission, { granted: boolean; at: string | null }>;
  materials: Material[];
  systems: Record<IdentitySystem, System>;
  learned: Personality | null;
  publish: { status: 'pending' | 'approved' | 'rejected'; at: string; note: string | null } | null;
};

export const identityApi = (path = '', method = 'GET', body?: object) =>
  api<IdentityState>(`/creator/identity${path}`, { method, body: body && JSON.stringify(body) });

/** What went wrong, in the creator's words. */
export function useIdentityError() {
  const { t } = useI18n();
  const E = t.identity.errors;
  return (e: unknown) => {
    const code = typeof e === 'string' ? e : e instanceof ApiError ? e.code : '';
    return E[(code in E ? code : 'other') as keyof typeof E];
  };
}

/** Asks first. `onConfirm` runs while the button shows progress; an error keeps the dialog open. */
export function ConfirmDialog({ title, body, action, danger, onConfirm, onClose }: { title: string; body: string; action: string; danger?: boolean; onConfirm: () => Promise<void>; onClose: () => void }) {
  const { lang, t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function run() {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm();
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.center}>
        <Pressable style={[StyleSheet.absoluteFill, s.backdrop]} onPress={onClose} accessibilityLabel={t.common.cancel} />
        <View style={s.card} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={[s.title, headline(lang)]}>{title}</Text>
          <Text style={s.body}>{body}</Text>
          {failed && <Text accessibilityLiveRegion="polite" style={[s.body, { color: colors.danger }]}>{t.identity.errors.other}</Text>}
          <View style={s.actions}>
            <Pressable accessibilityRole="button" onPress={onClose} style={[s.btn, { backgroundColor: colors.sand }]}>
              <Text style={[s.btnText, { color: colors.ink }]}>{t.common.cancel}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ busy }} disabled={busy} onPress={() => void run()} style={[s.btn, { backgroundColor: danger ? colors.danger : colors.ink, opacity: busy ? 0.6 : 1 }]}>
              <Text style={[s.btnText, { color: colors.white }]}>{busy ? t.common.busy : action}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  backdrop: { backgroundColor: 'rgba(29,22,38,0.45)' },
  card: { width: '100%', maxWidth: 360, backgroundColor: colors.white, borderRadius: 24, padding: 22, gap: 8 },
  title: { fontSize: 20, color: colors.ink, textAlign: 'center' },
  body: { fontSize: 14.5, lineHeight: 21, color: colors.inkSoft, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  btn: { flex: 1, minHeight: 48, borderRadius: 99, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  btnText: { fontSize: 15.5, fontWeight: '700', textAlign: 'center' },
});
