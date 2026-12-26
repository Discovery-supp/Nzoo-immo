import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Smartphone, Receipt, MessageCircle, Zap, ArrowRight, Home, Percent } from 'lucide-react';
import SearchBar from '../components/SearchBar';
import ListingCard from '../components/ListingCard';
import { Spinner } from '../components/ui';
import { reviewStats, searchListings } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import type { Listing, ReviewStats } from '../lib/types';
import { photoUrl } from '../lib/supabase';

const PROMISES = [
  {
    icon: <BadgeCheck className="h-5 w-5" />,
    title: 'Vérifié sur place',
    text: 'Notre équipe visite chaque logement avant de le publier : courant, eau, sécurité, accès en saison des pluies.',
  },
  {
    icon: <Zap className="h-5 w-5" />,
    title: 'Le courant, sans surprise',
    text: 'Vous voyez les heures de SNEL et la présence d\'un groupe ou de panneaux solaires avant de réserver.',
  },
  {
    icon: <Receipt className="h-5 w-5" />,
    title: 'Le prix affiché est le prix payé',
    text: 'Ménage compris, aucun frais ajouté au paiement, et pas de corvées imposées au départ.',
  },
  {
    icon: <Smartphone className="h-5 w-5" />,
    title: 'Mobile money ou carte',
    text: 'M-Pesa, Orange Money, Airtel Money, ou carte depuis l\'étranger pour réserver au nom d\'un proche.',
  },
  {
    icon: <Home className="h-5 w-5" />,
    title: 'Relogé si ça ne va pas',
    text: 'Hôte qui annule ou logement différent de l\'annonce : nous vous relogeons ou vous remboursons.',
  },
  {
    icon: <MessageCircle className="h-5 w-5" />,
    title: 'Une personne à Kinshasa',
    text: 'Notre équipe répond sur WhatsApp, vite, et suit chaque problème jusqu\'au bout.',
  },
];

export default function HomePage() {
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [stats, setStats] = useState<Record<string, ReviewStats>>({});
  const { settings } = useSettings();

  useEffect(() => {
    searchListings({})
      .then(async (rows) => {
        const top = rows.slice(0, 6);
        setListings(top);
        setStats(await reviewStats(top.map((l) => l.id)));
      })
      .catch(() => setListings([]));
  }, []);

  const heroPhoto = listings?.[0]?.listing_photos?.[0];

  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pb-4 pt-14 text-center sm:pt-20">
        <p className="mb-5 text-xs font-medium uppercase tracking-[0.3em] text-gold">Kinshasa · logements vérifiés sur place</p>
        <h1 className="mx-auto max-w-4xl font-heading text-4xl font-light leading-[1.08] sm:text-6xl">
          Séjourner à Kinshasa, <span className="font-semibold">sans mauvaise surprise.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-primary-500 sm:text-lg">
          Chaque logement est visité par notre équipe : courant, eau, sécurité. Le prix affiché est le prix payé, et nous vous relogeons si la réalité diffère.
        </p>
        <div className="mx-auto mt-10 max-w-4xl">
          <SearchBar />
        </div>
      </section>

      {heroPhoto && listings?.[0] && (
        <section className="mx-auto mt-12 max-w-6xl px-4">
          <Link to={`/logements/${listings[0].id}`} className="group relative block overflow-hidden rounded-[2rem]">
            <img src={photoUrl(heroPhoto.storage_path)} alt={listings[0].title} className="h-[260px] w-full object-cover transition duration-700 group-hover:scale-[1.02] sm:h-[420px]" />
            <div className="absolute inset-x-0 bottom-0 bg-night/75 px-6 py-4 text-left backdrop-blur sm:px-8">
              <p className="text-[11px] uppercase tracking-[0.2em] text-gold">À la une · {listings[0].commune}</p>
              <p className="mt-1 font-heading text-lg font-semibold sm:text-xl">{listings[0].title}</p>
            </div>
          </Link>
        </section>
      )}

      <section className="mx-auto mt-20 max-w-6xl px-4">
        <div className="mb-8 flex items-end justify-between gap-4">
          <h2 className="font-heading text-2xl font-light sm:text-[34px]">La sélection <span className="font-semibold">du moment</span></h2>
          <Link to="/logements" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-gold hover:underline">
            Tout voir <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {listings === null ? (
          <Spinner />
        ) : listings.length === 0 ? (
          <p className="rounded-3xl border border-nzoo-gray bg-surface p-8 text-center text-sm text-primary-500">
            Les premiers logements arrivent bientôt. Vous êtes propriétaire ?{' '}
            <Link to="/compte" className="font-semibold underline">Proposez votre logement</Link>.
          </p>
        ) : (
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((l) => (
              <ListingCard key={l.id} listing={l} stats={stats[l.id]} />
            ))}
          </div>
        )}
      </section>

      <section className="mx-auto mt-20 max-w-6xl px-4">
        <h2 className="mb-8 font-heading text-2xl font-light sm:text-[34px]">La promesse <span className="font-semibold">nzoo-immo</span></h2>
        <div className="grid gap-px overflow-hidden rounded-3xl border border-nzoo-gray bg-nzoo-gray sm:grid-cols-2 lg:grid-cols-3">
          {PROMISES.map((p, i) => (
            <div key={p.title} className="bg-surface-3 p-7">
              <div className="mb-4 flex items-center justify-between text-gold">
                <span className="text-xs tracking-[0.2em]">{String(i + 1).padStart(2, '0')}</span>
                {p.icon}
              </div>
              <h3 className="font-heading text-lg font-semibold">{p.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-primary-500">{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-6xl px-4">
        <div className="grid gap-10 rounded-[2rem] border border-nzoo-gray bg-surface p-8 sm:p-10 md:grid-cols-2">
          <div>
            <p className="mb-3 text-xs uppercase tracking-[0.25em] text-gold">Propriétaires</p>
            <h2 className="font-heading text-2xl font-light sm:text-3xl">Vous avez un logement <span className="font-semibold">à Kinshasa ?</span></h2>
            <p className="mt-3 text-primary-500">
              Décrivez-le en quelques minutes. Nous passons le vérifier, nous le mettons en ligne, et vous recevez des voyageurs qui ont déjà payé.
            </p>
            <p className="mt-4 flex items-start gap-2 text-sm text-primary-600">
              <Percent className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> {Math.round(settings.host_fee_rate * 100)} % de commission sur les nuits seulement, rien sur le ménage. Versement sur votre mobile money {settings.payout_delay_hours} h après l'arrivée. Calendrier synchronisé avec Airbnb et Booking.
            </p>
            <Link to="/compte" className="mt-6 inline-flex rounded-full bg-gold px-6 py-3 text-sm font-semibold text-night hover:bg-gold-dark">
              Proposer mon logement
            </Link>
          </div>
          <ol className="space-y-4 text-sm">
            {[
              'Créez votre compte et décrivez votre logement avec des photos.',
              'Un agent nzoo-immo passe vérifier le courant, l\'eau, la sécurité et l\'accès.',
              'Le logement est publié avec le badge « Vérifié sur place ».',
              'Les voyageurs réservent et paient par mobile money.',
            ].map((step, i) => (
              <li key={step} className="flex gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gold/60 text-xs text-gold">{String(i + 1).padStart(2, '0')}</span>
                <span className="pt-1.5 text-primary-600">{step}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="mt-8 flex flex-wrap items-center justify-center gap-2 text-sm text-primary-500">
          <MessageCircle className="h-4 w-4 text-gold" /> Un souci pendant le séjour ? Notre équipe à Kinshasa vous répond.{' '}
          <Link to="/garanties" className="font-semibold text-nzoo-dark underline">Nos garanties</Link>
        </p>
      </section>
    </>
  );
}
