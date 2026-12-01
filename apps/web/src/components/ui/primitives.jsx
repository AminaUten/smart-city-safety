/**
 * Web UI primitives. Sizes and colours come from the shared design-system recipes
 * via CSS variables (see styles/components.css), mirroring apps/mobile/components/ui.
 */
import { forwardRef, useId } from 'react';
import { categoryColors } from '@jaryq/design-system';
import { getCategory, parseRichText } from '@jaryq/shared';
import { Icon } from './Icon.jsx';

export function Button({ variant = 'primary', size = 'md', icon, iconRight, loading, block, children, className = '', ...rest }) {
  return (
    <button
      type="button"
      className={`btn btn--${variant} btn--${size} ${block ? 'btn--block' : ''} ${className}`}
      disabled={loading || rest.disabled}
      {...rest}
    >
      {loading ? <Spinner size={16} /> : icon && <Icon name={icon} size={size === 'sm' ? 16 : 18} />}
      {children && <span>{children}</span>}
      {iconRight && !loading && <Icon name={iconRight} size={16} />}
    </button>
  );
}

export function IconButton({ icon, label, size = 'md', variant = 'surface', active, className = '', iconSize, ...rest }) {
  return (
    <button
      type="button"
      className={`icon-btn icon-btn--${size} icon-btn--${variant} ${active ? 'is-active' : ''} ${className}`}
      aria-label={label}
      title={label}
      {...rest}
    >
      <Icon name={icon} size={iconSize || (size === 'sm' ? 16 : 20)} />
    </button>
  );
}

export function Badge({ tone = 'neutral', icon, children }) {
  return (
    <span className={`badge badge--${tone}`}>
      {icon && <Icon name={icon} size={12} strokeWidth={2.5} />}
      {children}
    </span>
  );
}

export function Chip({ active, icon, color, children, ...rest }) {
  return (
    <button type="button" className={`chip ${active ? 'is-active' : ''}`} aria-pressed={!!active} {...rest}>
      {icon && <Icon name={icon} size={15} color={active ? 'currentColor' : color} />}
      <span>{children}</span>
    </button>
  );
}

export function Spinner({ size = 20 }) {
  return <span className="spinner" style={{ width: size, height: size }} aria-label="Loading" />;
}

export const TextInput = forwardRef(function TextInput({ icon, label, hint, error, prefix, suffix, className = '', id, ...rest }, ref) {
  const autoId = useId();
  const inputId = id || autoId;
  const msgId = `${inputId}-msg`;
  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`}>
      {label && <label className="field__label" htmlFor={inputId}>{label}</label>}
      <span className="field__control">
        {icon && <Icon name={icon} size={18} className="field__icon" />}
        {prefix && <span className="field__prefix">{prefix}</span>}
        <input ref={ref} id={inputId} className="field__input" aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? msgId : undefined} {...rest} />
        {suffix}
      </span>
      {error ? <span className="field__error" id={msgId} role="alert">{error}</span> : hint && <span className="field__hint" id={msgId}>{hint}</span>}
    </div>
  );
});

export function TextArea({ label, className = '', ...rest }) {
  return (
    <label className={`field ${className}`}>
      {label && <span className="field__label">{label}</span>}
      <textarea className="field__textarea" {...rest} />
    </label>
  );
}

export function CategoryIcon({ category, size = 40 }) {
  const cat = getCategory(category);
  const color = categoryColors[cat.colorKey] || categoryColors.default;
  return (
    <span className="category-icon" style={{ width: size, height: size, '--cat-color': color }}>
      <Icon name={cat.icon} size={Math.round(size * 0.5)} color={color} />
    </span>
  );
}

export function EmptyState({ icon = 'compass', title, children, action }) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon"><Icon name={icon} size={26} /></span>
      <p className="empty-state__title">{title}</p>
      {children && <p className="empty-state__text">{children}</p>}
      {action}
    </div>
  );
}

export function Notice({ tone = 'demo', icon, title, children, action }) {
  const defaultIcon = { demo: 'info', danger: 'alert', info: 'info', accent: 'shieldCheck' }[tone];
  return (
    <div className={`notice notice--${tone}`} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon name={icon || defaultIcon} size={18} />
      <div className="notice__body">
        {title && <strong>{title}</strong>}
        {children && <span>{children}</span>}
        {action}
      </div>
    </div>
  );
}

export function SectionTitle({ children, action }) {
  return (
    <div className="section-title">
      <h3>{children}</h3>
      {action}
    </div>
  );
}

export function RichText({ text }) {
  return (
    <div className="rich-text">
      {parseRichText(text).map((line, i) => (
        <p key={i}>{line.length ? line.map((s, j) => (s.bold ? <strong key={j}>{s.text}</strong> : <span key={j}>{s.text}</span>)) : ' '}</p>
      ))}
    </div>
  );
}

export function Stars({ value = 0, size = 16, onChange }) {
  return (
    <span className="stars" role={onChange ? 'radiogroup' : 'img'} aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= Math.round(value);
        const star = <Icon name="star" size={size} color={filled ? 'var(--color-flame-mid)' : 'var(--color-border-strong)'} style={{ fill: filled ? 'var(--color-flame-mid)' : 'none' }} />;
        return onChange ? (
          <button key={n} type="button" className="stars__btn" onClick={() => onChange(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`} role="radio" aria-checked={n === value}>
            {star}
          </button>
        ) : <span key={n}>{star}</span>;
      })}
    </span>
  );
}

export function Skeleton({ height = 16, width = '100%', radius }) {
  return <span className="skeleton" style={{ height, width, borderRadius: radius }} />;
}
