import { Link } from 'react-router-dom';
import { BadgeCheck, Receipt, LogOut, Home, Camera, MessageCircle, Star, Smartphone, Percent, CalendarCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { useSettings } from '../context/SettingsContext';
import { DEPARTURE_CHECKLIST } from '../lib/constants';

function Item({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 rounded-2xl bg-surface p-5 shadow-soft">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-nzoo-dark">{icon}</div>
      <div>
        <h3 className="font-heading font-semibold">{title}</h3>
        <div className="mt-1 text-sm text-primary-700">{children}</div>
      </div>
    </div>
  );
}

/** Nos règles écrites, qui répondent chacune à une plainte fréquente contre les grandes plateformes. */
export default function GuaranteesPage() {
  const { settings, whatsappLink } = useSettings();
  const wa = whatsappLink('Bonjour, j\'ai une question sur nzoo-immo');
  const fee = Math.round(settings.host_fee_rate * 100);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-heading text-3xl font-bold">Nos garanties</h1>
      <p className="mt-2 max-w-2xl text-primary-600">
        Des règles simples, écrites avant la réservation, pour les voyageurs comme pour les hôtes. Elles s'appliquent à tous les logements.
      </p>

      <h2 className="mt-10 mb-4 font-heading text-xl font-bold">Pour les voyageurs</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <Item icon={<BadgeCheck className="h-5 w-5" />} title="Chaque logement est visité">
          Aucune annonce n'est publiée sans la visite d'un agent et le contrôle du titre de propriété ou du mandat de l'hôte. La fiche « réalité »
          indique le courant, le groupe, l'eau, le débit Wi-Fi mesuré, la sécurité et l'accès en saison des pluies, avec la date de la visite.
        </Item>
        <Item icon={<Receipt className="h-5 w-5" />} title="Le prix affiché est le prix payé">
          Le ménage est compris dans le total montré dès la recherche. Aucun frais ne s'ajoute au moment de payer.
        </Item>
        <Item icon={<LogOut className="h-5 w-5" />} title="Pas de corvées au départ">
          La même liste courte pour tous : {DEPARTURE_CHECKLIST.map((s) => s.toLowerCase()).join(', ')}. Pas de lessive, pas d'amende.
        </Item>
        <Item icon={<Home className="h-5 w-5" />} title="Relogé si ça ne va pas">
          Si l'hôte annule, vous êtes remboursé en entier et nous vous trouvons un logement équivalent. Si le logement ne correspond pas à l'annonce
          ou que vous ne pouvez pas entrer, signalez-le dans les {settings.issue_window_hours} heures après votre arrivée : relogement ou remboursement.
        </Item>
        <Item icon={<MessageCircle className="h-5 w-5" />} title="Une vraie personne, à Kinshasa">
          Notre équipe répond sur WhatsApp en {settings.support_reply_minutes} minutes environ, {settings.support_hours}, en français et en lingala.
          {wa && <> <a href={wa} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 underline">Nous écrire</a></>}
        </Item>
        <Item icon={<Star className="h-5 w-5" />} title="Des avis qu'on ne retire pas">
          Seuls les voyageurs qui ont payé et séjourné peuvent noter. Un avis négatif reste visible ; l'hôte peut seulement répondre.
        </Item>
        <Item icon={<Smartphone className="h-5 w-5" />} title="Payer comme on paie ici">
          M-Pesa, Orange Money, Airtel Money, ou carte bancaire depuis l'étranger. Vous pouvez réserver pour un proche qui séjourne à Kinshasa,
          demander le transfert depuis N'djili et recevoir une facture au nom de votre société.
        </Item>
      </div>

      <h2 className="mt-10 mb-4 font-heading text-xl font-bold">Pour les hôtes</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <Item icon={<Percent className="h-5 w-5" />} title={`${fee} % de commission, rien sur le ménage`}>
          La commission est prise uniquement sur les nuits. Le ménage vous revient en entier.
        </Item>
        <Item icon={<Smartphone className="h-5 w-5" />} title="Payé vite, sur votre mobile money">
          Votre part est versée {settings.payout_delay_hours} heures après l'arrivée du voyageur, s'il ne signale pas de problème.
        </Item>
        <Item icon={<Camera className="h-5 w-5" />} title="État des lieux en photos">
          Voyageur et hôte ajoutent des photos à l'arrivée et au départ, qui ne peuvent pas être effacées. En cas de dégâts, la décision repose sur des preuves.
        </Item>
        <Item icon={<BadgeCheck className="h-5 w-5" />} title="Des voyageurs identifiés">
          Notre équipe vérifie l'identité des voyageurs. Vous voyez le résultat sans recevoir leurs documents.
        </Item>
        <Item icon={<CalendarCheck className="h-5 w-5" />} title="Compatible avec Airbnb et Booking">
          Collez le calendrier de votre annonce Airbnb ou Booking : les jours pris là-bas se ferment ici, et inversement. Pas de double réservation.
        </Item>
      </div>

      <p className="mt-10 text-center text-sm text-primary-500">
        <Link to="/logements" className="font-semibold underline">Voir les logements</Link> ·{' '}
        <Link to="/compte" className="font-semibold underline">Proposer mon logement</Link>
      </p>
    </div>
  );
}
