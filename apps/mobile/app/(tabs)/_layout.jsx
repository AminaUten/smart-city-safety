import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NAV_ITEMS, useFavorites, useT } from '@jaryq/shared';
import { useTheme, fontFor } from '../../styles/theme.js';
import { Icon } from '../../components/ui/Icon.jsx';
import { haptic } from '../../services/platform.js';

/** Tab bar built from the shared NAV_ITEMS — mirrors the web bottom nav. */
function TabBar({ state, navigation }) {
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { favorites } = useFavorites();
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom, height: theme.layout.bottomNavHeight + insets.bottom, backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      {state.routes.map((route, index) => {
        const item = NAV_ITEMS.find((n) => n.mobileRoute === route.name);
        if (!item) return null;
        const active = state.index === index;
        const color = active ? theme.colors.accentStrong : theme.colors.muted;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t(`nav.${item.id}`)}
            onPress={() => {
              haptic.tap();
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!active && !event.defaultPrevented) navigation.navigate(route.name);
            }}
            style={styles.item}
          >
            <View style={[styles.iconWrap, active && { backgroundColor: theme.colors.accentSoft }]}>
              <Icon name={item.icon} size={21} color={color} />
              {item.id === 'saved' && favorites.length > 0 && (
                <View style={[styles.count, { backgroundColor: theme.colors.accent }]}>
                  <Text style={[fontFor(theme, 'extrabold'), { fontSize: 10, color: theme.colors.onAccent }]}>{favorites.length}</Text>
                </View>
              )}
            </View>
            <Text style={[fontFor(theme, 'bold'), { fontSize: 11, color }]} numberOfLines={1}>{t(`nav.${item.id}`)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="route" />
      <Tabs.Screen name="saved" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  iconWrap: { paddingHorizontal: 14, paddingVertical: 3, borderRadius: 999 },
  count: { position: 'absolute', top: -3, right: 4, minWidth: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
});
