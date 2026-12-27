import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Home, CalendarDays, Pencil, Eye, Wallet, Star, AlertTriangle } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorBox, PageTitle, Spinner, Textarea } from '../../components/ui';
import { ReviewItem } from '../../components/Reviews';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { hostBookings, hostListings, hostReviews, hostScores, replyReview } from '../../lib/api';
import { BOOKING_STATUS, HOST_LEVELS, LISTING_STATUS, hasPayout } from '../../lib/constants';
import { formatDay, formatUsd } from '../../lib/format';
import { errorMessage, photoUrl } from '../../lib/supabase';
import type { Booking, HostScore, Listing, Review } from '../../lib/types';

function ReplyBox({ review, onDone }: { review: Review; onDone: () => void }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try {
      await replyReview(review.id, text.trim());
      toast('Réponse publiée sous l\'avis.');
      onDone();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-2 space-y-2">
      <Textarea className="min-h-[60px]" maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Votre réponse publique (une seule fois)" />
      <Button variant="outline" disabled={text.trim().length < 2} loading={busy} onClick={send}>Répondre</Button>
    </div>
  );
}

export default function HostDashboard() {
  const { user, profile } = useAuth();
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [myScore, setMyScore] = useState<HostScore | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const ls = await hostListings(user.id);
        setListings(ls);
        const ids = ls.map((l) => l.id);
        setBookings(await hostBookings(ids));
        setReviews(await hostReviews(ids).catch(() => []));
        setMyScore((await hostScores())[user.id] ?? null);
      } catch (e) {
        setError(errorMessage(e));
      }
    })();
  }, [user, tick]);

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = bookings.filter((b) => (b.status === 'confirmee' || b.status === 'en_attente_paiement') && b.check_out >= today);
  const toCome = bookings.filter((b) => b.payout_status === 'a_verser' && Number(b.host_payout_usd) > 0 && b.status !== 'en_attente_paiement');
  const paidOut = bookings.filter((b) => b.payout_status === 'verse');
  const sum = (rows: Booking[]) => rows.reduce((n, b) => n + Number(b.host_payout_usd), 0);
  const unanswered = reviews.filter((r) => !r.host_replied_at);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <PageTitle
        title="Espace hôte"
        subtitle="Vos logements, leur vérification et vos réservations"
        action={
          <Link to="/hote/logements/nouveau" className="inline-flex items-center gap-2 rounded-xl bg-nzoo-dark px-4 py-2.5 text-sm font-semibold text-night">
            <Plus className="h-4 w-4" /> Ajouter un logement
          </Link>
        }
      />
      {profile?.banned_at && (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Votre compte hôte est suspendu par l'équipe nzoo-immo : vos logements ne sont plus proposés aux voyageurs et ne peuvent plus être modifiés. Contactez le support pour en parler.
        </div>
      )}
      {myScore && (
        <div className="mb-4 rounded-2xl bg-surface p-4 shadow-soft">
          <p className="text-sm">
            <span className="font-medium">Votre note d'hôte : </span>
            <Badge tone={HOST_LEVELS[myScore.level].tone}>{HOST_LEVELS[myScore.level].label}{myScore.score != null ? ` · ${myScore.score}/100` : ''}</Badge>
          </p>
          <p className="mt-2 text-xs text-primary-500">
            {myScore.score == null
              ? 'Vous serez noté après 3 avis de voyageurs. En attendant, vos logements sont affichés au milieu de la recherche.'
              : `${HOST_LEVELS[myScore.level].hint} La note vient des avis (moitié de la note), de l'exactitude de l'annonce (un quart) et de vos annulations et incidents des 12 derniers mois (un quart).`}
            {myScore.score != null && (myScore.host_cancellations || myScore.incidents)
              ? ` Sur 12 mois : ${myScore.host_cancellations ?? 0} annulation(s) de votre part et ${myScore.incidents ?? 0} incident(s) couverts par la garantie.`
              : ''}
          </p>
        </div>
      )}
      {error && <ErrorBox>{error}</ErrorBox>}
      {!error && listings === null && <Spinner />}
      {listings && listings.length > 0 && profile && !hasPayout(profile) && (
        <p className="mb-6 flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0" /> Indiquez votre mobile money ou votre compte bancaire dans <Link to="/compte" className="font-semibold underline">Mon compte</Link> pour recevoir vos versements.
        </p>
      )}
      {listings && listings.length > 0 && (
        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-surface p-5 shadow-soft">
            <p className="flex items-center gap-2 text-sm text-primary-500"><Wallet className="h-4 w-4" /> À recevoir</p>
            <p className="mt-1 text-2xl font-bold">{formatUsd(sum(toCome))}</p>
            <p className="text-xs text-primary-500">{toCome.length} séjour(s), versés 24 h après l'arrivée</p>
          </div>
          <div className="rounded-2xl bg-surface p-5 shadow-soft">
            <p className="text-sm text-primary-500">Déjà versé</p>
            <p className="mt-1 text-2xl font-bold">{formatUsd(sum(paidOut))}</p>
            <p className="text-xs text-primary-500">Commission prise sur les nuits seulement, jamais sur le ménage</p>
          </div>
          <div className="rounded-2xl bg-surface p-5 shadow-soft">
            <p className="flex items-center gap-2 text-sm text-primary-500"><Star className="h-4 w-4" /> Avis</p>
            <p className="mt-1 text-2xl font-bold">
              {reviews.length ? (reviews.reduce((n, r) => n + r.rating, 0) / reviews.length).toFixed(1) : '—'}
            </p>
            <p className="text-xs text-primary-500">{reviews.length} avis · {unanswered.length} sans réponse</p>
          </div>
        </div>
      )}

      {listings && (
        <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
          <section>
            <h2 className="mb-3 font-heading text-lg font-bold">Mes logements</h2>
            {listings.length === 0 ? (
              <EmptyState icon={<Home className="h-5 w-5" />} title="Aucun logement pour l'instant">
                Décrivez votre logement, ajoutez des photos, puis demandez la visite de vérification.
              </EmptyState>
            ) : (
              <div className="space-y-3">
                {listings.map((l) => {
                  const cover = l.listing_photos?.[0];
                  const s = LISTING_STATUS[l.status];
                  return (
                    <div key={l.id} className="flex gap-4 rounded-2xl bg-surface p-3 shadow-soft">
                      <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-primary-50">
                        {cover ? <img src={photoUrl(cover.storage_path, 320)} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-primary-300"><Home className="h-6 w-6" /></div>}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="truncate font-semibold">{l.title}</p>
                          <Badge tone={s.tone}>{s.label}</Badge>
                        </div>
                        <p className="text-sm text-primary-600">{l.commune} · {formatUsd(l.price_per_night_usd)} / nuit</p>
                        {l.verification_notes && (l.status === 'refuse' || l.status === 'suspendu') && (
                          <p className="mt-1 text-xs text-red-700">Note de l'équipe : {l.verification_notes}</p>
                        )}
                        <div className="mt-2 flex gap-4 text-sm">
                          <Link to={`/hote/logements/${l.id}`} className="inline-flex items-center gap-1 font-semibold underline"><Pencil className="h-3.5 w-3.5" /> Modifier</Link>
                          <Link to={`/logements/${l.id}`} className="inline-flex items-center gap-1 text-primary-600 underline"><Eye className="h-3.5 w-3.5" /> Voir</Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-3 font-heading text-lg font-bold">Prochaines réservations</h2>
            <div className="rounded-2xl bg-surface p-4 shadow-soft">
              {upcoming.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-primary-500"><CalendarDays className="h-4 w-4" /> Aucune réservation à venir.</p>
              ) : (
                <ul className="divide-y divide-nzoo-gray/60">
                  {upcoming.map((b) => (
                    <li key={b.id} className="py-3 text-sm">
                      <Link to={`/reservations/${b.id}`} className="block hover:bg-primary-50/50">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold underline">{b.listing?.title}</span>
                          <Badge tone={BOOKING_STATUS[b.status].tone}>{BOOKING_STATUS[b.status].label}</Badge>
                        </div>
                        <p className="text-primary-600">{formatDay(b.check_in)} → {formatDay(b.check_out)} · {b.guests} pers.</p>
                        <p className="text-primary-600">Vous recevez {formatUsd(b.host_payout_usd)}</p>
                        {b.guest_message && <p className="mt-1 italic text-primary-500">« {b.guest_message} »</p>}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {unanswered.length > 0 && (
              <>
                <h2 className="mb-3 mt-8 font-heading text-lg font-bold">Avis sans réponse</h2>
                <div className="rounded-2xl bg-surface p-4 shadow-soft">
                  <ul className="divide-y divide-nzoo-gray/60">
                    {unanswered.map((r) => (
                      <li key={r.id} className="pb-3">
                        <ul><ReviewItem review={r} /></ul>
                        <ReplyBox review={r} onDone={() => setTick((t) => t + 1)} />
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
