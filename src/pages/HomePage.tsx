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

const COMMUNE_TILES = [
  { name: 'Gombe', line: 'Affaires, ambassades, fleuve', tone: 'bg-kin-clay text-white' },
  { name: 'Limete', line: 'Central, près du boulevard', tone: 'bg-kin-green text-night' },
  { name: 'Ngaliema', line: 'Villas, verdure, calme', tone: 'bg-kin-sand text-nzoo-dark' },
  { name: 'Mont-Ngafula', line: 'Collines et air frais', tone: 'border border-nzoo-gray bg-surface text-nzoo-dark' },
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
      <section className="mx-auto max-w-6xl px-4 pt-4 sm:pt-6">
        <div className="relative overflow-hidden rounded-[2rem] bg-[#C9B79C]">
          {heroPhoto && (
            <img src={photoUrl(heroPhoto.storage_path)} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
          <div className="relative flex min-h-[460px] items-end p-4 sm:min-h-[520px] sm:p-8">
            <div className="max-w-xl rounded-3xl bg-surface p-6 shadow-medium sm:p-8">
              <p className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-gold">
                <BadgeCheck className="h-4 w-4" /> Chaque logement est visité par notre équipe
              </p>
              <h1 className="font-heading text-4xl font-extrabold leading-[1.02] sm:text-[52px]">Mbote ! Posez vos valises à Kin.</h1>
              <p className="mt-4 text-base leading-relaxed text-primary-600 sm:text-lg">
                Des logements vérifiés un par un, un prix sans surprise, et quelqu'un de chez nous au bout du fil.
              </p>
            </div>
          </div>
        </div>
        <div className="relative z-10 mx-2 -mt-6 sm:mx-10">
          <SearchBar />
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-4">
        <h2 className="mb-5 font-heading text-3xl font-extrabold">Par commune</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {COMMUNE_TILES.map((c) => (
            <Link
              key={c.name}
              to={`/logements?commune=${encodeURIComponent(c.name)}`}
              className={`flex min-h-[120px] flex-col justify-between rounded-3xl p-5 transition hover:-translate-y-0.5 ${c.tone}`}
            >
              <span className="font-heading text-2xl font-bold">{c.name}</span>
              <span className="text-sm">{c.line}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-4">
        <div className="mb-5 flex items-end justify-between gap-4">
          <h2 className="font-heading text-3xl font-extrabold">Coups de cœur de l'équipe</h2>
          <Link to="/logements" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-gold hover:underline">
            Tout voir <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {listings === null ? (
          <Spinner />
        ) : listings.length === 0 ? (
          <p className="rounded-3xl bg-surface p-8 text-center text-sm text-primary-500">
            Les premiers logements arrivent bientôt. Vous êtes propriétaire ?{' '}
            <Link to="/compte" className="font-semibold underline">Proposez votre logement</Link>.
          </p>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((l) => (
              <ListingCard key={l.id} listing={l} stats={stats[l.id]} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-20 bg-kin-green text-night">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="mb-8 font-heading text-3xl font-extrabold text-surface">Nos promesses</h2>
          <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {PROMISES.map((p) => (
              <div key={p.title}>
                <p className="mb-2 flex items-center gap-2 font-heading text-xl font-bold text-kin-sand">
                  {p.icon} {p.title}
                </p>
                <p className="text-[15px] leading-relaxed text-night/90">{p.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-4">
        <div className="grid gap-10 rounded-[2rem] border-2 border-dashed border-nzoo-gray-darker p-8 sm:p-10 md:grid-cols-2">
          <div>
            <h2 className="font-heading text-3xl font-extrabold">Votre maison peut recevoir.</h2>
            <p className="mt-3 text-primary-600">
              Décrivez votre logement en quelques minutes. Nous passons le vérifier, nous le mettons en ligne, et vous recevez des voyageurs qui ont déjà payé.
            </p>
            <p className="mt-4 flex items-start gap-2 text-sm text-primary-600">
              <Percent className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> {Math.round(settings.host_fee_rate * 100)} % de commission sur les nuits seulement, rien sur le ménage. Versement sur votre mobile money {settings.payout_delay_hours} h après l'arrivée. Calendrier synchronisé avec Airbnb et Booking.
            </p>
            <Link to="/compte" className="mt-6 inline-flex rounded-2xl bg-gold px-6 py-3 font-semibold text-night hover:bg-gold-dark">
              Devenir hôte
            </Link>
          </div>
          <ol className="space-y-4 text-[15px]">
            {[
              'Créez votre compte et décrivez votre logement avec des photos.',
              'Un agent nzoo-immo passe vérifier le courant, l\'eau, la sécurité et l\'accès.',
              'Le logement est publié avec le badge « Vérifié sur place ».',
              'Les voyageurs réservent et paient par mobile money.',
            ].map((step, i) => (
              <li key={step} className="flex gap-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-kin-green font-heading font-bold text-night">{i + 1}</span>
                <span className="pt-1.5 text-primary-700">{step}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="mt-8 flex flex-wrap items-center justify-center gap-2 text-sm text-primary-500">
          <MessageCircle className="h-4 w-4 text-gold" /> Un souci pendant le séjour ? Notre équipe à Kinshasa vous répond.{' '}
          <Link to="/garanties" className="font-semibold text-nzoo-dark underline">Nos promesses</Link>
        </p>
      </section>
    </>
  );
}
