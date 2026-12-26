const usd = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });

export function formatUsd(value: number | string | null | undefined): string {
  return usd.format(Number(value ?? 0));
}

/** Date ISO (aaaa-mm-jj) en date locale lisible, sans décalage de fuseau. */
export function formatDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Date du jour à Kinshasa au format aaaa-mm-jj */
export function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const local = new Date(d.toLocaleString('en-US', { timeZone: 'Africa/Kinshasa' }));
  return local.toISOString().slice(0, 10);
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  const a = Date.parse(`${checkIn}T00:00:00Z`);
  const b = Date.parse(`${checkOut}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

const cdf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/** Francs congolais, arrondis à la centaine. */
export function formatCdf(value: number): string {
  return `${cdf.format(Math.round(value / 100) * 100)} FC`;
}

/** « il y a 12 jours », pour dater une vérification. */
export function daysAgo(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return 'aujourd\'hui';
  if (days === 1) return 'hier';
  if (days < 60) return `il y a ${days} jours`;
  const months = Math.floor(days / 30);
  return `il y a ${months} mois`;
}
