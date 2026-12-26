// Importe le calendrier Airbnb ou Booking d'un hôte : les jours occupés là-bas
// deviennent indisponibles sur nzoo-immo. POST { listing_id } par l'hôte connecté.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { adminClient, corsHeaders, json, requireEnv } from '../_shared/cinetpay.ts';
import { isAllowedCalendarUrl, parseBusyDays } from '../_shared/ical.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);

  try {
    const userClient = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_ANON_KEY'), {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    });
    const { data: userData } = await userClient.auth.getUser();
    if (!userData.user) return json({ error: 'Connectez-vous' }, 401);

    const { listing_id } = await req.json().catch(() => ({}));
    if (typeof listing_id !== 'string') return json({ error: 'Logement manquant' }, 400);

    // Les règles d'accès ne montrent cette ligne qu'à l'hôte du logement ou à l'équipe
    const { data: sync } = await userClient
      .from('listing_calendar_sync')
      .select('listing_id, import_url')
      .eq('listing_id', listing_id)
      .maybeSingle();
    if (!sync) return json({ error: 'Aucun calendrier enregistré pour ce logement' }, 404);
    if (!isAllowedCalendarUrl(sync.import_url)) {
      return json({ error: 'Lien refusé : collez le lien iCal donné par Airbnb, Booking, Vrbo ou Google Agenda (https)' }, 400);
    }

    const db = adminClient();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let text = '';
    try {
      const res = await fetch(sync.import_url, { signal: controller.signal, redirect: 'follow' });
      if (!res.ok) throw new Error(`réponse ${res.status}`);
      text = (await res.text()).slice(0, 1_000_000);
    } catch (e) {
      await db.from('listing_calendar_sync').update({
        last_synced_at: new Date().toISOString(),
        last_result: 'Échec : le calendrier n\'a pas pu être lu',
      }).eq('listing_id', listing_id);
      console.error('calendar-sync', e);
      return json({ error: 'Le calendrier n\'a pas pu être lu. Vérifiez le lien.' }, 502);
    } finally {
      clearTimeout(timer);
    }
    if (!text.includes('BEGIN:VCALENDAR')) {
      return json({ error: 'Ce lien ne renvoie pas un calendrier iCal' }, 400);
    }

    const today = new Date().toISOString().slice(0, 10);
    const horizon = new Date(Date.now() + 400 * 86_400_000).toISOString().slice(0, 10);
    const days = parseBusyDays(text, today, horizon);

    await db.from('blocked_dates').delete().eq('listing_id', listing_id).eq('source', 'ical');
    if (days.length) {
      const { error } = await db
        .from('blocked_dates')
        .upsert(days.map((day) => ({ listing_id, day, source: 'ical' })), {
          onConflict: 'listing_id,day',
          ignoreDuplicates: true,
        });
      if (error) throw error;
    }
    const result = `${days.length} jour(s) occupé(s) importé(s)`;
    await db.from('listing_calendar_sync').update({
      last_synced_at: new Date().toISOString(),
      last_result: result,
    }).eq('listing_id', listing_id);

    return json({ days: days.length, result });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erreur interne de synchronisation' }, 500);
  }
});
