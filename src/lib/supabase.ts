import { createClient, processLock } from '@supabase/supabase-js';
import { DEMO_PHOTO_IDS, pexelsUrl } from './demoPhotos';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Vrai quand les variables Supabase sont présentes. Sans elles, l'appli affiche un message clair. */
export const isConfigured = Boolean(url && anonKey);

// Aucune clé de secours dans le code : sans configuration, on vise une adresse
// factice et l'écran de configuration s'affiche.
export const supabase = createClient(url || 'https://non-configure.invalid', anonKey || 'non-configure', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
    // Verrou propre à l'onglet : avec le verrou du navigateur, deux onglets ouverts
    // pouvaient se bloquer l'un l'autre et laisser une page sur « Chargement… »
    lock: processLock,
  },
});

export const PHOTO_BUCKET = 'listing-photos';

/** width : largeur voulue pour les photos de démonstration (vignettes plus légères sur réseau mobile). */
export function photoUrl(path: string, width = 1200): string {
  // Annonces de démonstration : photos d'illustration Pexels (voir docs/photos-demo.md)
  if (path.startsWith('demo/')) {
    const id = DEMO_PHOTO_IDS[path];
    if (id) return pexelsUrl(id, width);
  }
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Plusieurs tailles d'une photo, pour que le téléphone télécharge la plus petite utile. */
export function photoSrcSet(path: string, widths: number[] = [480, 800, 1200, 1600]): string {
  if (!path.startsWith('demo/')) return '';
  return widths.map((w) => `${photoUrl(path, w)} ${w}w`).join(', ');
}

/** Message lisible à partir d'une erreur Supabase ou JavaScript. */
export function errorMessage(err: unknown): string {
  if (!err) return 'Erreur inconnue';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  const e = err as { message?: string };
  return e.message ?? 'Erreur inconnue';
}
