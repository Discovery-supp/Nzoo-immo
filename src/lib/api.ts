import { supabase } from './supabase';
import type {
  Booking,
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
  let rows = (data as Listing[]).map(sortPhotos);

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
  return data ? sortPhotos(data as Listing) : null;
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
    cleaning_fee_usd: Number(row.cleaning_fee_usd),
    service_fee_usd: Number(row.service_fee_usd),
    total_usd: Number(row.total_usd),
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
}): Promise<Booking> {
  const { data, error } = await supabase.rpc('create_booking', {
    p_listing_id: params.listingId,
    p_check_in: params.checkIn,
    p_check_out: params.checkOut,
    p_guests: params.guests,
    p_phone: params.phone,
    p_message: params.message,
  });
  if (error) throw error;
  return data as Booking;
}

export async function cancelBooking(id: string): Promise<Booking> {
  const { data, error } = await supabase.rpc('cancel_booking', { p_booking_id: id });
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
export async function startPayment(bookingId: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('create-payment', { body: { booking_id: bookingId } });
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
    .in('status', ['en_attente_paiement', 'confirmee', 'terminee'])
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

export async function uploadPhoto(userId: string, listingId: string, file: File, position: number): Promise<ListingPhoto> {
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

export async function updateProfile(id: string, patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'role'>>): Promise<Profile> {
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

export async function adminReviewListing(id: string, status: ListingStatus, notes: string): Promise<void> {
  const { error } = await supabase.rpc('admin_review_listing', { p_listing_id: id, p_status: status, p_notes: notes });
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
