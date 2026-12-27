import type { BookingStatus, CancellationPolicy, IncidentKind, ListingStatus, PayoutMethod, PropertyType, RainyAccess, WaterSource } from './types';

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
  brouillon: { label: 'Brouillon', tone: 'bg-primary-100 text-primary-700' },
  en_attente: { label: 'Visite de vérification à faire', tone: 'bg-amber-100 text-amber-800' },
  publie: { label: 'Publié', tone: 'bg-emerald-100 text-emerald-800' },
  refuse: { label: 'Refusé', tone: 'bg-red-100 text-red-700' },
  suspendu: { label: 'Suspendu', tone: 'bg-red-100 text-red-700' },
};

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: string }> = {
  en_attente_paiement: { label: 'En attente de paiement', tone: 'bg-amber-100 text-amber-800' },
  confirmee: { label: 'Confirmée', tone: 'bg-emerald-100 text-emerald-800' },
  annulee: { label: 'Annulée', tone: 'bg-primary-100 text-primary-600' },
  terminee: { label: 'Terminée', tone: 'bg-primary-50 text-primary-700' },
};

/** Numéro WhatsApp de secours si l'équipe ne l'a pas encore réglé dans l'écran Équipe. */
export const SUPPORT_WHATSAPP = (import.meta.env.VITE_SUPPORT_WHATSAPP as string | undefined) ?? '';

export const CANCELLATION_POLICIES: Record<CancellationPolicy, { label: string; rule: string }> = {
  flexible: {
    label: 'Flexible',
    rule: 'Remboursement total jusqu\'à 24 h avant l\'arrivée, puis moitié du montant jusqu\'au jour d\'arrivée.',
  },
  moderee: {
    label: 'Modérée',
    rule: 'Remboursement total jusqu\'à 5 jours avant l\'arrivée, puis moitié du montant jusqu\'au jour d\'arrivée.',
  },
  stricte: {
    label: 'Stricte',
    rule: 'Moitié du montant remboursée jusqu\'à 7 jours avant l\'arrivée, rien ensuite.',
  },
};

/** La même liste courte pour tous les logements : pas de corvées au départ. */
export const DEPARTURE_CHECKLIST = [
  'Rendre les clés comme convenu avec l\'hôte',
  'Fermer les fenêtres et éteindre la climatisation',
  'Laisser les poubelles à l\'intérieur, dans la poubelle',
];

export const INCIDENT_KINDS: Record<IncidentKind, string> = {
  logement_different: 'Le logement ne correspond pas à l\'annonce',
  acces_impossible: 'Impossible d\'entrer dans le logement',
  courant: 'Problème de courant',
  eau: 'Problème d\'eau',
  securite: 'Problème de sécurité',
  proprete: 'Logement sale',
  degats: 'Dégâts constatés',
  hote_annule: 'Annulation par l\'hôte',
  autre: 'Autre problème',
  hote_banni: 'Hôte banni : réservation à reloger',
};

export const PAYOUT_METHODS: Record<PayoutMethod, string> = {
  orange_money: 'Orange Money',
  mpesa: 'M-Pesa (Vodacom)',
  airtel_money: 'Airtel Money',
  afrimoney: 'Afrimoney',
  virement: 'Virement bancaire',
};

/** Le moyen de versement de l'hôte, en clair (pour lui et l'équipe seulement). */
export function payoutLabel(p: { payout_method: PayoutMethod | null; payout_number?: string; payout_bank_name?: string; payout_account_name?: string; payout_account_number?: string } | undefined): string {
  if (!p?.payout_method) return 'moyen non renseigné';
  if (p.payout_method === 'virement') {
    return ['Virement', p.payout_bank_name, p.payout_account_name, p.payout_account_number].filter(Boolean).join(' · ');
  }
  return `${PAYOUT_METHODS[p.payout_method]} ${p.payout_number ?? ''}`.trim();
}

export function hasPayout(p: { payout_method: PayoutMethod | null; payout_number?: string; payout_account_number?: string } | null | undefined): boolean {
  if (!p?.payout_method) return false;
  return p.payout_method === 'virement' ? !!p.payout_account_number : !!p.payout_number;
}

export const HOST_LEVELS: Record<import('./types').HostLevel, { label: string; tone: string; hint: string }> = {
  excellent: { label: 'Hôte excellent', tone: 'bg-amber-100 text-amber-900', hint: 'Note de 85 ou plus : mis en avant dans la recherche.' },
  bon: { label: 'Bon hôte', tone: 'bg-emerald-100 text-emerald-800', hint: 'Note de 70 à 84.' },
  a_suivre: { label: 'À suivre', tone: 'bg-orange-100 text-orange-800', hint: 'Note de 50 à 69 : moins visible dans la recherche.' },
  a_risque: { label: 'À risque', tone: 'bg-red-100 text-red-800', hint: 'Note sous 50 : en bas de la recherche.' },
  nouveau: { label: 'Nouvel hôte', tone: 'bg-primary-50 text-primary-700', hint: 'Moins de 3 avis : pas encore noté.' },
};
