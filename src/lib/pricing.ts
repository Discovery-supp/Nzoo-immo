import type { Listing } from './types';

/**
 * Estimation du prix final pour l'affichage des listes. Le montant payé reste
 * celui calculé par la base (quote_booking) ; cette formule suit la même règle.
 */
export function estimateTotal(listing: Listing, nights: number, guestFeeRate: number): number {
  const sub = listing.price_per_night_usd * nights;
  let pct = 0;
  if (nights >= 28 && listing.monthly_discount_pct > 0) pct = listing.monthly_discount_pct;
  else if (nights >= 7 && listing.weekly_discount_pct > 0) pct = listing.weekly_discount_pct;
  const base = sub - Math.round(sub * pct) / 100;
  return Math.round((base + Number(listing.cleaning_fee_usd) + base * guestFeeRate) * 100) / 100;
}

/** Prix d'une nuit, ménage réparti, pour un séjour type de 3 nuits. */
export function allInNightly(listing: Listing, guestFeeRate: number): number {
  return Math.round(estimateTotal(listing, Math.max(3, listing.min_nights), guestFeeRate) / Math.max(3, listing.min_nights));
}
