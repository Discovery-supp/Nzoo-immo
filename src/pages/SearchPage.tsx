import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { List, Map as MapIcon, SearchX } from 'lucide-react';
import SearchBar from '../components/SearchBar';
import { searchToQuery } from '../lib/search';
import ListingCard from '../components/ListingCard';
import { EmptyState, ErrorBox, Spinner } from '../components/ui';
import { reviewStats, searchListings } from '../lib/api';
import { nightsBetween } from '../lib/format';
import { errorMessage, photoSrcSet, photoUrl } from '../lib/supabase';

// La carte (Leaflet) ne se télécharge que si on l'affiche
const SearchMap = lazy(() => import('../components/SearchMap'));
const isWide = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;
import type { Listing, ReviewStats, SearchFilters } from '../lib/types';

const BANNER = photoUrl('demo/13-0-facade.jpg', 1280);

export default function SearchPage() {
  const [wide] = useState(isWide);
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
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'liste' | 'carte'>('liste');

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
    <>
    <section
      className="relative overflow-hidden"
      style={{ backgroundColor: '#182C78' }}
    >
      <img
        src={BANNER}
        srcSet={photoSrcSet('demo/13-0-facade.jpg', [640, 960, 1280, 1920])}
        sizes="100vw"
        alt=""
        fetchPriority="high"
        decoding="async"
        width={1920}
        height={640}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ zIndex: 0 }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/55" style={{ zIndex: 1 }} />
      <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-12 text-white sm:pb-14 sm:pt-16" style={{ zIndex: 2 }}>
        <h1 className="text-center text-[30px] font-bold leading-tight text-white sm:text-[44px]">
          {filters.commune ? `Logements à ${filters.commune}` : 'Nos logements à Kinshasa'}
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-center text-white/90">
          Tous visités par notre équipe. Prix par nuit, ménage compris.
        </p>
        <div className="mx-auto mt-8 max-w-5xl">
          <SearchBar
            compact
            initial={{ commune: filters.commune, checkIn: filters.checkIn, checkOut: filters.checkOut, guests: filters.guests ?? 1 }}
            key={params.toString()}
          />
        </div>
      </div>
    </section>
    <div className="mx-auto max-w-7xl px-4 py-8">

      <div className="flex flex-wrap items-center gap-3 text-sm">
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
            <div id="resultats" className="scroll-mt-24 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
              <div className={mobileView === 'carte' ? 'hidden lg:block' : ''}>
                <p className="mb-4 text-sm text-primary-500">
                  {rows.length} logement{rows.length > 1 ? 's' : ''} {filters.commune ? `à ${filters.commune}` : 'à Kinshasa'}
                  {filters.checkIn && filters.checkOut ? ', libres sur vos dates. Le prix affiché est le prix payé.' : ''}
                </p>
                <div className="grid gap-6 sm:grid-cols-2">
                  {rows.map((l) => (
                    <div
                      key={l.id}
                      onMouseEnter={() => setActiveId(l.id)}
                      onMouseLeave={() => setActiveId(null)}
                      className={`rounded-xl transition ${activeId === l.id ? 'ring-2 ring-gold ring-offset-2' : ''}`}
                    >
                      <ListingCard listing={l} query={carry} stats={stats[l.id]} nights={nights} />
                    </div>
                  ))}
                </div>
              </div>
              <div className={`${mobileView === 'liste' ? 'hidden lg:block' : ''} lg:sticky lg:top-28 lg:self-start`}>
                <div className="relative isolate z-0 h-[70vh] overflow-hidden rounded-xl border border-nzoo-gray lg:h-[calc(100vh-9rem)]">
                  {(wide || mobileView === 'carte') && (
                    <Suspense fallback={<div className="h-full w-full bg-primary-50" />}>
                      <SearchMap listings={rows} activeId={activeId} onActive={setActiveId} query={carry} watch={mobileView} />
                    </Suspense>
                  )}
                </div>
                <p className="mt-2 text-xs text-primary-500">Positions approximatives, au quartier. L'adresse exacte s'affiche après la réservation.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileView(mobileView === 'liste' ? 'carte' : 'liste');
                setTimeout(() => document.getElementById('resultats')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
              }}
              className="fixed bottom-5 left-1/2 z-[1000] inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-nzoo-dark px-5 py-3 font-heading text-sm font-semibold text-white shadow-medium lg:hidden"
            >
              {mobileView === 'liste' ? <><MapIcon className="h-4 w-4" /> Carte</> : <><List className="h-4 w-4" /> Liste</>}
            </button>
          </>
        )}
      </div>
    </div>
    </>
  );
}
