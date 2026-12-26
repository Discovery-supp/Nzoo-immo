import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Eye, Home } from 'lucide-react';
import RealityCard from '../../components/RealityCard';
import { Badge, Button, EmptyState, ErrorBox, PageTitle, Spinner, Textarea } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { adminBookings, adminConfirmPaid, adminListings, adminReviewListing } from '../../lib/api';
import { BOOKING_STATUS, LISTING_STATUS } from '../../lib/constants';
import { formatDateTime, formatDay, formatUsd } from '../../lib/format';
import { errorMessage, photoUrl } from '../../lib/supabase';
import type { Booking, Listing, ListingStatus } from '../../lib/types';

function ReviewCard({ listing, onDone }: { listing: Listing; onDone: () => void }) {
  const toast = useToast();
  const [notes, setNotes] = useState(listing.verification_notes);
  const [busy, setBusy] = useState<ListingStatus | null>(null);
  const [open, setOpen] = useState(false);

  async function decide(status: ListingStatus) {
    if (status !== 'publie' && !notes.trim()) {
      toast('Expliquez à l\'hôte pourquoi, dans la note.', 'error');
      return;
    }
    setBusy(status);
    try {
      await adminReviewListing(listing.id, status, notes.trim());
      toast(status === 'publie' ? 'Logement publié.' : 'Décision enregistrée.');
      onDone();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  }

  const s = LISTING_STATUS[listing.status];
  return (
    <div className="rounded-2xl bg-white p-4 shadow-soft">
      <div className="flex gap-4">
        <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-primary-50">
          {listing.listing_photos?.[0] ? (
            <img src={photoUrl(listing.listing_photos[0].storage_path)} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-primary-300"><Home className="h-6 w-6" /></div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{listing.title}</p>
            <Badge tone={s.tone}>{s.label}</Badge>
          </div>
          <p className="text-sm text-primary-600">
            {listing.commune}{listing.quartier ? `, ${listing.quartier}` : ''} · {formatUsd(listing.price_per_night_usd)} / nuit · {listing.listing_photos?.length ?? 0} photo(s)
          </p>
          <p className="text-xs text-primary-500">Mis à jour le {formatDateTime(listing.updated_at)}</p>
          <div className="mt-2 flex gap-4 text-sm">
            <button onClick={() => setOpen(!open)} className="font-semibold underline">{open ? 'Masquer' : 'Détail de la visite'}</button>
            <Link to={`/logements/${listing.id}`} className="inline-flex items-center gap-1 text-primary-600 underline"><Eye className="h-3.5 w-3.5" /> Aperçu</Link>
          </div>
        </div>
      </div>
      {open && (
        <div className="mt-4 space-y-3">
          <RealityCard listing={listing} />
          <Textarea className="min-h-[70px]" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ce que l'agent a constaté sur place, ou ce que l'hôte doit corriger" />
          <div className="flex flex-wrap gap-2">
            <Button variant="accent" loading={busy === 'publie'} onClick={() => decide('publie')}>Visite faite : publier</Button>
            <Button variant="outline" loading={busy === 'refuse'} onClick={() => decide('refuse')}>Refuser</Button>
            {listing.status === 'publie' && <Button variant="danger" loading={busy === 'suspendu'} onClick={() => decide('suspendu')}>Suspendre</Button>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  const toast = useToast();
  const [tab, setTab] = useState<'verif' | 'resas'>('verif');
  const [filter, setFilter] = useState<ListingStatus | 'tous'>('en_attente');
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState('');

  const loadListings = useCallback(() => {
    setListings(null);
    adminListings(filter).then(setListings).catch((e) => setError(errorMessage(e)));
  }, [filter]);

  const loadBookings = useCallback(() => {
    setBookings(null);
    adminBookings().then(setBookings).catch((e) => setError(errorMessage(e)));
  }, []);

  useEffect(() => {
    if (tab === 'verif') loadListings();
    else loadBookings();
  }, [tab, loadListings, loadBookings]);

  async function markPaid(b: Booking) {
    if (!confirm(`Confirmer que ${formatUsd(b.total_usd)} ont bien été reçus pour cette réservation ?`)) return;
    try {
      await adminConfirmPaid(b.id);
      toast('Réservation confirmée.');
      loadBookings();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  const tabClass = (active: boolean) =>
    `rounded-xl px-4 py-2 text-sm font-semibold ${active ? 'bg-nzoo-dark text-white' : 'bg-white text-nzoo-dark shadow-soft'}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <PageTitle title="Équipe nzoo-immo" subtitle="Visites de vérification et suivi des réservations" />
      <div className="mb-6 flex gap-2">
        <button className={tabClass(tab === 'verif')} onClick={() => setTab('verif')}>Logements</button>
        <button className={tabClass(tab === 'resas')} onClick={() => setTab('resas')}>Réservations</button>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}

      {tab === 'verif' && (
        <>
          <div className="mb-4 flex flex-wrap gap-2 text-sm">
            {(['en_attente', 'publie', 'refuse', 'suspendu', 'brouillon', 'tous'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-full px-3 py-1 ${filter === f ? 'bg-primary-100 font-semibold' : 'bg-white'}`}
              >
                {f === 'tous' ? 'Tous' : LISTING_STATUS[f].label}
              </button>
            ))}
          </div>
          {listings === null ? (
            <Spinner />
          ) : listings.length === 0 ? (
            <EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title="Rien à traiter ici" />
          ) : (
            <div className="space-y-3">
              {listings.map((l) => <ReviewCard key={l.id} listing={l} onDone={loadListings} />)}
            </div>
          )}
        </>
      )}

      {tab === 'resas' && (
        bookings === null ? (
          <Spinner />
        ) : bookings.length === 0 ? (
          <EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title="Aucune réservation" />
        ) : (
          <div className="overflow-x-auto rounded-2xl bg-white shadow-soft">
            <table className="w-full text-left text-sm">
              <thead className="bg-primary-50 text-xs uppercase text-primary-600">
                <tr>
                  <th className="px-4 py-3">Logement</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-nzoo-gray/60">
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3">
                      <Link to={`/reservations/${b.id}`} className="font-medium underline">{b.listing?.title ?? '—'}</Link>
                      <div className="text-xs text-primary-500">{b.guest_phone}</div>
                    </td>
                    <td className="px-4 py-3">{formatDay(b.check_in)} → {formatDay(b.check_out)}</td>
                    <td className="px-4 py-3">{formatUsd(b.total_usd)}</td>
                    <td className="px-4 py-3"><Badge tone={BOOKING_STATUS[b.status].tone}>{BOOKING_STATUS[b.status].label}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      {b.status === 'en_attente_paiement' && (
                        <Button variant="outline" className="px-3 py-1.5 text-xs" onClick={() => markPaid(b)}>Paiement reçu</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}
