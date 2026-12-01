import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  useAuth, startSignIn, startRegistration, confirmCode, resendVerification, cancelVerification,
  formatNationalInput, isValidKzPhone, formatPhone, describeAuth, getConfig, useT, errorText,
} from '@jaryq/shared';
import { Screen } from '../ui/Screen.jsx';
import { Button, Field, Notice, Txt } from '../ui/primitives.jsx';
import { useTheme, fontFor } from '../../styles/theme.js';
import { haptic } from '../../services/platform.js';

function DemoAuthNotice() {
  const t = useT();
  if (!describeAuth().isDemo) return null;
  return <Notice tone="demo" title={t('auth.demoTitle')}>{t('auth.demoText')}</Notice>;
}

function PhoneField({ value, onChange, error }) {
  const t = useT();
  return (
    <Field label={t('auth.phone')} prefix={getConfig().auth.countryCode} keyboardType="phone-pad" textContentType="telephoneNumber"
      placeholder="701 234 56 78" value={formatNationalInput(value)} onChangeText={onChange} error={error} hint={t('auth.phoneHint')} />
  );
}

export function LoginForm() {
  const t = useT();
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setLoading(true); setError(null);
    try { await startSignIn(phone); router.replace('/auth/verify'); } catch (e) { setError(e); haptic.warning(); } finally { setLoading(false); }
  };
  return (
    <Screen title={t('auth.signIn')} subtitle={t('auth.withPhone')} close inset={false}>
      <DemoAuthNotice />
      <PhoneField value={phone} onChange={setPhone} error={error?.code === 'invalid-phone' ? errorText(error) : null} />
      {error && error.code !== 'invalid-phone' && (
        <Notice tone="danger" action={error.code === 'not-found' && <Txt variant="caption" color="accentStrong" onPress={() => router.replace('/auth/register')}>{t('auth.createInstead')}</Txt>}>{errorText(error)}</Notice>
      )}
      <Button size="lg" block loading={loading} disabled={!isValidKzPhone(phone)} onPress={submit}>{t('auth.sendCode')}</Button>
      <Txt variant="caption" color="textSecondary" style={{ textAlign: 'center' }}>
        {t('auth.newHere')} <Txt variant="caption" color="accentStrong" onPress={() => router.replace('/auth/register')}>{t('auth.createAccount')}</Txt>
      </Txt>
    </Screen>
  );
}

export function RegisterForm() {
  const t = useT();
  const router = useRouter();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setLoading(true); setError(null);
    try { await startRegistration(name, phone); router.replace('/auth/verify'); } catch (e) { setError(e); haptic.warning(); } finally { setLoading(false); }
  };
  return (
    <Screen title={t('auth.createAccount')} subtitle={t('auth.createSub')} close inset={false}>
      <DemoAuthNotice />
      <Field label={t('auth.name')} placeholder="Aigerim" value={name} onChangeText={setName} maxLength={60} textContentType="givenName" error={error?.code === 'invalid-name' ? errorText(error) : null} />
      <PhoneField value={phone} onChange={setPhone} error={error?.code === 'invalid-phone' ? errorText(error) : null} />
      {error && !['invalid-phone', 'invalid-name'].includes(error.code) && (
        <Notice tone="danger" action={error.code === 'exists' && <Txt variant="caption" color="accentStrong" onPress={() => router.replace('/auth/login')}>{t('auth.signInInstead')}</Txt>}>{errorText(error)}</Notice>
      )}
      <Button size="lg" block loading={loading} disabled={name.trim().length < 2 || !isValidKzPhone(phone)} onPress={submit}>{t('auth.continue')}</Button>
      <Txt variant="caption" color="textSecondary" style={{ textAlign: 'center' }}>
        {t('auth.haveAccount')} <Txt variant="caption" color="accentStrong" onPress={() => router.replace('/auth/login')}>{t('auth.signIn')}</Txt>
      </Txt>
    </Screen>
  );
}

export function VerifyForm() {
  const t = useT();
  const theme = useTheme();
  const router = useRouter();
  const { pending } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(30);
  const inputRef = useRef(null);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const tm = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(tm);
  }, [cooldown]);

  if (!pending) {
    return (
      <Screen title={t('auth.verifyTitle')} close inset={false}>
        <Notice tone="danger">{t('auth.expired')}</Notice>
        <Button onPress={() => router.replace('/auth/login')}>{t('auth.backToSignIn')}</Button>
      </Screen>
    );
  }

  const submit = async (value = code) => {
    setLoading(true); setError(null);
    try {
      await confirmCode(value);
      haptic.success();
      router.dismissAll?.();
      router.navigate('/profile');
    } catch (e) {
      setError(errorText(e)); setCode(''); haptic.warning();
    } finally { setLoading(false); }
  };

  return (
    <Screen title={t('auth.verifyTitle')} subtitle={t('auth.sentTo', { phone: formatPhone(pending.phone) })} close inset={false}>
      {pending.isDemo && <Notice tone="demo" title={t('auth.demoCode', { code: pending.demoCode })}>{t('auth.demoCodeText')}</Notice>}
      <Pressable onPress={() => inputRef.current?.focus()} accessibilityLabel={t('auth.codeLabel')}>
        <View style={styles.boxes}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.box, { borderRadius: theme.radii.md, backgroundColor: theme.colors.surfaceAlt, borderColor: i === code.length ? theme.colors.accent : theme.colors.border }]}>
              <Txt variant="title">{code[i] || ''}</Txt>
            </View>
          ))}
        </View>
        <TextInput
          ref={inputRef}
          value={code}
          onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, 4); setCode(d); if (d.length === 4) submit(d); }}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          autoFocus
          maxLength={4}
          style={[styles.hiddenInput, fontFor(theme, 'regular')]}
        />
      </Pressable>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button size="lg" block loading={loading} disabled={code.length !== 4} onPress={() => submit()}>{t('auth.verify')}</Button>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt variant="caption" color={cooldown > 0 ? 'muted' : 'accentStrong'} onPress={cooldown > 0 ? undefined : async () => { await resendVerification(); setCooldown(30); }}>
          {cooldown > 0 ? t('auth.resendIn', { seconds: cooldown }) : t('auth.resend')}
        </Txt>
        <Txt variant="caption" color="accentStrong" onPress={async () => { await cancelVerification(); router.replace('/auth/login'); }}>{t('auth.changeNumber')}</Txt>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', gap: 10 },
  box: { flex: 1, height: 64, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  hiddenInput: { position: 'absolute', opacity: 0, width: '100%', height: '100%' },
});
