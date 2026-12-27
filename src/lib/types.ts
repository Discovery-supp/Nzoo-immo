export type Role = 'voyageur' | 'hote' | 'admin';

export type PayoutMethod = 'orange_money' | 'mpesa' | 'airtel_money' | 'afrimoney' | 'virement';

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  role: Role;
  id_verified_at: string | null;
  payout_method: PayoutMethod | null;
  payout_number: string;
  payout_bank_name?: string;
  payout_account_name?: string;
  payout_account_number?: string;
  payout_check_needed?: boolean;
  payout_changed_at?: string | null;
  payout_previous?: string;
  banned_at?: string | null;
  ban_reason?: string;
  created_at: string;
}

export interface HostOverview {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  listings_total: number;
  listings_published: number;
  last_listing_update: string | null;
  last_booking_at: string | null;
  bookings_paid: number;
  paid_total_usd: number;
  payout_done_usd: number;
  payout_due_usd: number;
  last_payout_at: string | null;
  banned_at: string | null;
  ban_reason: string;
  last_reminder_at: string | null;
}

export interface HostMoneyRow {
  booking_id: string;
  listing_title: string;
  check_in: string;
  check_out: string;
  booking_status: string;
  total_usd: number;
  host_payout_usd: number;
  payout_status: 'a_verser' | 'verse' | 'annule';
  paid_out_at: string | null;
  payout_reference: string | null;
  payment_amount: number | null;
  payment_currency: string | null;
  payment_status: string | null;
  payment_at: string | null;
  confirmed_at: string | null;
}

export interface AppSettings {
  service_fee_rate: number;
  host_fee_rate: number;
  payment_hold_minutes: number;
  usd_to_cdf_rate: number | null;
  support_whatsapp: string;
  support_hours: string;
  support_reply_minutes: number;
  issue_window_hours: number;
  payout_delay_hours: number;
  airport_pickup_price_usd: number | null;
}

export type CancellationPolicy = 'flexible' | 'moderee' | 'stricte';

export type ListingStatus = 'brouillon' | 'en_attente' | 'publie' | 'refuse' | 'suspendu';
export type PropertyType = 'appartement' | 'studio' | 'maison' | 'villa' | 'chambre';
export type WaterSource = 'regideso' | 'forage' | 'citerne' | 'mixte';
export type RainyAccess = 'facile' | 'moyen' | 'difficile';

export interface ListingPhoto {
  id: string;
  listing_id: string;
  storage_path: string;
  position: number;
}

export type HostLevel = 'nouveau' | 'excellent' | 'bon' | 'a_suivre' | 'a_risque';

export interface HostScore {
  host_id: string;
  review_count: number;
  avg_rating: number | null;
  reality_pct: number | null;
  host_cancellations: number | null;
  incidents: number | null;
  score: number | null;
  level: HostLevel;
}

export interface Listing {
  id: string;
  host_id: string;
  host_level?: HostLevel;
  host_score?: number | null;
  title: string;
  description: string;
  property_type: PropertyType;
  commune: string;
  /** Position approximative (quartier), jamais l'adresse exacte */
  latitude: number | null;
  longitude: number | null;
  quartier: string;
  landmark: string;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  max_guests: number;
  price_per_night_usd: number;
  cleaning_fee_usd: number;
  min_nights: number;
  amenities: string[];
  house_rules: string;
  snel_hours_per_day: number | null;
  has_generator: boolean;
  has_solar: boolean;
  water_source: WaterSource | null;
  has_water_tank: boolean;
  has_wifi: boolean;
  wifi_mbps: number | null;
  has_hot_water: boolean;
  generator_hours_per_day: number | null;
  generator_fuel_included: boolean;
  security_features: string[];
  rainy_season_access: RainyAccess | null;
  weekly_discount_pct: number;
  monthly_discount_pct: number;
  cancellation_policy: CancellationPolicy;
  ownership_checked: boolean;
  photos_by_team: boolean;
  status: ListingStatus;
  verified_at: string | null;
  verification_notes: string;
  created_at: string;
  updated_at: string;
  listing_photos?: ListingPhoto[];
}

export type ListingDraft = Omit<
  Listing,
  | 'id'
  | 'host_id'
  | 'status'
  | 'verified_at'
  | 'verification_notes'
  | 'ownership_checked'
  | 'photos_by_team'
  | 'created_at'
  | 'updated_at'
  | 'listing_photos'
>;

export interface ReviewStats {
  listing_id: string;
  review_count: number;
  avg_rating: number;
  reality_match_pct: number;
}

export interface Review {
  id: string;
  booking_id: string;
  listing_id: string;
  author_name: string;
  rating: number;
  reality_matched: boolean;
  comment: string;
  host_reply: string;
  host_replied_at: string | null;
  created_at: string;
}

export interface ListingPrivateInfo {
  listing_id: string;
  address: string;
  access_instructions: string;
  host_phone: string;
}

export type BookingStatus = 'en_attente_paiement' | 'confirmee' | 'annulee' | 'terminee';

export interface Booking {
  id: string;
  listing_id: string;
  guest_id: string;
  check_in: string;
  check_out: string;
  guests: number;
  nights: number;
  price_per_night_usd: number;
  cleaning_fee_usd: number;
  service_fee_usd: number;
  total_usd: number;
  discount_usd: number;
  host_fee_usd: number;
  host_payout_usd: number;
  cancellation_policy: CancellationPolicy;
  status: BookingStatus;
  guest_phone: string;
  guest_message: string;
  on_behalf_name: string;
  on_behalf_phone: string;
  company_name: string;
  wants_airport_pickup: boolean;
  arrived_at: string | null;
  cancelled_by: 'voyageur' | 'hote' | 'equipe' | 'systeme' | null;
  cancel_reason: string;
  refund_usd: number;
  refund_status: 'aucun' | 'a_rembourser' | 'rembourse';
  payout_status: 'a_verser' | 'verse' | 'annule';
  paid_out_at: string | null;
  payout_reference: string;
  expires_at: string | null;
  confirmed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  listing?: Pick<Listing, 'id' | 'title' | 'commune' | 'quartier' | 'host_id'> & { listing_photos?: ListingPhoto[] };
}

export interface Quote {
  nights: number;
  price_per_night_usd: number;
  subtotal_usd: number;
  discount_usd: number;
  discount_label: string;
  cleaning_fee_usd: number;
  service_fee_usd: number;
  total_usd: number;
  host_fee_usd: number;
  host_payout_usd: number;
}

export type IncidentKind =
  | 'hote_annule'
  | 'logement_different'
  | 'acces_impossible'
  | 'courant'
  | 'eau'
  | 'securite'
  | 'proprete'
  | 'degats'
  | 'autre'
  | 'hote_banni';

export interface Incident {
  id: string;
  booking_id: string;
  kind: IncidentKind;
  description: string;
  within_guarantee: boolean;
  status: 'ouvert' | 'en_cours' | 'resolu';
  resolution: string;
  created_at: string;
  resolved_at: string | null;
}

export interface BookingMessage {
  id: string;
  booking_id: string;
  sender_id: string | null;
  sender_role: 'voyageur' | 'hote' | 'equipe';
  body: string;
  created_at: string;
}

export interface StayPhoto {
  id: string;
  booking_id: string;
  moment: 'arrivee' | 'depart';
  storage_path: string;
  uploaded_by: string | null;
  created_at: string;
}

export interface GuestCard {
  first_name: string;
  id_verified: boolean;
  member_since: string;
  past_stays: number;
}

export interface CalendarSync {
  listing_id: string;
  import_url: string;
  last_synced_at: string | null;
  last_result: string;
}

export interface Payment {
  id: string;
  booking_id: string;
  transaction_id: string;
  amount: number;
  currency: string;
  status: 'en_cours' | 'accepte' | 'refuse';
  created_at: string;
}

export interface SearchFilters {
  commune?: string;
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  maxPrice?: number;
  power24h?: boolean;
  backupPower?: boolean;
}
