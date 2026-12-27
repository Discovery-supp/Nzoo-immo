import { supabase } from './supabase';
import type {
  HostScore,
  HostMoneyRow,
  HostOverview,
  AppSettings,
  Booking,
  BookingMessage,
  CalendarSync,
  GuestCard,
  Incident,
  IncidentKind,
  Review,
  ReviewStats,
  StayPhoto,
  Listing,
  ListingDraft,
  ListingPhoto,
  ListingPrivateInfo,
  ListingStatus,
  Payment,
  Profile,
  Quote,
  SearchFilters,
} from './types';

const LISTING_WITH_PHOTOS = '*, listing_photos(id, listing_id, storage_path, position)';

function sortPhotos<T extends { listing_photos?: ListingPhoto[] }>(row: T): T {
  if (row.listing_photos) row.listing_photos = [...row.listing_photos].sort((a, b) => a.position - b.position);
  return row;
}

// ---------------------------------------------------------------- Logements

export async function searchListings(filters: SearchFilters): Promise<Listing[]> {
  let query = supabase.from('listings').select(LISTING_WITH_PHOTOS).eq('status', 'publie');
  if (filters.commune) query = query.eq('commune', filters.commune);
  if (filters.guests) query = query.gte('max_guests', filters.guests);
  if (filters.maxPrice) query = query.lte('price_per_night_usd', filters.maxPrice);
  if (filters.power24h) query = query.or('snel_hours_per_day.eq.24,has_generator.eq.true,has_solar.eq.true');
  if (filters.backupPower) query = query.or('has_generator.eq.true,has_solar.eq.true');
  const { data, error } = await query.order('verified_at', { ascending: false, nullsFirst: false }).limit(60);
  if (error) throw error;
  let rows = await withHostScores((data as Listing[]).map(sortPhotos));
  // Les hôtes les mieux notés passent devant. Un nouvel hôte (moins de 3 avis)
  // compte pour 65, pour qu'il ait sa chance sans passer devant les bons hôtes.
  rows = rows
    .map((l, i) => ({ l, i, rank: l.host_score ?? 65 }))
    .sort((a, b) => b.rank - a.rank || a.i - b.i)
    .map((x) => x.l);

  // Écarte les logements déjà pris sur les dates demandées
  if (filters.checkIn && filters.checkOut && rows.length) {
    const checks = await Promise.all(
      rows.map((l) => unavailableDays(l.id, filters.checkIn!, filters.checkOut!).catch(() => [] as string[])),
    );
    rows = rows.filter((l, i) => {
      const lastNight = new Date(`${filters.checkOut}T00:00:00Z`);
      lastNight.setUTCDate(lastNight.getUTCDate() - 1);
      const last = lastNight.toISOString().slice(0, 10);
      return !checks[i].some((d) => d >= filters.checkIn! && d <= last) && l.min_nights <= nightsSafe(filters);
    });
  }
  return rows;
}

function nightsSafe(f: SearchFilters): number {
  if (!f.checkIn || !f.checkOut) return 999;
  return Math.round((Date.parse(f.checkOut) - Date.parse(f.checkIn)) / 86_400_000);
}

export async function getListing(id: string): Promise<Listing | null> {
  const { data, error } = await supabase.from('listings').select(LISTING_WITH_PHOTOS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? (await withHostScores([sortPhotos(data as Listing)]))[0] : null;
}

/** Note de chaque hôte (sur 100), calculée par la base. */
export async function hostScores(): Promise<Record<string, HostScore>> {
  const { data, error } = await supabase.rpc('host_scores');
  if (error) return {};
  return Object.fromEntries(((data ?? []) as HostScore[]).map((h) => [h.host_id, { ...h, avg_rating: h.avg_rating == null ? null : Number(h.avg_rating) }]));
}

async function withHostScores(rows: Listing[]): Promise<Listing[]> {
  if (!rows.length) return rows;
  const scores = await hostScores();
  return rows.map((l) => ({ ...l, host_level: scores[l.host_id]?.level ?? 'nouveau', host_score: scores[l.host_id]?.score ?? null }));
}

export async function hostFirstName(hostId: string): Promise<string> {
  const { data } = await supabase.rpc('host_public_name', { p_host_id: hostId });
  return (data as string | null) ?? 'Hôte';
}

export async function unavailableDays(listingId: string, from: string, to: string): Promise<string[]> {
  const { data, error } = await supabase.rpc('listing_unavailable_days', {
    p_listing_id: listingId,
    p_from: from,
    p_to: to,
  });
  if (error) throw error;
  return (data as string[]) ?? [];
}

export async function quote(listingId: string, checkIn: string, checkOut: string): Promise<Quote> {
  const { data, error } = await supabase.rpc('quote_booking', {
    p_listing_id: listingId,
    p_check_in: checkIn,
    p_check_out: checkOut,
  });
  if (error) throw error;
  const row = (data as Quote[])[0];
  return {
    nights: row.nights,
    price_per_night_usd: Number(row.price_per_night_usd),
    subtotal_usd: Number(row.subtotal_usd),
    discount_usd: Number(row.discount_usd),
    discount_label: row.discount_label ?? '',
    cleaning_fee_usd: Number(row.cleaning_fee_usd),
    service_fee_usd: Number(row.service_fee_usd),
    total_usd: Number(row.total_usd),
    host_fee_usd: Number(row.host_fee_usd),
    host_payout_usd: Number(row.host_payout_usd),
  };
}

export async function getPrivateInfo(listingId: string): Promise<ListingPrivateInfo | null> {
  const { data, error } = await supabase.from('listing_private_info').select('*').eq('listing_id', listingId).maybeSingle();
  if (error) throw error;
  return data as ListingPrivateInfo | null;
}

// ---------------------------------------------------------------- Réservations

export async function createBooking(params: {
  listingId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  phone: string;
  message: string;
  onBehalfName?: string;
  onBehalfPhone?: string;
  company?: string;
  airportPickup?: boolean;
}): Promise<Booking> {
  const { data, error } = await supabase.rpc('create_booking', {
    p_listing_id: params.listingId,
    p_check_in: params.checkIn,
    p_check_out: params.checkOut,
    p_guests: params.guests,
    p_phone: params.phone,
    p_message: params.message,
    p_on_behalf_name: params.onBehalfName ?? '',
    p_on_behalf_phone: params.onBehalfPhone ?? '',
    p_company: params.company ?? '',
    p_airport_pickup: params.airportPickup ?? false,
  });
  if (error) throw error;
  return data as Booking;
}

export async function cancelBooking(id: string, reason = ''): Promise<Booking> {
  const { data, error } = await supabase.rpc('cancel_booking', { p_booking_id: id, p_reason: reason });
  if (error) throw error;
  return data as Booking;
}

const BOOKING_WITH_LISTING =
  '*, listing:listings(id, title, commune, quartier, host_id, listing_photos(id, listing_id, storage_path, position))';

export async function getBooking(id: string): Promise<Booking | null> {
  const { data, error } = await supabase.from('bookings').select(BOOKING_WITH_LISTING).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Booking | null;
}

export async function myTrips(userId: string): Promise<Booking[]> {
  const { data, error } = await supabase
    .from('bookings')
    .select(BOOKING_WITH_LISTING)
    .eq('guest_id', userId)
    .order('check_in', { ascending: false });
  if (error) throw error;
  return data as Booking[];
}

export async function bookingPayments(bookingId: string): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('payments')
    .select('id, booking_id, transaction_id, amount, currency, status, created_at')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as Payment[];
}

/** Ouvre le paiement mobile money (fonction serveur) et renvoie l'adresse CinetPay. */
export async function startPayment(bookingId: string, channel?: 'MOBILE_MONEY' | 'CREDIT_CARD'): Promise<string> {
  const { data, error } = await supabase.functions.invoke('create-payment', { body: { booking_id: bookingId, channel } });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const body = ctx ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? error.message);
  }
  return (data as { payment_url: string }).payment_url;
}

/** Redemande l'état d'une transaction à CinetPay (via la fonction serveur). */
export async function refreshPayment(transactionId: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('cinetpay-notify', { body: { transaction_id: transactionId } });
  if (error) throw error;
  return (data as { status: string }).status;
}

// ---------------------------------------------------------------- Espace hôte

export async function hostListings(hostId: string): Promise<Listing[]> {
  const { data, error } = await supabase
    .from('listings')
    .select(LISTING_WITH_PHOTOS)
    .eq('host_id', hostId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data as Listing[]).map(sortPhotos);
}

export async function hostBookings(listingIds: string[]): Promise<Booking[]> {
  if (!listingIds.length) return [];
  const { data, error } = await supabase
    .from('bookings')
    .select(BOOKING_WITH_LISTING)
    .in('listing_id', listingIds)
    .order('check_in', { ascending: true });
  if (error) throw error;
  return data as Booking[];
}

export async function saveListing(id: string | null, draft: ListingDraft, submit: boolean): Promise<Listing> {
  const status: ListingStatus = submit ? 'en_attente' : 'brouillon';
  if (id) {
    const { data, error } = await supabase
      .from('listings')
      .update({ ...draft, ...(submit ? { status } : {}) })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;
    return data as Listing;
  }
  const { data: userData } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('listings')
    .insert({ ...draft, status, host_id: userData.user?.id })
    .select('*')
    .single();
  if (error) throw error;
  return data as Listing;
}

export async function savePrivateInfo(info: ListingPrivateInfo): Promise<void> {
  const { error } = await supabase.from('listing_private_info').upsert({ ...info, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function deleteListing(id: string): Promise<void> {
  const { error } = await supabase.from('listings').delete().eq('id', id);
  if (error) throw error;
}

/**
 * Réduit une photo de téléphone (souvent 3 à 6 Mo) à 1600 px de large en JPEG,
 * pour que les pages restent légères sur le réseau mobile. Garde le fichier
 * d'origine s'il est déjà petit ou si le navigateur ne sait pas le lire.
 */
async function shrinkPhoto(file: File, maxSide = 1600, quality = 0.82): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < 400_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export async function uploadPhoto(userId: string, listingId: string, original: File, position: number): Promise<ListingPhoto> {
  const file = await shrinkPhoto(original);
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${userId}/${listingId}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await supabase.storage.from('listing-photos').upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (upErr) throw upErr;
  const { data, error } = await supabase
    .from('listing_photos')
    .insert({ listing_id: listingId, storage_path: path, position })
    .select('*')
    .single();
  if (error) throw error;
  return data as ListingPhoto;
}

export async function removePhoto(photo: ListingPhoto): Promise<void> {
  await supabase.storage.from('listing-photos').remove([photo.storage_path]);
  const { error } = await supabase.from('listing_photos').delete().eq('id', photo.id);
  if (error) throw error;
}

export async function blockedDays(listingId: string): Promise<string[]> {
  const { data, error } = await supabase.from('blocked_dates').select('day').eq('listing_id', listingId).order('day');
  if (error) throw error;
  return (data as { day: string }[]).map((r) => r.day);
}

export async function setBlockedDay(listingId: string, day: string, blocked: boolean): Promise<void> {
  const { error } = blocked
    ? await supabase.from('blocked_dates').upsert({ listing_id: listingId, day })
    : await supabase.from('blocked_dates').delete().eq('listing_id', listingId).eq('day', day);
  if (error) throw error;
}

// ---------------------------------------------------------------- Profil

export async function getProfile(id: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export async function updateProfile(
  id: string,
  patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'role' | 'payout_method' | 'payout_number' | 'payout_bank_name' | 'payout_account_name' | 'payout_account_number'>>,
): Promise<Profile> {
  const { data, error } = await supabase.from('profiles').update(patch).eq('id', id).select('*').single();
  if (error) throw error;
  return data as Profile;
}

// ---------------------------------------------------------------- Équipe

export async function adminListings(status: ListingStatus | 'tous'): Promise<Listing[]> {
  let q = supabase.from('listings').select(LISTING_WITH_PHOTOS).order('updated_at', { ascending: false }).limit(200);
  if (status !== 'tous') q = q.eq('status', status);
  const { data, error } = await q;
  if (error) throw error;
  return (data as Listing[]).map(sortPhotos);
}

export async function adminReviewListing(
  id: string,
  status: ListingStatus,
  notes: string,
  ownershipChecked: boolean,
  photosByTeam: boolean,
): Promise<void> {
  const { error } = await supabase.rpc('admin_review_listing', {
    p_listing_id: id,
    p_status: status,
    p_notes: notes,
    p_ownership_checked: ownershipChecked,
    p_photos_by_team: photosByTeam,
  });
  if (error) throw error;
}

export async function adminBookings(): Promise<Booking[]> {
  const { data, error } = await supabase
    .from('bookings')
    .select(BOOKING_WITH_LISTING)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data as Booking[];
}

export async function adminConfirmPaid(id: string): Promise<void> {
  const { error } = await supabase.rpc('admin_confirm_booking_paid', { p_booking_id: id });
  if (error) throw error;
}

// ---------------------------------------------------------------- Réglages

export async function getSettings(): Promise<AppSettings | null> {
  const { data, error } = await supabase.from('app_settings').select('*').eq('id', true).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    ...(data as AppSettings),
    service_fee_rate: Number(data.service_fee_rate),
    host_fee_rate: Number(data.host_fee_rate ?? 0.1),
    usd_to_cdf_rate: n(data.usd_to_cdf_rate),
    airport_pickup_price_usd: n(data.airport_pickup_price_usd),
  };
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<void> {
  const { error } = await supabase
    .from('app_settings')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', true);
  if (error) throw error;
}

// ---------------------------------------------------------------- Avis

export async function reviewStats(listingIds: string[]): Promise<Record<string, ReviewStats>> {
  if (!listingIds.length) return {};
  const { data, error } = await supabase.from('listing_review_stats').select('*').in('listing_id', listingIds);
  if (error) return {};
  const out: Record<string, ReviewStats> = {};
  for (const r of data as ReviewStats[]) out[r.listing_id] = { ...r, avg_rating: Number(r.avg_rating) };
  return out;
}

export async function listingReviews(listingId: string): Promise<Review[]> {
  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .eq('listing_id', listingId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data as Review[];
}

export async function bookingReview(bookingId: string): Promise<Review | null> {
  const { data, error } = await supabase.from('reviews').select('*').eq('booking_id', bookingId).maybeSingle();
  if (error) throw error;
  return data as Review | null;
}

export async function hostReviews(listingIds: string[]): Promise<Review[]> {
  if (!listingIds.length) return [];
  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .in('listing_id', listingIds)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return data as Review[];
}

export async function leaveReview(bookingId: string, rating: number, realityMatched: boolean, comment: string): Promise<Review> {
  const { data, error } = await supabase.rpc('leave_review', {
    p_booking_id: bookingId,
    p_rating: rating,
    p_reality_matched: realityMatched,
    p_comment: comment,
  });
  if (error) throw error;
  return data as Review;
}

export async function replyReview(reviewId: string, reply: string): Promise<Review> {
  const { data, error } = await supabase.rpc('reply_review', { p_review_id: reviewId, p_reply: reply });
  if (error) throw error;
  return data as Review;
}

// ---------------------------------------------------------------- Séjour : arrivée, incidents, état des lieux, messages

export async function markArrived(bookingId: string): Promise<Booking> {
  const { data, error } = await supabase.rpc('mark_arrived', { p_booking_id: bookingId });
  if (error) throw error;
  return data as Booking;
}

export async function hostCancelBooking(bookingId: string, reason: string): Promise<Booking> {
  const { data, error } = await supabase.rpc('host_cancel_booking', { p_booking_id: bookingId, p_reason: reason });
  if (error) throw error;
  return data as Booking;
}

export async function reportIncident(bookingId: string, kind: IncidentKind, description: string): Promise<Incident> {
  const { data, error } = await supabase.rpc('report_incident', {
    p_booking_id: bookingId,
    p_kind: kind,
    p_description: description,
  });
  if (error) throw error;
  return data as Incident;
}

export async function bookingIncidents(bookingId: string): Promise<Incident[]> {
  const { data, error } = await supabase
    .from('incidents')
    .select('*')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as Incident[];
}

export async function guestCard(bookingId: string): Promise<GuestCard | null> {
  const { data, error } = await supabase.rpc('booking_guest_card', { p_booking_id: bookingId });
  if (error) throw error;
  return ((data as GuestCard[]) ?? [])[0] ?? null;
}

export async function bookingMessages(bookingId: string): Promise<BookingMessage[]> {
  const { data, error } = await supabase
    .from('booking_messages')
    .select('*')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: true })
    .limit(300);
  if (error) throw error;
  return data as BookingMessage[];
}

export async function sendMessage(bookingId: string, body: string): Promise<void> {
  const { error } = await supabase.from('booking_messages').insert({ booking_id: bookingId, body });
  if (error) throw error;
}

export const STAY_BUCKET = 'stay-photos';

export async function stayPhotos(bookingId: string): Promise<Array<StayPhoto & { url: string }>> {
  const { data, error } = await supabase
    .from('stay_photos')
    .select('*')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  const rows = data as StayPhoto[];
  if (!rows.length) return [];
  const { data: signed } = await supabase.storage
    .from(STAY_BUCKET)
    .createSignedUrls(rows.map((r) => r.storage_path), 3600);
  return rows.map((r, i) => ({ ...r, url: signed?.[i]?.signedUrl ?? '' }));
}

export async function uploadStayPhoto(bookingId: string, userId: string, moment: 'arrivee' | 'depart', file: File): Promise<void> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${bookingId}/${moment}-${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await supabase.storage.from(STAY_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) throw upErr;
  const { error } = await supabase
    .from('stay_photos')
    .insert({ booking_id: bookingId, moment, storage_path: path, uploaded_by: userId });
  if (error) throw error;
}

// ---------------------------------------------------------------- Calendrier Airbnb / Booking

export function calendarExportUrl(listingId: string): string {
  const base = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
  return `${base.replace(/\/$/, '')}/functions/v1/calendar?listing=${listingId}`;
}

export async function getCalendarSync(listingId: string): Promise<CalendarSync | null> {
  const { data, error } = await supabase.from('listing_calendar_sync').select('*').eq('listing_id', listingId).maybeSingle();
  if (error) throw error;
  return data as CalendarSync | null;
}

export async function saveCalendarUrl(listingId: string, url: string): Promise<void> {
  const { error } = await supabase
    .from('listing_calendar_sync')
    .upsert({ listing_id: listingId, import_url: url.trim(), updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function syncCalendar(listingId: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('calendar-sync', { body: { listing_id: listingId } });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const body = ctx ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? error.message);
  }
  return (data as { result: string }).result;
}

// ---------------------------------------------------------------- Équipe : suivi après paiement

export async function adminIncidents(onlyOpen: boolean): Promise<Array<Incident & { booking?: Booking }>> {
  let q = supabase
    .from('incidents')
    .select(`*, booking:bookings(${BOOKING_WITH_LISTING})`)
    .order('created_at', { ascending: false })
    .limit(200);
  if (onlyOpen) q = q.neq('status', 'resolu');
  const { data, error } = await q;
  if (error) throw error;
  return data as Array<Incident & { booking?: Booking }>;
}

export async function adminUpdateIncident(id: string, status: Incident['status'], resolution: string): Promise<void> {
  const { error } = await supabase.rpc('admin_update_incident', { p_incident_id: id, p_status: status, p_resolution: resolution });
  if (error) throw error;
}

export async function adminPayouts(): Promise<Booking[]> {
  const { data, error } = await supabase
    .from('bookings')
    .select(BOOKING_WITH_LISTING)
    .eq('payout_status', 'a_verser')
    .in('status', ['confirmee', 'terminee', 'annulee'])
    .gt('host_payout_usd', 0)
    .order('check_in', { ascending: true })
    .limit(200);
  if (error) throw error;
  return data as Booking[];
}

export async function adminRefunds(): Promise<Booking[]> {
  const { data, error } = await supabase
    .from('bookings')
    .select(BOOKING_WITH_LISTING)
    .eq('refund_status', 'a_rembourser')
    .order('cancelled_at', { ascending: true })
    .limit(200);
  if (error) throw error;
  return data as Booking[];
}

export async function adminMarkPayout(bookingId: string, reference: string): Promise<void> {
  const { error } = await supabase.rpc('admin_mark_payout', { p_booking_id: bookingId, p_reference: reference });
  if (error) throw error;
}

export async function adminMarkRefunded(bookingId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_mark_refunded', { p_booking_id: bookingId });
  if (error) throw error;
}

export async function adminProfiles(search: string): Promise<Profile[]> {
  let q = supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(100);
  if (search.trim()) q = q.or(`full_name.ilike.%${search.trim().replace(/[%,()]/g, '')}%,phone.ilike.%${search.trim().replace(/[%,()]/g, '')}%`);
  const { data, error } = await q;
  if (error) throw error;
  return data as Profile[];
}

export async function adminProfilesByIds(ids: string[]): Promise<Record<string, Profile>> {
  if (!ids.length) return {};
  const { data, error } = await supabase.from('profiles').select('*').in('id', ids);
  if (error) throw error;
  return Object.fromEntries((data as Profile[]).map((p) => [p.id, p]));
}

export async function adminConfirmPayoutNumber(hostId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_confirm_payout_number', { p_host_id: hostId });
  if (error) throw error;
}

export async function adminSetIdentityVerified(userId: string, verified: boolean): Promise<void> {
  const { error } = await supabase.rpc('admin_set_identity_verified', { p_user_id: userId, p_verified: verified });
  if (error) throw error;
}

// ------------------------------------------------------------ Hôtes (équipe)

export async function adminHostOverview(): Promise<HostOverview[]> {
  const { data, error } = await supabase.rpc('admin_host_overview');
  if (error) throw error;
  return (data ?? []) as HostOverview[];
}

export async function adminHostMoney(hostId: string): Promise<HostMoneyRow[]> {
  const { data, error } = await supabase.rpc('admin_host_money', { p_host_id: hostId });
  if (error) throw error;
  return (data ?? []) as HostMoneyRow[];
}

export async function adminRemindHost(hostId: string, note: string): Promise<void> {
  const { error } = await supabase.rpc('admin_remind_host', { p_host_id: hostId, p_note: note });
  if (error) throw error;
}

export async function adminBanHost(hostId: string, reason: string): Promise<number> {
  const { data, error } = await supabase.rpc('admin_ban_host', { p_host_id: hostId, p_reason: reason });
  if (error) throw error;
  return Number(data ?? 0);
}

export async function adminUnbanHost(hostId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_unban_host', { p_host_id: hostId });
  if (error) throw error;
}
