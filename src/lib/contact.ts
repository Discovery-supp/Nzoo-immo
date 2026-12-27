import { isValidPhoneNumber, parsePhoneNumberFromString } from 'libphonenumber-js/min';
import { supabase } from './supabase';

/** E-mail bien formé (nom@domaine.ext), sans espace. */
export function isValidEmail(raw: string): boolean {
  const v = raw.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 254;
}

/**
 * Numéro valide en RDC (08x, 09x… ou +243) ou à l'étranger avec l'indicatif (+33, +32…).
 * Renvoie le numéro au format international (+243 81 234 5678) ou null.
 */
export function normalizePhone(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  if (!isValidPhoneNumber(v, 'CD')) return null;
  const p = parsePhoneNumberFromString(v, 'CD');
  return p ? p.formatInternational() : null;
}

/** Envoie un code de connexion à usage unique par e-mail (crée le compte au besoin, sans mot de passe). */
export async function sendEmailCode(email: string, next: string, meta: Record<string, string> = {}) {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${window.location.origin}/auth/callback?suite=${encodeURIComponent(next)}`,
      data: meta,
    },
  });
  if (error) throw error;
}

/** Vérifie le code reçu. Un nouveau voyageur reçoit le mail « inscription », un ancien le mail « connexion ». */
export async function verifyEmailCode(email: string, code: string) {
  const token = code.replace(/\D/g, '');
  const mail = email.trim().toLowerCase();
  const first = await supabase.auth.verifyOtp({ email: mail, token, type: 'email' });
  if (!first.error) return;
  const second = await supabase.auth.verifyOtp({ email: mail, token, type: 'signup' });
  if (second.error) throw first.error;
}

export function translateOtpError(message: string): string {
  if (/not authorized/i.test(message)) {
    return "L'envoi d'e-mails n'est pas encore ouvert à toutes les adresses. Notre équipe le règle : en attendant, contactez-nous sur WhatsApp.";
  }
  if (/rate limit|too many|security purposes/i.test(message)) return 'Trop de demandes de code. Patientez une minute puis réessayez.';
  if (/email/i.test(message) && /invalid/i.test(message)) return "Cette adresse e-mail n'est pas acceptée. Vérifiez-la ou utilisez-en une autre.";
  if (/token|otp|code/i.test(message) && /expired|invalid/i.test(message)) return 'Ce code est incorrect ou a expiré. Vérifiez-le ou demandez-en un nouveau.';
  return message;
}
