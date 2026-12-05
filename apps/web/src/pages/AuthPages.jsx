/**
 * Authentication screens shown before the app: welcome, log in, create account,
 * confirm email, forgot password and set a new password. All talk to the Lumière API.
 */
import { useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  useAuth, registerAccount, signInWithPassword, confirmEmailCode, resendEmailCode, cancelVerification,
  requestPasswordReset, completePasswordReset, validateRegistrationForm, validateNewPassword, isValidEmail,
  useT, errorText, getConfig,
} from '@jaryq/shared';
import { PanelPage } from '../components/layout/Panel.jsx';
import { LanguageSelector } from '../components/layout/LanguageSelector.jsx';
import { Button, Notice, TextInput } from '../components/ui/primitives.jsx';
import { CodeInput, PasswordInput, PhoneInput, useCountdownTo } from '../components/ui/forms.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Logo, LogoMark } from '../components/ui/Logo.jsx';
import { useToast } from '../hooks/useToast.jsx';

/** Server errors with a `field` go next to that field; everything else is shown above the button. */
function useFormErrors() {
  const t = useT();
  const [fields, setFields] = useState({});
  const [general, setGeneral] = useState(null);
  const text = (err) => (err?.code === 'network' || err?.code === 'timeout' ? t('auth.serverDown') : errorText(err));
  return {
    fields,
    general,
    fieldText: (name) => (fields[name] ? t(`errors.${fields[name]}`) : null),
    setLocal(errs) { setFields(errs); setGeneral(null); return Object.keys(errs).length === 0; },
    fromServer(err) {
      if (err?.field && err.code) { setFields({ [err.field]: err.code }); setGeneral(null); } else { setFields({}); setGeneral({ code: err?.code, text: text(err) }); }
    },
    clear(name) { if (fields[name]) setFields(({ [name]: _, ...rest }) => rest); },
  };
}

/* ── Layout ───────────────────────────────────────────────────────────── */

export function AuthLayout() {
  const t = useT();
  const { pathname } = useLocation();
  const showTabs = pathname === '/login' || pathname === '/register';
  const { branding } = getConfig();
  return (
    <div className="auth-shell">
      <aside className="auth-brand">
        <div className="auth-brand__inner">
          <span className="auth-brand__flame"><LogoMark size={56} /></span>
          <h1>{t('auth.welcomeTitle')}</h1>
          <p>{t('auth.welcomeText')}</p>
          <ul className="auth-brand__features">
            <li><span><Icon name="siren" size={18} /></span>{t('sos.cardTitle')}</li>
            <li><span><Icon name="users" size={18} /></span>{t('contacts.title')}</li>
            <li><span><Icon name="route" size={18} /></span>{t('explore.planWalk')}</li>
          </ul>
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-card__top">
            <Logo size={26} />
            <LanguageSelector />
          </div>
          {showTabs && (
            <nav className="auth-tabs">
              <NavLink to="/login" replace className={({ isActive }) => (isActive ? 'is-active' : '')}>{t('auth.logIn')}</NavLink>
              <NavLink to="/register" replace className={({ isActive }) => (isActive ? 'is-active' : '')}>{t('auth.createAccount')}</NavLink>
            </nav>
          )}
          <Outlet />
        </div>
        <p className="auth-foot"><Icon name="shieldCheck" size={14} /> {t('auth.secureNote')} · {branding.name} {branding.version}</p>
      </main>
    </div>
  );
}

/** First screen: the two main options. */
export function WelcomePage() {
  const t = useT();
  return (
    <div className="auth-welcome">
      <span className="auth-welcome__flame"><LogoMark size={64} /></span>
      <h2>{t('auth.welcomeTitle')}</h2>
      <p>{t('auth.welcomeText')}</p>
      <div className="auth-welcome__buttons">
        <Link to="/register" className="btn btn--primary btn--lg btn--block">{t('auth.createAccount')}</Link>
        <Link to="/login" className="btn btn--secondary btn--lg btn--block">{t('auth.logIn')}</Link>
      </div>
    </div>
  );
}

function AuthTitle({ title, sub }) {
  return (
    <header className="auth-title">
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
    </header>
  );
}

/* ── Log in ───────────────────────────────────────────────────────────── */

export function LoginPage() {
  const t = useT();
  const navigate = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const errors = useFormErrors();

  const submit = async (e) => {
    e.preventDefault();
    const local = {};
    if (!isValidEmail(email)) local.email = 'invalid-email';
    if (!password) local.password = 'invalid-credentials';
    if (!errors.setLocal(local)) return;
    setLoading(true);
    try {
      const user = await signInWithPassword(email.trim(), password);
      toast.show(t('auth.welcome', { name: user.firstName }), { icon: 'check', tone: 'accent' });
      navigate('/', { replace: true });
    } catch (err) {
      setLoading(false);
      if (err.code === 'email-unverified') {
        toast.show(t('auth.unverified'), { icon: 'mail', duration: 4500 });
        navigate('/verify');
        return;
      }
      errors.fromServer(err);
    }
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <AuthTitle title={t('auth.loginTitle')} sub={t('auth.loginSub')} />
      <TextInput label={t('auth.email')} icon="mail" type="email" autoComplete="email" inputMode="email" autoCapitalize="none"
        placeholder={t('auth.emailPlaceholder')} value={email} onChange={(e) => { setEmail(e.target.value); errors.clear('email'); }}
        error={errors.fieldText('email')} autoFocus />
      <PasswordInput label={t('auth.password')} autoComplete="current-password" value={password}
        onChange={(e) => { setPassword(e.target.value); errors.clear('password'); }} error={errors.fieldText('password')} />
      <div className="form-row-end"><Link to="/forgot" className="link-btn">{t('auth.forgot')}</Link></div>
      {errors.general && <Notice tone="danger">{errors.general.text}</Notice>}
      <Button type="submit" variant="primary" size="lg" block loading={loading}>{t('auth.logIn')}</Button>
      <p className="form-footer">{t('auth.newHere')} <Link to="/register" replace>{t('auth.createAccount')}</Link></p>
    </form>
  );
}

/* ── Create account ───────────────────────────────────────────────────── */

const EMPTY_REG = { firstName: '', lastName: '', email: '', phone: '', password: '', confirmPassword: '' };

export function RegisterPage() {
  const t = useT();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_REG);
  const [loading, setLoading] = useState(false);
  const errors = useFormErrors();
  const set = (k) => (v) => { setForm((f) => ({ ...f, [k]: v })); errors.clear(k); };

  const submit = async (e) => {
    e.preventDefault();
    const clean = { ...form, firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim() };
    if (!errors.setLocal(validateRegistrationForm(clean))) return;
    setLoading(true);
    try {
      const { user } = await registerAccount(clean);
      if (user) {
        // No email confirmation on this server: straight into the app.
        toast.show(t('auth.welcome', { name: user.firstName }), { icon: 'check', tone: 'accent' });
        navigate('/', { replace: true });
      } else {
        navigate('/verify');
      }
    } catch (err) {
      errors.fromServer(err);
      setLoading(false);
    }
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <AuthTitle title={t('auth.registerTitle')} sub={t('auth.registerSub')} />
      <div className="form-grid">
        <TextInput label={t('auth.firstName')} autoComplete="given-name" value={form.firstName} maxLength={60}
          onChange={(e) => set('firstName')(e.target.value)} error={errors.fieldText('firstName')} autoFocus />
        <TextInput label={t('auth.lastName')} autoComplete="family-name" value={form.lastName} maxLength={60}
          onChange={(e) => set('lastName')(e.target.value)} error={errors.fieldText('lastName')} />
      </div>
      <TextInput label={t('auth.email')} icon="mail" type="email" autoComplete="email" inputMode="email" autoCapitalize="none"
        placeholder={t('auth.emailPlaceholder')} value={form.email} onChange={(e) => set('email')(e.target.value)}
        error={errors.fieldText('email')} />
      {errors.fields.email === 'email-taken' && <Link to="/login" className="link-btn form-inline-link">{t('auth.logIn')} →</Link>}
      <PhoneInput label={t('auth.phone')} value={form.phone} onChange={set('phone')} error={errors.fieldText('phone')} hint={t('auth.phoneHint')} autoComplete="tel" />
      <PasswordInput label={t('auth.password')} autoComplete="new-password" value={form.password}
        onChange={(e) => set('password')(e.target.value)} error={errors.fieldText('password')} hint={t('auth.passwordHint')} />
      <PasswordInput label={t('auth.confirmPassword')} autoComplete="new-password" value={form.confirmPassword}
        onChange={(e) => set('confirmPassword')(e.target.value)} error={errors.fieldText('confirmPassword')} />
      {errors.general && <Notice tone="danger">{errors.general.text}</Notice>}
      <Button type="submit" variant="primary" size="lg" block loading={loading}>{t('auth.createAccount')}</Button>
      <p className="form-footer">{t('auth.haveAccount')} <Link to="/login" replace>{t('auth.logIn')}</Link></p>
    </form>
  );
}

/* ── Email code (shared by verification and password reset) ───────────── */

/** Public demo build: accounts run in the browser, no email is sent (see browserBackend.js). */
const isBrowserDemo = () => getConfig().backend === 'browser';

function DevCodeNotice({ pending }) {
  const t = useT();
  if (!pending?.devCode) return null;
  // Public demo (no server): the code is shown here by design. Dev server without email: the developer note.
  const demo = isBrowserDemo();
  return (
    <Notice tone="demo" icon="info" title={t(demo ? 'auth.demoCodeTitle' : 'auth.devTitle')}>
      {t(demo ? 'auth.demoCodeText' : 'auth.devText', { code: pending.devCode })}
    </Notice>
  );
}

function ResendRow({ pending, onChangeEmail }) {
  const t = useT();
  const toast = useToast();
  const left = useCountdownTo(pending?.resendAt);
  const [busy, setBusy] = useState(false);
  const resend = async () => {
    setBusy(true);
    try {
      await resendEmailCode();
      toast.show(t('auth.resent'), { icon: 'mail' });
    } catch (err) {
      toast.show(errorText(err), { tone: 'demo', icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="form-footer form-footer--row">
      <button type="button" className="link-btn" disabled={left > 0 || busy} onClick={resend}>
        {left > 0 ? t('auth.resendIn', { seconds: left }) : t('auth.resend')}
      </button>
      <button type="button" className="link-btn" onClick={onChangeEmail}>{t('auth.changeEmail')}</button>
    </div>
  );
}

export function VerifyPage() {
  const t = useT();
  const { pending } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  if (!pending || pending.kind !== 'verify') return <Navigate to="/login" replace />;

  const submit = async (value = code) => {
    if (value.length !== 6 || loading) return;
    setLoading(true);
    setError(null);
    try {
      const user = await confirmEmailCode(value);
      toast.show(t('auth.welcome', { name: user.firstName }), { icon: 'check', tone: 'accent' });
      navigate('/', { replace: true });
    } catch (err) {
      setLoading(false);
      if (err.code === 'already-verified') {
        await cancelVerification();
        toast.show(errorText(err), { icon: 'info' });
        navigate('/login', { replace: true });
        return;
      }
      setError(err.code === 'network' ? t('auth.serverDown') : errorText(err));
      setCode('');
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <AuthTitle title={t('auth.verifyTitle')} sub={t(isBrowserDemo() ? 'auth.demoSentTo' : 'auth.sentTo', { email: pending.email })} />
      <DevCodeNotice pending={pending} />
      <CodeInput ref={inputRef} value={code} onChange={(v) => { setCode(v); setError(null); }} onComplete={submit} label={t('auth.codeLabel')} disabled={loading} />
      <p className="fine-print">{t(isBrowserDemo() ? 'auth.demoCodeHint' : 'auth.codeExpires')}</p>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button type="submit" variant="primary" size="lg" block loading={loading} disabled={code.length !== 6}>{t('auth.verify')}</Button>
      <ResendRow pending={pending} onChangeEmail={async () => { await cancelVerification(); navigate('/register', { replace: true }); }} />
    </form>
  );
}

/* ── Password recovery ────────────────────────────────────────────────── */

export function ForgotPasswordPage() {
  const t = useT();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const errors = useFormErrors();

  const submit = async (e) => {
    e.preventDefault();
    if (!errors.setLocal(isValidEmail(email) ? {} : { email: 'invalid-email' })) return;
    setLoading(true);
    try {
      await requestPasswordReset(email.trim());
      navigate('/reset');
    } catch (err) {
      errors.fromServer(err);
      setLoading(false);
    }
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <AuthTitle title={t('auth.forgotTitle')} sub={t('auth.forgotSub')} />
      <TextInput label={t('auth.email')} icon="mail" type="email" autoComplete="email" inputMode="email" autoCapitalize="none"
        placeholder={t('auth.emailPlaceholder')} value={email} onChange={(e) => { setEmail(e.target.value); errors.clear('email'); }}
        error={errors.fieldText('email')} autoFocus />
      {errors.general && <Notice tone="danger">{errors.general.text}</Notice>}
      <Button type="submit" variant="primary" size="lg" block loading={loading}>{t('auth.sendCode')}</Button>
      <p className="form-footer"><Link to="/login" replace>{t('auth.backToLogin')}</Link></p>
    </form>
  );
}

export function ResetPasswordPage() {
  const t = useT();
  const { pending } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const errors = useFormErrors();

  if (!pending || pending.kind !== 'reset') return <Navigate to="/forgot" replace />;

  const submit = async (e) => {
    e.preventDefault();
    const local = validateNewPassword(password, confirm);
    if (code.length !== 6) local.code = 'invalid-code';
    if (!errors.setLocal(local)) return;
    setLoading(true);
    try {
      await completePasswordReset(code, password);
      toast.show(t('auth.resetDone'), { icon: 'check', tone: 'accent' });
      navigate('/', { replace: true });
    } catch (err) {
      errors.fromServer(err);
      if (err.code === 'invalid-code' || err.code === 'code-expired') setCode('');
      setLoading(false);
    }
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <AuthTitle title={t('auth.resetTitle')} sub={t(isBrowserDemo() ? 'auth.demoResetSub' : 'auth.resetSub', { email: pending.email })} />
      <DevCodeNotice pending={pending} />
      <CodeInput value={code} onChange={(v) => { setCode(v); errors.clear('code'); }} label={t('auth.codeLabel')} />
      {errors.fieldText('code') && <span className="field__error" role="alert">{errors.fieldText('code')}</span>}
      <PasswordInput label={t('auth.newPassword')} autoComplete="new-password" value={password}
        onChange={(e) => { setPassword(e.target.value); errors.clear('password'); }} error={errors.fieldText('password')} hint={t('auth.passwordHint')} />
      <PasswordInput label={t('auth.confirmPassword')} autoComplete="new-password" value={confirm}
        onChange={(e) => { setConfirm(e.target.value); errors.clear('confirmPassword'); }} error={errors.fieldText('confirmPassword')} />
      {errors.general && <Notice tone="danger">{errors.general.text}</Notice>}
      <Button type="submit" variant="primary" size="lg" block loading={loading}>{t('auth.resetSubmit')}</Button>
      <ResendRow pending={pending} onChangeEmail={async () => { await cancelVerification(); navigate('/forgot', { replace: true }); }} />
    </form>
  );
}

export function NotFoundPage() {
  const t = useT();
  return (
    <PanelPage title={t('notFound.title')} back="/">
      <p className="muted-text">{t('notFound.text')}</p>
      <Link to="/" className="btn btn--primary btn--md">{t('place.backToMap')}</Link>
    </PanelPage>
  );
}
