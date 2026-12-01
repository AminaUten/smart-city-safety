import { useNavigate } from 'react-router-dom';
import { useT } from '@jaryq/shared';
import { IconButton } from '../ui/primitives.jsx';

/** Header + scrollable body used by every panel page. */
export function PanelPage({ title, subtitle, back, actions, children, footer }) {
  const navigate = useNavigate();
  const t = useT();
  return (
    <div className="panel-page">
      {(title || back) && (
        <header className="panel-page__header">
          {back && (
            <IconButton
              icon="arrowLeft"
              label={t('common.back')}
              size="sm"
              variant="ghost"
              onClick={() => (typeof back === 'string' ? navigate(back) : window.history.length > 2 ? navigate(-1) : navigate('/'))}
            />
          )}
          <div className="panel-page__titles">
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {actions && <div className="panel-page__actions">{actions}</div>}
        </header>
      )}
      <div className="panel-page__body">{children}</div>
      {footer && <footer className="panel-page__footer">{footer}</footer>}
    </div>
  );
}
