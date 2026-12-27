import type { Listing } from './types';

/** Centres approximatifs des communes de Kinshasa, pour placer un logement sans coordonnées. */
const COMMUNE_CENTERS: Record<string, [number, number]> = {
  Bandalungwa: [-4.35, 15.283],
  Barumbu: [-4.319, 15.322],
  Bumbu: [-4.37, 15.29],
  Gombe: [-4.31, 15.3],
  Kalamu: [-4.342, 15.312],
  'Kasa-Vubu': [-4.345, 15.3],
  Kimbanseke: [-4.43, 15.39],
  Kinshasa: [-4.325, 15.312],
  Kintambo: [-4.331, 15.272],
  Kisenso: [-4.41, 15.34],
  Lemba: [-4.4, 15.315],
  Limete: [-4.36, 15.348],
  Lingwala: [-4.329, 15.298],
  Makala: [-4.38, 15.31],
  Maluku: [-4.06, 15.56],
  Masina: [-4.383, 15.39],
  Matete: [-4.385, 15.34],
  'Mont-Ngafula': [-4.42, 15.25],
  Ndjili: [-4.4, 15.37],
  Ngaba: [-4.385, 15.32],
  Ngaliema: [-4.35, 15.255],
  'Ngiri-Ngiri': [-4.355, 15.3],
  Nsele: [-4.37, 15.5],
  Selembao: [-4.39, 15.28],
};
const KINSHASA: [number, number] = [-4.33, 15.31];

/** Petit décalage stable (quelques centaines de mètres) pour ne pas empiler les logements d'une même commune. */
function jitter(id: string): [number, number] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const a = ((h & 0xffff) / 0xffff - 0.5) * 0.012;
  const b = (((h >>> 16) & 0xffff) / 0xffff - 0.5) * 0.012;
  return [a, b];
}

/**
 * Position à afficher sur la carte : celle du quartier si l'annonce en a une, sinon le centre de la commune
 * légèrement décalé. Arrondie à environ 100 m : la carte ne montre jamais l'adresse exacte.
 */
export function approxPosition(l: Listing): [number, number] {
  const round = (x: number) => Math.round(x * 1000) / 1000;
  if (l.latitude != null && l.longitude != null) return [round(Number(l.latitude)), round(Number(l.longitude))];
  const base = COMMUNE_CENTERS[l.commune] ?? KINSHASA;
  const [a, b] = jitter(l.id);
  return [round(base[0] + a), round(base[1] + b)];
}
