// Lecture et écriture de calendriers iCal (format utilisé par Airbnb, Booking, Google…)

/** aaaa-mm-jj -> aaaammjj */
function compact(day: string): string {
  return day.replaceAll('-', '');
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Regroupe des jours (aaaa-mm-jj) en plages consécutives [début, fin exclue). */
export function toRanges(days: string[]): Array<[string, string]> {
  const sorted = [...new Set(days)].sort();
  const ranges: Array<[string, string]> = [];
  for (const day of sorted) {
    const last = ranges[ranges.length - 1];
    if (last && last[1] === day) last[1] = addDays(day, 1);
    else ranges.push([day, addDays(day, 1)]);
  }
  return ranges;
}

export function buildCalendar(listingId: string, title: string, days: string[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//nzoo-immo//Calendrier//FR',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:nzoo-immo - ${title.replace(/[\r\n,;]/g, ' ')}`,
  ];
  for (const [start, end] of toRanges(days)) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${listingId}-${compact(start)}@nzoo-immo`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(start)}`,
      `DTEND;VALUE=DATE:${compact(end)}`,
      'SUMMARY:Indisponible (nzoo-immo)',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

function parseIcalDate(value: string): string | null {
  const m = value.match(/(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Jours occupés d'un calendrier iCal, limités à [from, to). */
export function parseBusyDays(ics: string, from: string, to: string): string[] {
  const unfolded = ics.replace(/\r?\n[ \t]/g, '');
  const days: string[] = [];
  for (const block of unfolded.split('BEGIN:VEVENT').slice(1)) {
    const body = block.split('END:VEVENT')[0];
    const start = body.match(/^DTSTART[^:\r\n]*:([^\r\n]+)/m)?.[1];
    const end = body.match(/^DTEND[^:\r\n]*:([^\r\n]+)/m)?.[1];
    const s = start ? parseIcalDate(start) : null;
    if (!s) continue;
    let e = end ? parseIcalDate(end) : null;
    if (!e || e <= s) e = addDays(s, 1);
    let d = s < from ? from : s;
    let guard = 0;
    while (d < e && d < to && guard < 400) {
      days.push(d);
      d = addDays(d, 1);
      guard++;
    }
  }
  return [...new Set(days)].sort();
}

/** N'accepte que les calendriers des grandes plateformes, en https. */
export function isAllowedCalendarUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return [
    /(^|\.)airbnb\.[a-z]{2,3}(\.[a-z]{2})?$/,
    /(^|\.)booking\.com$/,
    /(^|\.)vrbo\.com$/,
    /(^|\.)abritel\.fr$/,
    /(^|\.)homeaway\.[a-z.]+$/,
    /^calendar\.google\.com$/,
    /(^|\.)outlook\.(live|office365)\.com$/,
  ].some((re) => re.test(host));
}
