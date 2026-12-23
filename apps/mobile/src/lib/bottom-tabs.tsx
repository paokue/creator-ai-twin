import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChats } from './chats';
import { useI18n } from './i18n';
import { colors } from './theme';

type IconName = keyof typeof Ionicons.glyphMap;
export type TabKey = 'home' | 'chats' | 'notifications' | 'profile';

const TABS: { key: TabKey; href: '/home' | '/chats' | '/notifications' | '/profile'; on: IconName; off: IconName }[] = [
  { key: 'home', href: '/home', on: 'home', off: 'home-outline' },
  { key: 'chats', href: '/chats', on: 'chatbubbles', off: 'chatbubbles-outline' },
  { key: 'notifications', href: '/notifications', on: 'notifications', off: 'notifications-outline' },
  { key: 'profile', href: '/profile', on: 'settings', off: 'settings-outline' },
];

/** Space a screen should leave at the bottom so content clears the tab bar. */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  return { contentPad: 110 + insets.bottom, overlayBottom: 90 + insets.bottom };
}

/** Bottom navigation shared by Home, Chats, Notifications and Profile. Open to guests. */
export function BottomTabs({ active }: { active: TabKey }) {
  const { unreadChats } = useChats();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 10) }]} accessibilityRole="tablist">
      {TABS.map((tab) => {
        const on = tab.key === active;
        const count = tab.key === 'chats' ? unreadChats : 0;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.home.tabs[tab.key]}
            onPress={() => !on && router.replace(tab.href)}
            style={s.tab}>
            <View style={[s.icon, on && s.iconOn]}>
              <Ionicons name={on ? tab.on : tab.off} size={22} color={on ? colors.coral : '#9a90a3'} />
              {count > 0 && (
                <View style={s.badge}>
                  <Text style={s.badgeText}>{count > 9 ? '9+' : count}</Text>
                </View>
              )}
            </View>
            <Text style={[s.text, on && s.textOn]}>{t.home.tabs[tab.key]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: '#ece5dc',
    paddingTop: 10,
  },
  tab: { flex: 1, alignItems: 'center', gap: 3 },
  icon: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  iconOn: { backgroundColor: 'rgba(255,95,69,0.12)' },
  text: { fontSize: 11, fontWeight: '600', color: colors.inkSoft },
  textOn: { color: colors.coral, fontWeight: '800' },
  badge: {
    position: 'absolute',
    top: -2,
    right: 6,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.coral,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.white, fontSize: 9, fontWeight: '800' },
});
