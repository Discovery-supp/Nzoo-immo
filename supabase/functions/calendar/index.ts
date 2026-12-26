// Calendrier public d'un logement publié, à coller dans Airbnb ou Booking
// (« Importer un calendrier »). GET /functions/v1/calendar?listing=<id>
// Ne contient que des jours occupés, aucune donnée personnelle.
import { adminClient } from '../_shared/cinetpay.ts';
import { buildCalendar } from '../_shared/ical.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== 'GET') return new Response('Méthode non autorisée', { status: 405 });
  const id = new URL(req.url).searchParams.get('listing') ?? '';
  if (!UUID.test(id)) return new Response('Logement manquant', { status: 400 });

  const db = adminClient();
  const { data: listing } = await db.from('listings').select('id, title, status').eq('id', id).maybeSingle();
  if (!listing || listing.status !== 'publie') return new Response('Logement introuvable', { status: 404 });

  const today = new Date().toISOString().slice(0, 10);
  const horizon = new Date(Date.now() + 400 * 86_400_000).toISOString().slice(0, 10);

  const [{ data: blocked }, { data: bookings }] = await Promise.all([
    db.from('blocked_dates').select('day').eq('listing_id', id).eq('source', 'hote').gte('day', today).lt('day', horizon),
    db.from('bookings')
      .select('check_in, check_out, status, expires_at')
      .eq('listing_id', id)
      .in('status', ['confirmee', 'en_attente_paiement'])
      .gte('check_out', today),
  ]);

  const days = (blocked ?? []).map((r) => r.day as string);
  const now = Date.now();
  for (const b of bookings ?? []) {
    if (b.status === 'en_attente_paiement' && (!b.expires_at || Date.parse(b.expires_at) < now)) continue;
    const d = new Date(`${b.check_in}T00:00:00Z`);
    const end = new Date(`${b.check_out}T00:00:00Z`);
    while (d < end) {
      days.push(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() + 1);
    }
  }

  return new Response(buildCalendar(listing.id, listing.title, days), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
});
