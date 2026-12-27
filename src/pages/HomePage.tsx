import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SearchBar from '../components/SearchBar';
import ListingCard from '../components/ListingCard';
import { Spinner } from '../components/ui';
import { listingReviews, reviewStats, searchListings } from '../lib/api';
import { photoUrl } from '../lib/supabase';

// Photo du bandeau : servie par le site lui-même (téléchargée au build, scripts/fetch-hero.mjs),
// avec l'adresse Pexels en secours si le fichier manque.
const HERO_LOCAL = '/img/accueil-salon.jpg';
const HERO_FALLBACK = photoUrl('demo/00-1-salon.jpg');
import { useSettings } from '../context/SettingsContext';
import type { Listing, Review, ReviewStats } from '../lib/types';

const PROMISES = [
  {
    title: 'Vérifié sur place',
    text: 'Notre équipe visite chaque logement avant de le publier : courant, eau, sécurité, accès en saison des pluies.',
  },
  {
    title: 'Le courant, sans surprise',
    text: 'Vous voyez les heures de SNEL et la présence d\'un groupe ou de panneaux solaires avant de réserver.',
  },
  {
    title: 'Le prix affiché est le prix payé',
    text: 'Ménage compris, aucun frais ajouté au paiement, et pas de corvées imposées au départ.',
  },
  {
    title: 'Mobile money ou carte',
    text: 'M-Pesa, Orange Money, Airtel Money, ou carte depuis l\'étranger pour réserver au nom d\'un proche.',
  },
  {
    title: 'Relogé si ça ne va pas',
    text: 'Hôte qui annule ou logement différent de l\'annonce : nous vous relogeons ou vous remboursons.',
  },
  {
    title: 'Une personne à Kinshasa',
    text: 'Notre équipe répond sur WhatsApp, vite, et suit chaque problème jusqu\'au bout.',
  },
];

export default function HomePage() {
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [heroSrc, setHeroSrc] = useState(HERO_LOCAL);
  const [stats, setStats] = useState<Record<string, ReviewStats>>({});
  const { settings } = useSettings();

  const [quote, setQuote] = useState<{ review: Review; commune: string } | null>(null);

  useEffect(() => {
    searchListings({})
      .then(async (rows) => {
        const top = rows.slice(0, 9);
        setListings(top);
        const st = await reviewStats(rows.map((l) => l.id));
        setStats(st);
        // L'avis mis en avant : le plus récent des logements les mieux notés
        const best = rows
          .filter((l) => st[l.id]?.review_count)
          .sort((a, b) => st[b.id].avg_rating - st[a.id].avg_rating)[0];
        if (best) {
          const reviews = await listingReviews(best.id).catch(() => []);
          const r = reviews.find((x) => x.comment && x.rating >= 4);
          if (r) setQuote({ review: r, commune: best.commune });
        }
      })
      .catch(() => setListings([]));
  }, []);

  const bandPhoto = listings?.[2]?.listing_photos?.[1] ?? listings?.[1]?.listing_photos?.[1];
  const all = Object.values(stats).filter((x) => x.review_count > 0);
  const reviewCount = all.reduce((n, x) => n + x.review_count, 0);
  const average = reviewCount ? all.reduce((n, x) => n + x.avg_rating * x.review_count, 0) / reviewCount : 0;

  return (
    <>
      <section
        className="relative flex min-h-[600px] items-center overflow-hidden sm:min-h-[640px]"
        style={{ backgroundColor: '#182C78', backgroundImage: `url(${heroSrc})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
      >
        {/* Photo en balise img (et aussi en fond de la section, au cas où l'une des deux ne s'afficherait pas) */}
        <img
          src={heroSrc}
          alt=""
          onError={() => heroSrc !== HERO_FALLBACK && setHeroSrc(HERO_FALLBACK)}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ zIndex: 0 }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/35 to-black/55" style={{ zIndex: 1 }} />
        <div className="relative mx-auto w-full max-w-5xl px-4 py-16 text-center text-white sm:py-24" style={{ zIndex: 2 }}>
          <h1 className="text-[34px] font-bold leading-[1.15] text-white sm:text-[54px]">Logements meublés à Kinshasa</h1>
          <p className="mx-auto mt-4 max-w-xl text-[16px] font-medium text-white/90 sm:text-[18px]">
            Appartements, studios et villas à la nuit, visités par notre équipe avant d'être mis en ligne.
          </p>
          <div className="mx-auto mt-10 max-w-4xl">
            <SearchBar />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-16">
        <div className="mb-8 text-center">
          <h2 className="text-[28px] sm:text-[34px]">Nos logements</h2>
          <p className="mt-2 text-primary-600">Prix par nuit, ménage compris. Rien ne s'ajoute au moment de payer.</p>
        </div>
        {listings === null ? (
          <Spinner />
        ) : listings.length === 0 ? (
          <p className="text-center text-primary-600">
            Les premiers logements arrivent bientôt. Vous êtes propriétaire ?{' '}
            <Link to="/compte" className="font-medium text-gold underline">Proposez votre logement</Link>.
          </p>
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((l) => (
                <ListingCard key={l.id} listing={l} stats={stats[l.id]} />
              ))}
            </div>
            <p className="mt-8 text-center">
              <Link to="/logements" className="font-medium text-gold underline underline-offset-4">Voir tous les logements</Link>
            </p>
          </>
        )}
      </section>

      {reviewCount > 0 && (
        <section className="relative isolate mt-16 overflow-hidden">
          {bandPhoto && <img src={photoUrl(bandPhoto.storage_path)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />}
          <div className="absolute inset-0 -z-10 bg-gold/85" />
          <div className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-14 text-white sm:grid-cols-[auto_1fr] sm:gap-14 sm:py-16">
            <div className="text-center sm:text-left">
              <p className="font-heading text-7xl font-bold leading-none">{average.toFixed(1).replace('.', ',')}</p>
              <p className="mt-2 text-sm text-white/85">sur 5, {reviewCount} avis de voyageurs</p>
            </div>
            {quote && (
              <figure>
                <p className="text-white" aria-label={`${quote.review.rating} sur 5`}>{'★'.repeat(quote.review.rating)}</p>
                <blockquote className="mt-2 font-heading text-xl font-medium leading-snug sm:text-2xl">« {quote.review.comment} »</blockquote>
                <figcaption className="mt-3 text-sm text-white/85">{quote.review.author_name}, séjour à {quote.commune}</figcaption>
              </figure>
            )}
          </div>
        </section>
      )}

      <section className="mx-auto mt-16 max-w-6xl px-4">
        <div className="grid gap-12 md:grid-cols-[3fr_2fr]">
          <div>
            <h2 className="text-[26px]">Comment nous travaillons</h2>
            <ul className="mt-4 space-y-3 text-primary-700">
              {PROMISES.map((p) => (
                <li key={p.title}>
                  <span className="font-semibold text-nzoo-dark">{p.title}.</span> {p.text}
                </li>
              ))}
            </ul>
            <p className="mt-4">
              <Link to="/garanties" className="font-medium text-gold underline underline-offset-4">Lire toutes nos garanties</Link>
            </p>
          </div>
          <div className="rounded-xl bg-surface p-7 shadow-soft">
            <h2 className="text-[26px]">Vous louez un logement ?</h2>
            <p className="mt-3 text-primary-700">
              Décrivez-le en quelques minutes. Un agent passe le vérifier, puis nous le mettons en ligne. Les voyageurs paient avant d'arriver.
            </p>
            <p className="mt-3 text-primary-700">
              Nous prenons {Math.round(settings.host_fee_rate * 100)} % sur les nuits, rien sur le ménage. Vous êtes payé sur votre mobile money {settings.payout_delay_hours} h après l'arrivée du voyageur.
            </p>
            <Link to="/compte" className="mt-5 inline-flex rounded-md bg-gold px-5 py-2.5 font-semibold text-white hover:bg-gold-dark">
              Proposer mon logement
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
