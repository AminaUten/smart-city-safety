import { useState } from 'react';
import { useReviews, useAuth, REVIEW_TAGS, formatRelativeTime, useT, errorText, t as tr } from '@jaryq/shared';
import { Badge, Button, Chip, SectionTitle, Stars, TextArea, Skeleton } from '../ui/primitives.jsx';
import { useToast } from '../../hooks/useToast.jsx';

const tagLabel = (id) => tr(`reviews.tags.${id}`);

export function ReviewsSection({ place }) {
  const t = useT();
  const { reviews, summary, status, add, remove } = useReviews(place.id);
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [tags, setTags] = useState([]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await add({ rating, text, tags, placeName: place.name });
      setOpen(false); setRating(0); setText(''); setTags([]); setError(null);
      toast.show(t('reviews.saved'), { icon: 'check', tone: 'accent' });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="detail-section">
      <SectionTitle action={!open && <Button size="sm" variant="secondary" icon="star" onClick={() => setOpen(true)}>{t('reviews.write')}</Button>}>
        {t('reviews.title')}
      </SectionTitle>

      {summary.count > 0 && (
        <div className="review-summary">
          <span className="review-summary__score">{summary.average.toFixed(1)}</span>
          <div>
            <Stars value={summary.average} />
            <small>{t('reviews.count', { count: summary.count })}{summary.topTags.length ? ` · ${summary.topTags.map(tagLabel).join(', ')}` : ''}</small>
          </div>
        </div>
      )}

      {open && (
        <form className="review-form" onSubmit={submit}>
          <p className="notice-inline">{t('reviews.demoNotice')}</p>
          <div className="review-form__row"><span>{t('reviews.question')}</span><Stars value={rating} onChange={setRating} size={24} /></div>
          <div className="chip-row">
            {REVIEW_TAGS.map((tag) => (
              <Chip key={tag.id} active={tags.includes(tag.id)} onClick={() => setTags((cur) => (cur.includes(tag.id) ? cur.filter((x) => x !== tag.id) : [...cur, tag.id]))}>{tagLabel(tag.id)}</Chip>
            ))}
          </div>
          <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={t('reviews.placeholder')} aria-label={t('reviews.placeholder')} maxLength={600} />
          <small className="muted-text">{t('reviews.postingAs', { name: user?.name || t('reviews.guest') })}</small>
          {error && <p className="field__error">{error}</p>}
          <div className="note__actions">
            <Button size="sm" variant="ghost" onClick={() => { setOpen(false); setError(null); }}>{t('common.cancel')}</Button>
            <Button size="sm" variant="primary" type="submit" loading={saving} disabled={!rating}>{t('reviews.submit')}</Button>
          </div>
        </form>
      )}

      {status === 'loading' && <Skeleton height={60} />}
      {status === 'ready' && reviews.length === 0 && !open && <p className="muted-text">{t('reviews.empty')}</p>}
      <div className="reviews-list">
        {reviews.map((r) => (
          <article key={r.id} className="review">
            <header>
              <strong>{r.authorName}</strong>
              <Stars value={r.rating} size={13} />
              {r.isDemo && <Badge tone="demo">{t('reviews.demoReview')}</Badge>}
              {r.isOwn && <Badge tone="info">{t('common.you')}</Badge>}
            </header>
            {r.text && <p>{r.text}</p>}
            <footer>
              {r.tags?.map((t) => <span key={t} className="tag">{tagLabel(t)}</span>)}
              <small>{formatRelativeTime(r.createdAt)}</small>
              {r.isOwn && <button type="button" className="link-btn" onClick={() => remove(r.id)}>{t('common.delete')}</button>}
            </footer>
          </article>
        ))}
      </div>
    </section>
  );
}
