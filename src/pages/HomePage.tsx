import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Smartphone, Receipt, MessageCircle, Zap, ArrowRight } from 'lucide-react';
import SearchBar from '../components/SearchBar';
import ListingCard from '../components/ListingCard';
import { Spinner } from '../components/ui';
import { searchListings } from '../lib/api';
import type { Listing } from '../lib/types';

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
    title: 'Prix final affiché',
    text: 'Nuits, ménage et frais de service : le total est calculé et affiché avant le paiement.',
  },
  {
    icon: <Smartphone className="h-5 w-5" />,
    title: 'Mobile money',
    text: 'Vous payez depuis votre téléphone, avec un reçu, sans transporter d\'espèces.',
  },
];

export default function HomePage() {
  const [listings, setListings] = useState<Listing[] | null>(null);

  useEffect(() => {
    searchListings({})
      .then((rows) => setListings(rows.slice(0, 6)))
      .catch(() => setListings([]));
  }, []);

  return (
    <>
      <section className="bg-gradient-nzoo text-white">
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-14 sm:pt-20">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium">
            <BadgeCheck className="h-4 w-4" /> Chaque logement est visité par notre équipe
          </p>
          <h1 className="max-w-3xl font-heading text-3xl font-extrabold leading-tight sm:text-5xl">
            Un logement à Kinshasa, avec le courant et l'eau vérifiés avant d'arriver.
          </h1>
          <p className="mt-4 max-w-2xl text-base text-white/80 sm:text-lg">
            Pour une mission, un retour au pays ou un séjour en famille : des logements à la nuit, un prix final clair et un paiement par mobile money.
          </p>
          <div className="mt-8">
            <SearchBar />
          </div>
        </div>
      </section>

      <section className="mx-auto -mt-8 grid max-w-6xl gap-4 px-4 sm:grid-cols-2 lg:grid-cols-4">
        {PROMISES.map((p) => (
          <div key={p.title} className="rounded-2xl bg-white p-5 shadow-soft">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-nzoo-dark">{p.icon}</div>
            <h3 className="font-heading font-semibold">{p.title}</h3>
            <p className="mt-1 text-sm text-primary-600">{p.text}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto mt-14 max-w-6xl px-4">
        <div className="mb-5 flex items-end justify-between">
          <h2 className="font-heading text-2xl font-bold">Logements vérifiés</h2>
          <Link to="/logements" className="inline-flex items-center gap-1 text-sm font-semibold text-nzoo-dark hover:underline">
            Tout voir <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {listings === null ? (
          <Spinner />
        ) : listings.length === 0 ? (
          <p className="rounded-2xl bg-white p-8 text-center text-sm text-primary-500 shadow-soft">
            Les premiers logements arrivent bientôt. Vous êtes propriétaire ?{' '}
            <Link to="/compte" className="font-semibold underline">Proposez votre logement</Link>.
          </p>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        )}
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-4">
        <div className="grid gap-8 rounded-3xl bg-white p-8 shadow-soft md:grid-cols-2">
          <div>
            <h2 className="font-heading text-2xl font-bold">Vous avez un logement à Kinshasa ?</h2>
            <p className="mt-2 text-primary-600">
              Décrivez-le en quelques minutes. Nous passons le vérifier, nous le mettons en ligne, et vous recevez des voyageurs qui ont déjà payé.
            </p>
            <Link to="/compte" className="mt-5 inline-flex rounded-xl bg-nzoo-dark px-5 py-3 text-sm font-semibold text-white">
              Proposer mon logement
            </Link>
          </div>
          <ol className="space-y-3 text-sm">
            {[
              'Créez votre compte et décrivez votre logement avec des photos.',
              'Un agent nzoo-immo passe vérifier le courant, l\'eau, la sécurité et l\'accès.',
              'Le logement est publié avec le badge « Vérifié sur place ».',
              'Les voyageurs réservent et paient par mobile money.',
            ].map((step, i) => (
              <li key={step} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-nzoo-sun font-semibold text-white">{i + 1}</span>
                <span className="pt-1 text-primary-700">{step}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="mt-6 flex items-center justify-center gap-2 text-sm text-primary-500">
          <MessageCircle className="h-4 w-4" /> Un souci pendant le séjour ? Notre équipe à Kinshasa vous répond.
        </p>
      </section>
    </>
  );
}
