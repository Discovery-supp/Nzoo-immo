import { BadgeCheck, AlertTriangle } from 'lucide-react';
import type { Review, ReviewStats } from '../lib/types';
import { formatDay } from '../lib/format';
import { Stars } from './Stars';

export function ReviewItem({ review }: { review: Review }) {
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">{review.author_name}</span>
        <Stars value={review.rating} />
        <span className="text-xs text-primary-500">{formatDay(review.created_at.slice(0, 10))}</span>
      </div>
      <p className={`mt-1 inline-flex items-center gap-1 text-xs ${review.reality_matched ? 'text-emerald-700' : 'text-amber-700'}`}>
        {review.reality_matched ? <BadgeCheck className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
        {review.reality_matched ? 'Courant, eau et sécurité conformes à la fiche' : 'La réalité ne correspondait pas tout à fait à la fiche'}
      </p>
      {review.comment && <p className="mt-2 whitespace-pre-line text-sm text-primary-700">{review.comment}</p>}
      {review.host_reply && (
        <div className="mt-2 rounded-xl bg-primary-50 px-3 py-2 text-sm">
          <p className="text-xs font-semibold text-primary-600">Réponse de l'hôte</p>
          <p className="whitespace-pre-line text-primary-700">{review.host_reply}</p>
        </div>
      )}
    </li>
  );
}

export function ReviewsSection({ reviews, stats }: { reviews: Review[]; stats?: ReviewStats }) {
  return (
    <section>
      <h2 className="mb-1 font-heading text-lg font-bold">Avis des voyageurs</h2>
      <p className="mb-2 text-sm text-primary-500">
        Seuls les voyageurs qui ont payé et séjourné peuvent noter. Aucun avis n'est retiré, même négatif : l'hôte peut seulement répondre.
      </p>
      {reviews.length === 0 || !stats ? (
        <p className="rounded-xl bg-surface p-4 text-sm text-primary-500 shadow-soft">Pas encore d'avis sur ce logement.</p>
      ) : (
        <div className="rounded-2xl bg-surface p-5 shadow-soft">
          <div className="flex flex-wrap items-center gap-4 border-b border-nzoo-gray/60 pb-3 text-sm">
            <span className="inline-flex items-center gap-2 text-lg font-bold">
              {stats.avg_rating.toFixed(1).replace('.', ',')} <Stars value={stats.avg_rating} />
            </span>
            <span>{stats.review_count} avis</span>
            <span className="text-gold">{stats.reality_match_pct} % disent que la réalité correspond à la fiche</span>
          </div>
          <ul className="divide-y divide-nzoo-gray/60">
            {reviews.map((r) => <ReviewItem key={r.id} review={r} />)}
          </ul>
        </div>
      )}
    </section>
  );
}
