import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Home, CalendarDays, Pencil, Eye } from 'lucide-react';
import { Badge, EmptyState, ErrorBox, PageTitle, Spinner } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { hostBookings, hostListings } from '../../lib/api';
import { BOOKING_STATUS, LISTING_STATUS } from '../../lib/constants';
import { formatDay, formatUsd } from '../../lib/format';
import { errorMessage, photoUrl } from '../../lib/supabase';
import type { Booking, Listing } from '../../lib/types';

export default function HostDashboard() {
  const { user } = useAuth();
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const ls = await hostListings(user.id);
        setListings(ls);
        setBookings(await hostBookings(ls.map((l) => l.id)));
      } catch (e) {
        setError(errorMessage(e));
      }
    })();
  }, [user]);

  const upcoming = bookings.filter((b) => b.status !== 'terminee' && b.check_out >= new Date().toISOString().slice(0, 10));
  const earned = bookings.filter((b) => b.status === 'confirmee' || b.status === 'terminee');

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <PageTitle
        title="Espace hôte"
        subtitle="Vos logements, leur vérification et vos réservations"
        action={
          <Link to="/hote/logements/nouveau" className="inline-flex items-center gap-2 rounded-xl bg-nzoo-dark px-4 py-2.5 text-sm font-semibold text-white">
            <Plus className="h-4 w-4" /> Ajouter un logement
          </Link>
        }
      />
      {error && <ErrorBox>{error}</ErrorBox>}
      {!error && listings === null && <Spinner />}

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
                    <div key={l.id} className="flex gap-4 rounded-2xl bg-white p-3 shadow-soft">
                      <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-primary-50">
                        {cover ? <img src={photoUrl(cover.storage_path)} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-primary-300"><Home className="h-6 w-6" /></div>}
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
            <div className="rounded-2xl bg-white p-4 shadow-soft">
              {upcoming.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-primary-500"><CalendarDays className="h-4 w-4" /> Aucune réservation à venir.</p>
              ) : (
                <ul className="divide-y divide-nzoo-gray/60">
                  {upcoming.map((b) => (
                    <li key={b.id} className="py-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{b.listing?.title}</span>
                        <Badge tone={BOOKING_STATUS[b.status].tone}>{BOOKING_STATUS[b.status].label}</Badge>
                      </div>
                      <p className="text-primary-600">{formatDay(b.check_in)} → {formatDay(b.check_out)} · {b.guests} pers.</p>
                      {b.status === 'confirmee' && b.guest_phone && <p className="text-primary-600">Voyageur : {b.guest_phone}</p>}
                      {b.guest_message && <p className="mt-1 italic text-primary-500">« {b.guest_message} »</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="mt-3 text-sm text-primary-600">
              {earned.length} séjour{earned.length > 1 ? 's' : ''} payé{earned.length > 1 ? 's' : ''}, pour{' '}
              {formatUsd(earned.reduce((n, b) => n + Number(b.price_per_night_usd) * b.nights + Number(b.cleaning_fee_usd), 0))} de nuits et de ménage.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
