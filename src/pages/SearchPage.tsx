import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import SearchBar from '../components/SearchBar';
import { searchToQuery } from '../lib/search';
import ListingCard from '../components/ListingCard';
import { EmptyState, ErrorBox, Spinner } from '../components/ui';
import { reviewStats, searchListings } from '../lib/api';
import { nightsBetween } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import type { Listing, ReviewStats, SearchFilters } from '../lib/types';

export default function SearchPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const filters: SearchFilters = useMemo(
    () => ({
      commune: params.get('commune') || undefined,
      checkIn: params.get('arrivee') || undefined,
      checkOut: params.get('depart') || undefined,
      guests: Number(params.get('voyageurs')) || undefined,
      maxPrice: Number(params.get('prix_max')) || undefined,
      power24h: params.get('courant') === '1',
    }),
    [params],
  );
  const [rows, setRows] = useState<Listing[] | null>(null);
  const [stats, setStats] = useState<Record<string, ReviewStats>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    setRows(null);
    setError('');
    searchListings(filters)
      .then(async (r) => {
        setRows(r);
        setStats(await reviewStats(r.map((l) => l.id)));
      })
      .catch((e) => setError(errorMessage(e)));
  }, [filters]);
  const nights = filters.checkIn && filters.checkOut ? nightsBetween(filters.checkIn, filters.checkOut) : 0;

  const update = (patch: Partial<SearchFilters>) => navigate(`/logements${searchToQuery({ ...filters, ...patch })}`);
  const carry = searchToQuery({ checkIn: filters.checkIn, checkOut: filters.checkOut, guests: filters.guests });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <SearchBar
        compact
        initial={{ commune: filters.commune, checkIn: filters.checkIn, checkOut: filters.checkOut, guests: filters.guests ?? 1 }}
        key={params.toString()}
      />

      <div className="mt-5 flex flex-wrap items-center gap-3 text-sm">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-nzoo-gray bg-surface px-3 py-1.5">
          <input type="checkbox" checked={!!filters.power24h} onChange={(e) => update({ power24h: e.target.checked })} />
          Courant assuré (SNEL 24 h, groupe ou solaire)
        </label>
        <label className="inline-flex items-center gap-2 rounded-full border border-nzoo-gray bg-surface px-3 py-1.5">
          Prix max / nuit
          <select
            className="bg-transparent outline-none"
            value={filters.maxPrice ?? ''}
            onChange={(e) => update({ maxPrice: Number(e.target.value) || undefined })}
          >
            <option value="">Sans limite</option>
            {[30, 50, 80, 120, 200].map((p) => (
              <option key={p} value={p}>{p} $</option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-6">
        {error && <ErrorBox>{error}</ErrorBox>}
        {!error && rows === null && <Spinner label="Recherche des logements…" />}
        {rows && rows.length === 0 && (
          <EmptyState icon={<SearchX className="h-5 w-5" />} title="Aucun logement ne correspond">
            Essayez une autre commune, d'autres dates, ou retirez un filtre.
          </EmptyState>
        )}
        {rows && rows.length > 0 && (
          <>
            <p className="mb-4 text-sm text-primary-500">
              {rows.length} logement{rows.length > 1 ? 's' : ''} {filters.commune ? `à ${filters.commune}` : 'à Kinshasa'}
              {filters.checkIn && filters.checkOut ? ', libres sur vos dates. Le prix affiché est le prix payé.' : ''}
            </p>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((l) => (
                <ListingCard key={l.id} listing={l} query={carry} stats={stats[l.id]} nights={nights} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
