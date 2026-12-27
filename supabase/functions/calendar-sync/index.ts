// Importe le calendrier Airbnb ou Booking d'un hôte : les jours occupés là-bas
// deviennent indisponibles sur nzoo-immo. POST { listing_id } par l'hôte connecté.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { adminClient, corsHeaders, json, requireEnv } from '../_shared/cinetpay.ts';
import { isAllowedCalendarUrl, parseBusyDays } from '../_shared/ical.ts';

type Db = ReturnType<typeof adminClient>;

/** Importe un calendrier et remplace les jours « ical » du logement. */
async function syncOne(db: Db, listingId: string, importUrl: string): Promise<{ ok: boolean; message: string; days?: number }> {
  if (!isAllowedCalendarUrl(importUrl)) {
    return { ok: false, message: 'Lien refusé : collez le lien iCal donné par Airbnb, Booking, Vrbo ou Google Agenda (https)' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  let text = '';
  try {
    const res = await fetch(importUrl, { signal: controller.signal, redirect: 'follow' });
    if (!res.ok) throw new Error(`réponse ${res.status}`);
    text = (await res.text()).slice(0, 1_000_000);
  } catch (e) {
    await db.from('listing_calendar_sync').update({
      last_synced_at: new Date().toISOString(),
      last_result: 'Échec : le calendrier n\'a pas pu être lu',
    }).eq('listing_id', listingId);
    console.error('calendar-sync', listingId, e);
    return { ok: false, message: 'Le calendrier n\'a pas pu être lu. Vérifiez le lien.' };
  } finally {
    clearTimeout(timer);
  }
  if (!text.includes('BEGIN:VCALENDAR')) return { ok: false, message: 'Ce lien ne renvoie pas un calendrier iCal' };

  const today = new Date().toISOString().slice(0, 10);
  const horizon = new Date(Date.now() + 400 * 86_400_000).toISOString().slice(0, 10);
  const days = parseBusyDays(text, today, horizon);

  await db.from('blocked_dates').delete().eq('listing_id', listingId).eq('source', 'ical');
  if (days.length) {
    const { error } = await db
      .from('blocked_dates')
      .upsert(days.map((day) => ({ listing_id: listingId, day, source: 'ical' })), {
        onConflict: 'listing_id,day',
        ignoreDuplicates: true,
      });
    if (error) throw error;
  }
  const message = `${days.length} jour(s) occupé(s) importé(s)`;
  await db.from('listing_calendar_sync').update({ last_synced_at: new Date().toISOString(), last_result: message }).eq('listing_id', listingId);
  return { ok: true, message, days: days.length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);

  try {
    const db = adminClient();
    const body = await req.json().catch(() => ({}));

    // Appel planifié par la base (toutes les heures) : tous les logements, avec le secret interne
    const secret = req.headers.get('x-nzoo-secret');
    if (secret) {
      const { data: allowed } = await db.rpc('check_internal_secret', { p_secret: secret });
      if (allowed !== true) return json({ error: 'Non autorisé' }, 401);
      const { data: rows } = await db.from('listing_calendar_sync').select('listing_id, import_url');
      let ok = 0;
      for (const r of rows ?? []) {
        if (!r.import_url) continue;
        const res = await syncOne(db, r.listing_id, r.import_url).catch(() => ({ ok: false }));
        if (res.ok) ok += 1;
      }
      return json({ listings: rows?.length ?? 0, synced: ok });
    }

    // Appel par l'hôte depuis son espace
    const userClient = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_ANON_KEY'), {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    });
    const { data: userData } = await userClient.auth.getUser();
    if (!userData.user) return json({ error: 'Connectez-vous' }, 401);

    const listingId = body.listing_id;
    if (typeof listingId !== 'string') return json({ error: 'Logement manquant' }, 400);

    // Les règles d'accès ne montrent cette ligne qu'à l'hôte du logement ou à l'équipe
    const { data: sync } = await userClient
      .from('listing_calendar_sync')
      .select('listing_id, import_url')
      .eq('listing_id', listingId)
      .maybeSingle();
    if (!sync) return json({ error: 'Aucun calendrier enregistré pour ce logement' }, 404);

    const res = await syncOne(db, listingId, sync.import_url);
    if (!res.ok) return json({ error: res.message }, 400);
    return json({ days: res.days, result: res.message });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erreur interne de synchronisation' }, 500);
  }
});
