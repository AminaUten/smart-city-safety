/**
 * Form controls for accounts and trusted contacts: password with show/hide, international phone
 * number with a country-code picker, and a 6-digit one-time-code input.
 */
import { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { PHONE_COUNTRIES, DEFAULT_PHONE_COUNTRY, parseE164, toE164Intl, getPhoneCountry, useT } from '@jaryq/shared';
import { Icon } from './Icon.jsx';
import { TextInput } from './primitives.jsx';

export const PasswordInput = forwardRef(function PasswordInput(props, ref) {
  const t = useT();
  const [visible, setVisible] = useState(false);
  return (
    <TextInput
      ref={ref}
      icon="lock"
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      spellCheck={false}
      {...props}
      suffix={(
        <button type="button" className="field__toggle" onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')} aria-pressed={visible}>
          <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
        </button>
      )}
    />
  );
});

/**
 * value / onChange use E.164 ("+77011234567"). The country picker and the national part are local state,
 * so typing is never re-formatted under the cursor.
 */
export function PhoneInput({ label, value, onChange, error, hint, autoComplete = 'tel-national', id, onBlur }) {
  const t = useT();
  const autoId = useId();
  const inputId = id || autoId;
  const msgId = `${inputId}-msg`;
  const [country, setCountry] = useState(() => (value ? parseE164(value).country?.id : null) || DEFAULT_PHONE_COUNTRY);
  const [national, setNational] = useState(() => (value ? parseE164(value).national : ''));
  const lastEmitted = useRef(value || '');

  // Follow outside changes (e.g. the form was reset or opened for editing another contact).
  useEffect(() => {
    if ((value || '') === lastEmitted.current) return;
    lastEmitted.current = value || '';
    const parsed = value ? parseE164(value) : { country: null, national: '' };
    if (parsed.country) setCountry(parsed.country.id);
    setNational(parsed.national);
  }, [value]);

  const emit = (c, n) => {
    const e164 = n.trim() ? toE164Intl(c, n) : '';
    lastEmitted.current = e164;
    onChange(e164);
  };

  const c = getPhoneCountry(country);
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      {label && <label className="field__label" htmlFor={inputId}>{label}</label>}
      <span className="field__control phone-input">
        <select className="phone-input__country" value={country} aria-label={t('auth.country')}
          onChange={(e) => { setCountry(e.target.value); emit(e.target.value, national); }}>
          {PHONE_COUNTRIES.map((x) => <option key={x.id} value={x.id}>{x.flag} {x.dial} · {x.name}</option>)}
        </select>
        <span className="phone-input__dial" aria-hidden="true">{c.flag} {c.dial}</span>
        <input id={inputId} className="field__input" type="tel" inputMode="tel" autoComplete={autoComplete} placeholder={c.example}
          value={national} onBlur={onBlur} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? msgId : undefined}
          onChange={(e) => {
            const v = e.target.value.replace(/[^\d\s()+-]/g, '').slice(0, 20);
            setNational(v);
            emit(country, v);
          }} />
      </span>
      {error ? <span className="field__error" id={msgId} role="alert">{error}</span> : hint && <span className="field__hint" id={msgId}>{hint}</span>}
    </div>
  );
}

/** One-time code: a single hidden input (works with iOS/Android code autofill) drawn as boxes. */
export const CodeInput = forwardRef(function CodeInput({ length = 6, value, onChange, onComplete, label, disabled }, ref) {
  return (
    <label className="otp">
      <span className="field__label">{label}</span>
      <input ref={ref} className="otp__input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" value={value}
        disabled={disabled} maxLength={length} aria-label={label} autoFocus
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, length);
          onChange(digits);
          if (digits.length === length) onComplete?.(digits);
        }} />
      <span className="otp__boxes" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${length}, 1fr)` }}>
        {Array.from({ length }, (_, i) => <span key={i} className={`otp__box ${i === value.length ? 'is-current' : ''} ${value[i] ? 'is-filled' : ''}`}>{value[i] || ''}</span>)}
      </span>
    </label>
  );
});

/** Seconds left until an absolute timestamp, ticking every second. */
export function useCountdownTo(timestamp) {
  const calc = () => Math.max(0, Math.ceil(((timestamp || 0) - Date.now()) / 1000));
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    setLeft(calc());
    const iv = setInterval(() => setLeft(calc()), 1000);
    return () => clearInterval(iv);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timestamp]);
  return left;
}
