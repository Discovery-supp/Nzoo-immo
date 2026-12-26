import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SearchBar from '../components/SearchBar';
import ListingCard from '../components/ListingCard';
import { Spinner } from '../components/ui';
import { reviewStats, searchListings } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import type { Listing, ReviewStats } from '../lib/types';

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

  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pt-10 sm:pt-14">
        <h1 className="font-heading text-[30px] font-semibold leading-tight sm:text-[40px]">Logements meublés à la nuit, à Kinshasa</h1>
        <p className="mt-3 max-w-2xl text-primary-600">
          Nous visitons chaque logement avant de le mettre en ligne. Le prix affiché comprend le ménage, et rien ne s'ajoute au moment de payer.
        </p>
        <div className="mt-6">
          <SearchBar />
        </div>
      </section>

      <section className="mx-auto mt-12 max-w-6xl px-4">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="font-heading text-2xl font-semibold">Logements disponibles</h2>
          <Link to="/logements" className="shrink-0 text-[15px] font-medium text-gold underline underline-offset-4">
            Voir tout
          </Link>
        </div>
        {listings === null ? (
          <Spinner />
        ) : listings.length === 0 ? (
          <p className="text-primary-600">
            Les premiers logements arrivent bientôt. Vous êtes propriétaire ?{' '}
            <Link to="/compte" className="font-medium text-gold underline">Proposez votre logement</Link>.
          </p>
        ) : (
          <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((l) => (
              <ListingCard key={l.id} listing={l} stats={stats[l.id]} />
            ))}
          </div>
        )}
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-4">
        <div className="grid gap-12 border-t border-nzoo-gray pt-10 md:grid-cols-[3fr_2fr]">
          <div>
            <h2 className="font-heading text-2xl font-semibold">Comment nous travaillons</h2>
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
          <div>
            <h2 className="font-heading text-2xl font-semibold">Vous louez un logement ?</h2>
            <p className="mt-4 text-primary-700">
              Décrivez-le en quelques minutes. Un agent passe le vérifier, puis nous le mettons en ligne. Les voyageurs paient avant d'arriver.
            </p>
            <p className="mt-3 text-primary-700">
              Nous prenons {Math.round(settings.host_fee_rate * 100)} % sur les nuits, rien sur le ménage. Vous êtes payé sur votre mobile money {settings.payout_delay_hours} h après l'arrivée du voyageur.
            </p>
            <Link to="/compte" className="mt-5 inline-flex rounded-md bg-gold px-5 py-2.5 font-semibold text-night hover:bg-gold-dark">
              Proposer mon logement
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
