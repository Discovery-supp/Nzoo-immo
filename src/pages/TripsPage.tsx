import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Luggage, Home } from 'lucide-react';
import { Badge, EmptyState, ErrorBox, PageTitle, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { myTrips } from '../lib/api';
import { BOOKING_STATUS } from '../lib/constants';
import { formatDay, formatUsd } from '../lib/format';
import { errorMessage, photoUrl } from '../lib/supabase';
import type { Booking } from '../lib/types';

export default function TripsPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Booking[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    myTrips(user.id).then(setRows).catch((e) => setError(errorMessage(e)));
  }, [user]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <PageTitle title="Mes séjours" />
      {error && <ErrorBox>{error}</ErrorBox>}
      {!error && rows === null && <Spinner />}
      {rows?.length === 0 && (
        <EmptyState icon={<Luggage className="h-5 w-5" />} title="Aucun séjour pour l'instant">
          <Link to="/logements" className="font-semibold underline">Trouver un logement</Link>
        </EmptyState>
      )}
      <div className="space-y-3">
        {rows?.map((b) => {
          const cover = b.listing?.listing_photos?.sort((x, y) => x.position - y.position)[0];
          const s = BOOKING_STATUS[b.status];
          return (
            <Link key={b.id} to={`/reservations/${b.id}`} className="flex gap-4 rounded-2xl bg-surface p-3 shadow-soft hover:shadow-medium">
              <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-primary-50">
                {cover ? (
                  <img src={photoUrl(cover.storage_path, 480)} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-primary-300"><Home className="h-6 w-6" /></div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="truncate font-semibold">{b.listing?.title ?? 'Logement'}</p>
                  <Badge tone={s.tone}>{s.label}</Badge>
                </div>
                <p className="text-sm text-primary-600">{formatDay(b.check_in)} → {formatDay(b.check_out)} · {b.listing?.commune}</p>
                <p className="text-sm font-semibold">{formatUsd(b.total_usd)}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
