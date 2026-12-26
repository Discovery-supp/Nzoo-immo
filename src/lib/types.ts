export type Role = 'voyageur' | 'hote' | 'admin';

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  role: Role;
  created_at: string;
}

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

export interface Listing {
  id: string;
  host_id: string;
  title: string;
  description: string;
  property_type: PropertyType;
  commune: string;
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
  security_features: string[];
  rainy_season_access: RainyAccess | null;
  status: ListingStatus;
  verified_at: string | null;
  verification_notes: string;
  created_at: string;
  updated_at: string;
  listing_photos?: ListingPhoto[];
}

export type ListingDraft = Omit<
  Listing,
  'id' | 'host_id' | 'status' | 'verified_at' | 'verification_notes' | 'created_at' | 'updated_at' | 'listing_photos'
>;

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
  status: BookingStatus;
  guest_phone: string;
  guest_message: string;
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
  cleaning_fee_usd: number;
  service_fee_usd: number;
  total_usd: number;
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
