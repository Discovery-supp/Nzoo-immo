import type { BookingStatus, ListingStatus, PropertyType, RainyAccess, WaterSource } from './types';

/** Les 24 communes de Kinshasa */
export const COMMUNES = [
  'Bandalungwa', 'Barumbu', 'Bumbu', 'Gombe', 'Kalamu', 'Kasa-Vubu', 'Kimbanseke', 'Kinshasa',
  'Kintambo', 'Kisenso', 'Lemba', 'Limete', 'Lingwala', 'Makala', 'Maluku', 'Masina',
  'Matete', 'Mont-Ngafula', 'Ndjili', 'Ngaba', 'Ngaliema', 'Ngiri-Ngiri', 'Nsele', 'Selembao',
] as const;

export const PROPERTY_TYPES: Record<PropertyType, string> = {
  appartement: 'Appartement',
  studio: 'Studio',
  maison: 'Maison',
  villa: 'Villa',
  chambre: 'Chambre',
};

export const WATER_SOURCES: Record<WaterSource, string> = {
  regideso: 'REGIDESO (réseau public)',
  forage: 'Forage',
  citerne: 'Citerne livrée',
  mixte: 'REGIDESO + forage ou citerne',
};

export const RAINY_ACCESS: Record<RainyAccess, string> = {
  facile: 'Facile, route asphaltée',
  moyen: 'Possible, quelques passages difficiles',
  difficile: 'Difficile en cas de forte pluie',
};

export const AMENITIES: Record<string, string> = {
  climatisation: 'Climatisation',
  ventilateur: 'Ventilateur',
  cuisine: 'Cuisine équipée',
  refrigerateur: 'Réfrigérateur',
  television: 'Télévision',
  eau_chaude: 'Eau chaude',
  parking: 'Parking',
  lave_linge: 'Lave-linge',
  espace_travail: 'Espace de travail',
  piscine: 'Piscine',
  balcon: 'Balcon ou terrasse',
  menage: 'Ménage pendant le séjour',
  draps: 'Draps et serviettes',
  moustiquaire: 'Moustiquaires',
};

export const SECURITY_FEATURES: Record<string, string> = {
  gardien: 'Gardien 24 h/24',
  cloture: 'Parcelle clôturée',
  portail: 'Portail fermé à clé',
  camera: 'Caméras',
  quartier_calme: 'Quartier calme',
};

export const LISTING_STATUS: Record<ListingStatus, { label: string; tone: string }> = {
  brouillon: { label: 'Brouillon', tone: 'bg-gray-100 text-gray-700' },
  en_attente: { label: 'Visite de vérification à faire', tone: 'bg-amber-100 text-amber-800' },
  publie: { label: 'Publié', tone: 'bg-emerald-100 text-emerald-800' },
  refuse: { label: 'Refusé', tone: 'bg-red-100 text-red-700' },
  suspendu: { label: 'Suspendu', tone: 'bg-red-100 text-red-700' },
};

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: string }> = {
  en_attente_paiement: { label: 'En attente de paiement', tone: 'bg-amber-100 text-amber-800' },
  confirmee: { label: 'Confirmée', tone: 'bg-emerald-100 text-emerald-800' },
  annulee: { label: 'Annulée', tone: 'bg-gray-100 text-gray-600' },
  terminee: { label: 'Terminée', tone: 'bg-primary-50 text-primary-700' },
};

export const SUPPORT_WHATSAPP = (import.meta.env.VITE_SUPPORT_WHATSAPP as string | undefined) ?? '';
