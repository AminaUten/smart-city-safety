import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  useAssistant, toggleAssistant, closeAssistant, sendAssistantMessage, resetConversation, runAssistantAction,
  describeAssistant, formatTime, useT, messageText, actionLabel, quickReplyModel, quickActionModels, maybeT, useAppState,
} from '@jaryq/shared';
import { LogoMark } from '../ui/Logo.jsx';
import { Icon } from '../ui/Icon.jsx';
import { Badge, IconButton, RichText } from '../ui/primitives.jsx';
import { callNumber } from '../../services/platform.js';
import { useToast } from '../../hooks/useToast.jsx';

const ACTION_ICON = { call: 'phone', 'route-to': 'navigation', 'select-place': 'pin', 'open-planner': 'route', 'show-filter': 'layers', 'show-layer': 'layers' };

/** The glowing flame that opens the assistant. */
export function FlameButton() {
  const t = useT();
  const { open } = useAssistant();
  return (
    <button type="button" className={`flame-btn ${open ? 'is-open' : ''}`} onClick={toggleAssistant} aria-label={open ? t('assistant.close') : t('assistant.open')} aria-expanded={open}>
      <span className="flame-btn__glow" aria-hidden="true" />
      <span className="flame-btn__core">
        {open ? <Icon name="close" size={24} /> : <span className="flame-btn__flame"><LogoMark size={38} /></span>}
      </span>
    </button>
  );
}

export function AssistantPanel() {
  const t = useT();
  const lang = useAppState((s) => s.language);
  const { open, messages, status, error } = useAssistant();
  const [text, setText] = useState('');
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const toast = useToast();
  const info = describeAssistant();

  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 120); }, [open]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [messages.length, status, open]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') closeAssistant(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const send = (value) => {
    const v = (value ?? text).trim();
    if (!v) return;
    sendAssistantMessage(v);
    setText('');
  };

  const onAction = async (action) => {
    const res = await runAssistantAction(action);
    if (res.call) {
      callNumber(res.call);
      toast.show(t('assistant.calling', { number: res.call }), { icon: 'phone' });
    }
    if (res.navigate === 'place') navigate(`/place/${encodeURIComponent(res.placeId)}`);
    if (res.navigate === 'planner') navigate('/route');
    if (action.type === 'show-filter' || action.type === 'show-layer') toast.show(t('assistant.layerOn'), { icon: 'layers', tone: 'accent' });
    if (res.navigate && window.matchMedia('(max-width: 759px)').matches) closeAssistant();
  };

  const onlyWelcome = messages.length <= 1;
  const last = messages[messages.length - 1];

  return (
    <section className="assistant" role="dialog" aria-label={t('assistant.name')}>
      <header className="assistant__header">
        <span className="assistant__avatar"><LogoMark size={24} /></span>
        <div className="assistant__title">
          <strong>{t('assistant.name')}</strong>
          <small>{t(info.labelKey)}</small>
        </div>
        {info.isDemo && <Badge tone="demo">{t('common.demo')}</Badge>}
        <IconButton icon="refresh" label={t('assistant.newConversation')} size="sm" variant="ghost" onClick={resetConversation} />
        <IconButton icon="close" label={t('assistant.close')} size="sm" variant="ghost" onClick={closeAssistant} />
      </header>

      <div className="assistant__messages" ref={listRef}>
        {messages.map((m) => (
          <div key={m.id} className={`bubble-row bubble-row--${m.role}`}>
            <div className={`bubble bubble--${m.role}`}>
              <RichText text={messageText(m, lang)} />
              {m.actions?.length > 0 && (
                <div className="bubble__actions">
                  {m.actions.map((a, i) => (
                    <button key={i} type="button" className={`action-pill ${a.type === 'call' ? 'action-pill--call' : ''}`} onClick={() => onAction(a)}>
                      <Icon name={ACTION_ICON[a.type] || 'chevronRight'} size={14} />
                      {actionLabel(a)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <time className="bubble__time">{formatTime(m.createdAt)}</time>
          </div>
        ))}
        {status === 'thinking' && (
          <div className="bubble-row bubble-row--assistant">
            <div className="bubble bubble--assistant bubble--typing" aria-label={t('assistant.typing')}><span /><span /><span /></div>
          </div>
        )}
        {error && <div className="assistant__error"><Icon name="alert" size={14} /> {maybeT(error)}</div>}

        {onlyWelcome && (
          <div className="quick-actions">
            {quickActionModels().map((q) => (
              <button key={q.id} type="button" className="quick-action" onClick={() => send(q.prompt)}>
                <Icon name={q.icon} size={18} />
                <span>{q.label}</span>
              </button>
            ))}
          </div>
        )}
        {!onlyWelcome && last?.role === 'assistant' && last.quickReplies?.length > 0 && status !== 'thinking' && (
          <div className="quick-replies">
            {last.quickReplies.map((id) => {
              const q = quickReplyModel(id);
              return <button key={id} type="button" className="chip" onClick={() => send(q.prompt)}>{q.label}</button>;
            })}
          </div>
        )}
      </div>

      <form className="assistant__composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('assistant.placeholder')} aria-label={t('assistant.message')} maxLength={500} />
        <button type="submit" className="assistant__send" disabled={!text.trim() || status === 'thinking'} aria-label={t('assistant.send')}>
          <Icon name="send" size={18} />
        </button>
      </form>
    </section>
  );
}
