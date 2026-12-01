import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useAssistant, sendAssistantMessage, resetConversation, runAssistantAction, describeAssistant, formatTime,
  useT, useAppState, messageText, actionLabel, quickReplyModel, quickActionModels, maybeT,
} from '@jaryq/shared';
import { useTheme, fontFor } from '../styles/theme.js';
import { Icon, LogoMark } from '../components/ui/Icon.jsx';
import { Badge, Chip, IconButton, RichText, Txt } from '../components/ui/primitives.jsx';
import { callNumber, haptic } from '../services/platform.js';

const ACTION_ICON = { call: 'phone', 'route-to': 'navigation', 'select-place': 'pin', 'open-planner': 'route', 'show-filter': 'layers', 'show-layer': 'layers' };

function TypingDots({ color }) {
  const [n, setN] = useState(0);
  useEffect(() => { const t = setInterval(() => setN((x) => (x + 1) % 3), 350); return () => clearInterval(t); }, []);
  return (
    <View style={{ flexDirection: 'row', gap: 4, paddingVertical: 4 }}>
      {[0, 1, 2].map((i) => <View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color, opacity: i === n ? 1 : 0.3 }} />)}
    </View>
  );
}

export default function AssistantScreen() {
  const theme = useTheme();
  const t = useT();
  const lang = useAppState((s) => s.language);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { messages, status, error } = useAssistant();
  const [text, setText] = useState('');
  const scrollRef = useRef(null);
  const info = describeAssistant();

  useEffect(() => { setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50); }, [messages.length, status]);

  const send = (value) => {
    const v = (value ?? text).trim();
    if (!v) return;
    haptic.tap();
    sendAssistantMessage(v);
    setText('');
  };

  const onAction = async (action) => {
    haptic.tap();
    const res = await runAssistantAction(action);
    if (res.call) callNumber(res.call);
    if (res.navigate === 'place') { router.back(); router.push(`/place/${encodeURIComponent(res.placeId)}`); }
    if (res.navigate === 'planner') { router.back(); router.navigate('/route'); }
  };

  const onlyWelcome = messages.length <= 1;
  const last = messages[messages.length - 1];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { borderColor: theme.colors.border, paddingTop: Platform.OS === 'android' ? insets.top + 8 : 14 }]}>
        <View style={[styles.avatar, { backgroundColor: theme.colors.surfaceSunken, shadowColor: theme.colors.flameOuter }]}><LogoMark size={24} colors={theme.colors} /></View>
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong">{t('assistant.name')}</Txt>
          <Txt variant="caption" color="muted" style={{ fontSize: 12 }} numberOfLines={1}>{t(info.labelKey)}</Txt>
        </View>
        {info.isDemo && <Badge tone="demo">{t('common.demo')}</Badge>}
        <IconButton icon="refresh" label={t('assistant.newConversation')} size="sm" variant="ghost" onPress={resetConversation} />
        <IconButton icon="close" label={t('assistant.close')} size="sm" variant="ghost" onPress={() => router.back()} />
      </View>

      <ScrollView ref={scrollRef} style={{ flex: 1, backgroundColor: theme.colors.surfaceAlt }} contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
        {messages.map((m) => {
          const user = m.role === 'user';
          return (
            <View key={m.id} style={{ alignItems: user ? 'flex-end' : 'flex-start', gap: 3 }}>
              <View style={[styles.bubble, user
                ? { backgroundColor: theme.colors.primaryDeep, borderBottomRightRadius: 6 }
                : { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: 6 }]}>
                <RichText text={messageText(m, lang)} color={user ? theme.colors.onPrimary : theme.colors.text} />
                {m.actions?.length > 0 && (
                  <View style={styles.actions}>
                    {m.actions.map((a, i) => {
                      const call = a.type === 'call';
                      return (
                        <Pressable key={i} onPress={() => onAction(a)} style={[styles.pill, {
                          borderColor: call ? theme.colors.danger : theme.colors.accent,
                          backgroundColor: call ? theme.colors.dangerSoft : theme.colors.accentSoft,
                        }]}>
                          <Icon name={ACTION_ICON[a.type] || 'chevronRight'} size={13} color={call ? theme.colors.danger : theme.colors.accentStrong} />
                          <Txt variant="caption" style={[fontFor(theme, 'bold'), { fontSize: 12, color: call ? theme.colors.danger : theme.colors.accentStrong }]}>{actionLabel(a)}</Txt>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
              <Txt variant="caption" color="muted" style={{ fontSize: 10, paddingHorizontal: 6 }}>{formatTime(m.createdAt)}</Txt>
            </View>
          );
        })}
        {status === 'thinking' && (
          <View style={[styles.bubble, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: StyleSheet.hairlineWidth, alignSelf: 'flex-start' }]}>
            <TypingDots color={theme.colors.muted} />
          </View>
        )}
        {error && <Txt variant="caption" color="danger">{maybeT(error)}</Txt>}
        {onlyWelcome && (
          <View style={styles.grid}>
            {quickActionModels().map((q) => (
              <Pressable key={q.id} onPress={() => send(q.prompt)} style={[styles.quick, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radii.md }]}>
                <Icon name={q.icon} size={18} color={theme.colors.accent} />
                <Txt variant="caption" style={{ flex: 1, fontSize: 13 }}>{q.label}</Txt>
              </Pressable>
            ))}
          </View>
        )}
        {!onlyWelcome && last?.role === 'assistant' && last.quickReplies?.length > 0 && status !== 'thinking' && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {last.quickReplies.map((id) => { const q = quickReplyModel(id); return <Chip key={id} onPress={() => send(q.prompt)}>{q.label}</Chip>; })}
          </View>
        )}
      </ScrollView>

      <View style={[styles.composer, { borderColor: theme.colors.border, paddingBottom: insets.bottom + 10 }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('assistant.placeholder')}
          placeholderTextColor={theme.colors.muted}
          onSubmitEditing={() => send()}
          returnKeyType="send"
          maxLength={500}
          style={[fontFor(theme, 'regular'), styles.input, { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border, color: theme.colors.text }]}
        />
        <Pressable onPress={() => send()} disabled={!text.trim() || status === 'thinking'} accessibilityLabel={t('assistant.send')}
          style={[styles.send, { backgroundColor: theme.colors.accent, opacity: !text.trim() || status === 'thinking' ? 0.4 : 1 }]}>
          <Icon name="send" size={18} color={theme.colors.onPrimary} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.5, shadowRadius: 10 },
  bubble: { maxWidth: '88%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 30, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quick: { width: '48%', flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderWidth: StyleSheet.hairlineWidth },
  composer: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, height: 44, borderRadius: 22, borderWidth: 1.5, paddingHorizontal: 14, fontSize: 14 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
