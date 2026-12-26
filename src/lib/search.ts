export interface SearchValues {
  commune: string;
  checkIn: string;
  checkOut: string;
  guests: number;
}

export function searchToQuery(v: Partial<SearchValues> & { maxPrice?: number; power24h?: boolean }): string {
  const p = new URLSearchParams();
  if (v.commune) p.set('commune', v.commune);
  if (v.checkIn) p.set('arrivee', v.checkIn);
  if (v.checkOut) p.set('depart', v.checkOut);
  if (v.guests && v.guests > 1) p.set('voyageurs', String(v.guests));
  if (v.maxPrice) p.set('prix_max', String(v.maxPrice));
  if (v.power24h) p.set('courant', '1');
  const s = p.toString();
  return s ? `?${s}` : '';
}
