import { Star } from 'lucide-react';

export function Stars({ value, size = 'h-4 w-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`${size} ${i <= Math.round(value) ? 'fill-nzoo-sun text-nzoo-sun' : 'text-nzoo-gray'}`} />
      ))}
    </span>
  );
}

export function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <span className="inline-flex gap-1">
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" onClick={() => onChange(i)} aria-label={`${i} sur 5`}>
          <Star className={`h-7 w-7 ${i <= value ? 'fill-nzoo-sun text-nzoo-sun' : 'text-nzoo-gray'}`} />
        </button>
      ))}
    </span>
  );
}
