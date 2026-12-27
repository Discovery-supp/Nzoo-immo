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

  const cell = 'flex flex-col gap-1.5 text-left';
  const label = 'text-sm font-medium text-primary-700';
  const input = 'h-11 w-full rounded-md border border-nzoo-gray-darker bg-white px-3 text-[15px] text-nzoo-dark outline-none focus:border-gold';

  return (
    <form
      onSubmit={submit}
      className={`grid w-full gap-3 rounded-xl border border-white/60 bg-surface/90 shadow-medium sm:grid-cols-[1.3fr_1fr_1fr_0.7fr_auto] sm:items-end ${compact ? 'p-3' : 'p-4 sm:p-5'}`}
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
      <div>
        <button
          type="submit"
          className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-gold px-5 text-[15px] font-semibold text-white hover:bg-gold-dark"
        >
          <Search className="h-4 w-4" /> Voir les disponibilités
        </button>
      </div>
    </form>
  );
}
