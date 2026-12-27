// Ouvre un paiement mobile money CinetPay pour une réservation en attente.
// Appelée par le voyageur connecté : { booking_id, channel? }
import { adminClient, amountInCurrency, corsHeaders, json, requireEnv } from '../_shared/cinetpay.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const userClient = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_ANON_KEY'), {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: 'Connectez-vous pour payer' }, 401);
    const user = userData.user;

    const { booking_id, channel } = await req.json().catch(() => ({}));
    // Le voyageur choisit mobile money ou carte ; sinon le réglage par défaut (ALL)
    const channels = channel === 'MOBILE_MONEY' || channel === 'CREDIT_CARD' ? channel : (Deno.env.get('CINETPAY_CHANNELS') ?? 'ALL');
    if (typeof booking_id !== 'string') return json({ error: 'Réservation manquante' }, 400);

    const db = adminClient();
    const { data: booking, error } = await db
      .from('bookings')
      .select('id, guest_id, status, total_usd, expires_at, guest_phone, listing:listings(title)')
      .eq('id', booking_id)
      .single();
    if (error || !booking) return json({ error: 'Réservation introuvable' }, 404);
    if (booking.guest_id !== user.id) return json({ error: 'Action non autorisée' }, 403);
    if (booking.status !== 'en_attente_paiement') return json({ error: 'Cette réservation n\'attend pas de paiement' }, 409);
    if (booking.expires_at && new Date(booking.expires_at) < new Date()) {
      return json({ error: 'Le délai de paiement est passé, refaites la réservation' }, 409);
    }

    const { data: settings } = await db.from('app_settings').select('usd_to_cdf_rate').eq('id', true).maybeSingle();
    const { amount, currency } = amountInCurrency(
      Number(booking.total_usd),
      settings?.usd_to_cdf_rate != null ? Number(settings.usd_to_cdf_rate) : null,
    );
    const transactionId = `NZ${Date.now()}${crypto.randomUUID().slice(0, 6)}`.toUpperCase();
    const siteUrl = requireEnv('SITE_URL').replace(/\/$/, '');
    const functionsUrl = `${requireEnv('SUPABASE_URL')}/functions/v1`;

    const { data: profile } = await db.from('profiles').select('full_name, phone').eq('id', user.id).single();
    const fullName = (profile?.full_name ?? '').trim() || 'Client nzoo-immo';
    const [firstName, ...rest] = fullName.split(' ');

    const payload = {
      apikey: requireEnv('CINETPAY_API_KEY'),
      site_id: requireEnv('CINETPAY_SITE_ID'),
      transaction_id: transactionId,
      amount,
      currency,
      description: `Sejour nzoo-immo ${booking.id.slice(0, 8)}`,
      // MOBILE_MONEY, CREDIT_CARD ou ALL (mobile money + carte)
      channels,
      lang: 'fr',
      notify_url: `${functionsUrl}/cinetpay-notify`,
      return_url: `${siteUrl}/reservations/${booking.id}?tx=${transactionId}`,
      customer_name: rest.join(' ') || firstName,
      customer_surname: firstName,
      customer_email: user.email ?? '',
      customer_phone_number: booking.guest_phone || profile?.phone || '',
      // Champs demandés par CinetPay pour le paiement par carte
      customer_address: 'Kinshasa',
      customer_city: 'Kinshasa',
      customer_country: 'CD',
      customer_state: 'CD',
      customer_zip_code: '00000',
      metadata: booking.id,
    };

    const res = await fetch('https://api-checkout.cinetpay.com/v2/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => null) as { code?: string; message?: string; description?: string; data?: { payment_url?: string } } | null;
    if (!body || body.code !== '201' || !body.data?.payment_url) {
      console.error('CinetPay a refusé l\'ouverture du paiement', body?.code, body?.message, body?.description);
      return json({ error: 'Le service de paiement n\'a pas répondu, réessayez dans un instant' }, 502);
    }

    await db.from('payments').insert({
      booking_id: booking.id,
      provider: 'cinetpay',
      transaction_id: transactionId,
      amount,
      currency,
      status: 'en_cours',
      payment_url: body.data.payment_url,
    });

    return json({ payment_url: body.data.payment_url, transaction_id: transactionId });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erreur interne du paiement' }, 500);
  }
});
