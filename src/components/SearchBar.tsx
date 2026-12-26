import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { COMMUNES } from '../lib/constants';
import { todayIso } from '../lib/format';
import { searchToQuery, type SearchValues } from '../lib/search';

export default function SearchBar({ initial, compact = false }: { initial?: Partial<SearchValues>; compact?: boolean }) {
  const navigate = useNavigate();
  const [v, setV] = useState<SearchValues>({
    commune: initial?.commune ?? '',
    checkIn: initial?.checkIn ?? '',
    checkOut: initial?.checkOut ?? '',
    guests: initial?.guests ?? 1,
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    navigate(`/logements${searchToQuery(v)}`);
  }

  const cell = 'flex flex-col px-5 py-2 text-left';
  const label = 'text-[11px] font-medium uppercase tracking-[0.15em] text-primary-500';
  const input = 'bg-transparent text-sm text-nzoo-dark outline-none';

  return (
    <form
      onSubmit={submit}
      className={`grid w-full gap-1 rounded-2xl border border-nzoo-gray bg-surface p-2 shadow-strong sm:grid-cols-[1.3fr_1fr_1fr_0.8fr_auto] sm:items-center sm:gap-0 sm:divide-x sm:divide-nzoo-gray ${
        compact ? '' : 'sm:rounded-full'
      }`}
    >
      <label className={cell}>
        <span className={label}>Commune</span>
        <select className={input} value={v.commune} onChange={(e) => setV({ ...v, commune: e.target.value })}>
          <option value="">Tout Kinshasa</option>
          {COMMUNES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className={cell}>
        <span className={label}>Arrivée</span>
        <input
          type="date"
          className={input}
          min={todayIso()}
          value={v.checkIn}
          onChange={(e) => setV({ ...v, checkIn: e.target.value, checkOut: v.checkOut && v.checkOut <= e.target.value ? '' : v.checkOut })}
        />
      </label>
      <label className={cell}>
        <span className={label}>Départ</span>
        <input
          type="date"
          className={input}
          min={v.checkIn || todayIso(1)}
          value={v.checkOut}
          onChange={(e) => setV({ ...v, checkOut: e.target.value })}
        />
      </label>
      <label className={cell}>
        <span className={label}>Voyageurs</span>
        <input
          type="number"
          min={1}
          max={20}
          className={input}
          value={v.guests}
          onChange={(e) => setV({ ...v, guests: Math.max(1, Number(e.target.value) || 1) })}
        />
      </label>
      <div className="p-1">
        <button
          type="submit"
          className={`flex w-full items-center justify-center gap-2 bg-gold px-5 py-3 text-sm font-semibold text-night transition hover:bg-gold-dark ${
            compact ? 'rounded-xl' : 'rounded-xl sm:rounded-full'
          }`}
        >
          <Search className="h-4 w-4" /> Rechercher
        </button>
      </div>
    </form>
  );
}
