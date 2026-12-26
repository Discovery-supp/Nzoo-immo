// Outils partagés pour CinetPay. Les clés ne vivent que dans les secrets
// Supabase (Project Settings > Edge Functions > Secrets), jamais dans le code.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.45.4';

export const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('SITE_URL') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Secret manquant : ${name}`);
  return value;
}

export function adminClient(): SupabaseClient {
  return createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  });
}

/** Montant à demander à CinetPay, dans la devise choisie. */
export function amountInCurrency(totalUsd: number, settingsRate?: number | null): { amount: number; currency: string } {
  const currency = (Deno.env.get('CINETPAY_CURRENCY') ?? 'USD').toUpperCase();
  if (currency === 'USD') {
    return { amount: Math.ceil(totalUsd), currency };
  }
  // CDF : taux réglé par l'équipe dans l'écran Équipe (ou à défaut dans les
  // secrets), arrondi au multiple de 5 supérieur
  const rate = Number(settingsRate ?? requireEnv('USD_TO_CDF_RATE'));
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('USD_TO_CDF_RATE invalide');
  return { amount: Math.ceil((totalUsd * rate) / 5) * 5, currency };
}

export type CinetPayCheck = {
  accepted: boolean;
  refused: boolean;
  amount: number | null;
  currency: string | null;
  raw: unknown;
};

/** Demande à CinetPay l'état réel d'une transaction (seule source de vérité). */
export async function checkTransaction(transactionId: string): Promise<CinetPayCheck> {
  const res = await fetch('https://api-checkout.cinetpay.com/v2/payment/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apikey: requireEnv('CINETPAY_API_KEY'),
      site_id: requireEnv('CINETPAY_SITE_ID'),
      transaction_id: transactionId,
    }),
  });
  const raw = await res.json().catch(() => null) as
    | { code?: string; data?: { status?: string; amount?: string | number; currency?: string } }
    | null;
  const status = raw?.data?.status ?? '';
  return {
    accepted: raw?.code === '00' && status === 'ACCEPTED',
    refused: status === 'REFUSED' || status === 'CANCELED',
    amount: raw?.data?.amount != null ? Number(raw.data.amount) : null,
    currency: raw?.data?.currency ?? null,
    raw,
  };
}
