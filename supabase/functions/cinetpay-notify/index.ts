// Reçoit les notifications de CinetPay (et les vérifications lancées depuis la
// page de la réservation). Rien n'est cru sur parole : l'état est redemandé à
// CinetPay avant de confirmer quoi que ce soit.
import { adminClient, checkTransaction, corsHeaders, json } from '../_shared/cinetpay.ts';

async function readTransactionId(req: Request): Promise<string | null> {
  const type = req.headers.get('content-type') ?? '';
  if (type.includes('application/json')) {
    const body = await req.json().catch(() => ({}));
    return body.cpm_trans_id ?? body.transaction_id ?? null;
  }
  const form = await req.formData().catch(() => null);
  return (form?.get('cpm_trans_id') as string | null) ?? (form?.get('transaction_id') as string | null) ?? null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  // CinetPay teste l'adresse par un GET : il faut répondre 200
  if (req.method === 'GET') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);

  try {
    const transactionId = await readTransactionId(req);
    if (!transactionId) return json({ error: 'Transaction manquante' }, 400);

    const db = adminClient();
    const { data: payment } = await db
      .from('payments')
      .select('id, booking_id, amount, currency, status')
      .eq('transaction_id', transactionId)
      .single();
    if (!payment) return json({ error: 'Transaction inconnue' }, 404);
    if (payment.status === 'accepte') return json({ status: 'confirmee' });

    const check = await checkTransaction(transactionId);

    if (check.accepted) {
      const sameAmount = check.amount !== null && check.amount >= Number(payment.amount);
      const sameCurrency = !check.currency || check.currency.toUpperCase() === String(payment.currency).toUpperCase();
      if (!sameAmount || !sameCurrency) {
        console.error('Montant ou devise différents pour', transactionId);
        await db.from('payments').update({ provider_payload: check.raw, updated_at: new Date().toISOString() }).eq('id', payment.id);
        return json({ status: 'a_verifier' });
      }
      await db.from('payments')
        .update({ status: 'accepte', provider_payload: check.raw, updated_at: new Date().toISOString() })
        .eq('id', payment.id);
      // Confirme même si le délai est passé : l'argent est arrivé. Si les dates ont été
      // reprises entre-temps, la contrainte de la base refusera et l'équipe remboursera.
      const { error } = await db.from('bookings')
        .update({ status: 'confirmee', confirmed_at: new Date().toISOString(), expires_at: null })
        .eq('id', payment.booking_id)
        .in('status', ['en_attente_paiement', 'annulee']);
      if (error) {
        console.error('Paiement reçu mais réservation impossible à confirmer', payment.booking_id, error.message);
        // L'argent est arrivé mais les dates ont été reprises : on le note pour que l'équipe rembourse
        const { data: b } = await db.from('bookings').select('total_usd').eq('id', payment.booking_id).single();
        await db.from('bookings')
          .update({
            refund_usd: b?.total_usd ?? 0,
            refund_status: 'a_rembourser',
            payout_status: 'annule',
            cancel_reason: 'Paiement reçu après la fin du délai : les dates avaient été reprises.',
          })
          .eq('id', payment.booking_id);
        await db.from('incidents').insert({
          booking_id: payment.booking_id,
          reporter_id: null,
          kind: 'autre',
          description: `Paiement ${transactionId} reçu après la fin du délai, dates déjà reprises : rembourser le voyageur ou lui proposer d'autres dates.`,
          within_guarantee: true,
        });
        return json({ status: 'a_rembourser' });
      }
      return json({ status: 'confirmee' });
    }

    if (check.refused) {
      await db.from('payments')
        .update({ status: 'refuse', provider_payload: check.raw, updated_at: new Date().toISOString() })
        .eq('id', payment.id);
      return json({ status: 'refuse' });
    }

    return json({ status: 'en_cours' });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erreur interne' }, 500);
  }
});
