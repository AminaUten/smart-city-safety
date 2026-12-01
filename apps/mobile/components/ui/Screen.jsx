import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../styles/theme.js';
import { IconButton, Txt } from './primitives.jsx';

/** Scrollable screen with the same header pattern as the web PanelPage. */
export function Screen({ title, subtitle, back, close, actions, children, scroll = true, inset = true, background = 'background' }) {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const Body = scroll ? ScrollView : View;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.colors[background] }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {(title || back || close) && (
        <View style={[styles.header, { paddingTop: inset ? insets.top + 8 : 16 }]}>
          {back && <IconButton icon="arrowLeft" label="Back" size="sm" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
          <View style={{ flex: 1 }}>
            {title && <Txt variant="heading">{title}</Txt>}
            {subtitle && <Txt variant="caption" color="muted">{subtitle}</Txt>}
          </View>
          {actions}
          {close && <IconButton icon="close" label="Close" size="sm" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
        </View>
      )}
      <Body
        style={{ flex: 1 }}
        contentContainerStyle={scroll ? { padding: 16, paddingTop: 4, gap: 12, paddingBottom: 32 } : undefined}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </Body>
    </KeyboardAvoidingView>
  );
}

export function LinkText({ onPress, children }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="link">
      <Txt variant="caption" color="accentStrong" style={{ fontFamily: undefined }}>{children}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
});
