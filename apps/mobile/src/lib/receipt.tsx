import Ionicons from '@expo/vector-icons/Ionicons';
import { useI18n } from './i18n';
import { colors } from './theme';

/** One grey tick: sent. Two coloured ticks: read. */
export function Receipt({ read }: { read: boolean }) {
  const { t } = useI18n();
  return (
    <Ionicons
      name={read ? 'checkmark-done' : 'checkmark'}
      size={16}
      color={read ? colors.coral : '#857b8e'}
      accessibilityLabel={read ? t.chat.read : t.chat.sent}
    />
  );
}
