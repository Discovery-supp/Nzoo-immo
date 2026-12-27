import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useSettings } from '../context/SettingsContext';
import { CANCELLATION_POLICIES } from '../lib/constants';

/** Texte à remplacer par les vraies informations de l'entreprise. */
function Fill({ children }: { children: ReactNode }) {
  return <mark className="rounded bg-amber-100 px-1 text-amber-900">[{children}]</mark>;
}

function Draft() {
  return (
    <div className="mb-8 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-semibold">Modèle à faire relire</p>
      <p className="mt-1">
        Ce texte est un modèle de départ. Il doit être relu par un juriste en RDC et complété (passages entre crochets) avant
        l'ouverture du service au public.
      </p>
    </div>
  );
}

function LegalLayout({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-heading text-3xl font-bold">{title}</h1>
      <p className="mt-1 text-sm text-primary-500">Dernière mise à jour : {updated}</p>
      <div className="mt-6">
        <Draft />
      </div>
      <div className="space-y-6 text-[15px] leading-relaxed text-primary-800 [&_h2]:mt-8 [&_h2]:font-heading [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-primary-900 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
        {children}
      </div>
      <p className="mt-10 text-sm text-primary-500">
        Voir aussi : <Link to="/conditions" className="underline">Conditions</Link> ·{' '}
        <Link to="/confidentialite" className="underline">Confidentialité</Link> ·{' '}
        <Link to="/mentions-legales" className="underline">Mentions légales</Link> ·{' '}
        <Link to="/garanties" className="underline">Nos garanties</Link>
      </p>
    </div>
  );
}

const UPDATED = '27 décembre 2026';

export function TermsPage() {
  const { settings } = useSettings();
  const hostFee = Math.round(settings.host_fee_rate * 100);
  return (
    <LegalLayout title="Conditions générales d'utilisation" updated={UPDATED}>
      <section>
        <h2>1. Qui sommes-nous</h2>
        <p>
          nzoo-immo est un service de réservation de logements à la nuit à Kinshasa, édité par <Fill>raison sociale</Fill>{' '}
          (voir les <Link to="/mentions-legales" className="underline">mentions légales</Link>). nzoo-immo met en relation des
          voyageurs et des hôtes. L'hôte reste responsable de son logement ; nzoo-immo vérifie les logements avant leur mise en
          ligne, encaisse les paiements et assure le suivi pendant le séjour.
        </p>
      </section>

      <section>
        <h2>2. Réserver</h2>
        <ul>
          <li>Une réservation se fait avec une adresse e-mail et un numéro de téléphone valides. Un code envoyé par e-mail confirme l'adresse.</li>
          <li>Le prix affiché avant le paiement est le prix total payé : nuits, ménage et frais éventuels compris.</li>
          <li>Les dates sont gardées {settings.payment_hold_minutes} minutes le temps de payer. Passé ce délai, elles sont libérées.</li>
          <li>La réservation est confirmée quand le paiement est reçu. L'adresse exacte et le numéro de l'hôte s'affichent alors.</li>
          <li>Le voyageur peut réserver pour une autre personne en indiquant son nom et son numéro.</li>
        </ul>
      </section>

      <section>
        <h2>3. Payer</h2>
        <p>
          Le paiement passe par CinetPay, en mobile money ou par carte. nzoo-immo ne voit ni ne garde les numéros de carte. Le
          montant est indiqué en dollars américains ; s'il est payé en francs congolais, le taux appliqué est affiché avant le
          paiement. Un reçu est disponible dans la réservation.
        </p>
      </section>

      <section>
        <h2>4. Annuler</h2>
        <p>Chaque logement affiche une des règles d'annulation suivantes avant la réservation :</p>
        <ul>
          {Object.values(CANCELLATION_POLICIES).map((p) => (
            <li key={p.label}>
              <strong>{p.label} :</strong> {p.rule}
            </li>
          ))}
        </ul>
        <p>
          Si l'hôte annule, le voyageur est remboursé en entier et nzoo-immo cherche à le reloger dans un logement équivalent. Un
          remboursement est fait sur le moyen de paiement utilisé, dans un délai de <Fill>nombre</Fill> jours ouvrés.
        </p>
      </section>

      <section>
        <h2>5. Pendant le séjour</h2>
        <ul>
          <li>Le voyageur signale tout problème (courant, eau, accès, logement différent de l'annonce…) depuis sa réservation ou sur WhatsApp.</li>
          <li>Un problème signalé dans les {settings.issue_window_hours} heures suivant l'arrivée est traité par nos garanties.</li>
          <li>Le voyageur respecte les règles du logement, le nombre de voyageurs réservé et le voisinage. Les dégâts causés peuvent lui être facturés.</li>
        </ul>
      </section>

      <section>
        <h2>6. Hôtes</h2>
        <ul>
          <li>L'hôte décrit son logement honnêtement, avec de vraies photos, et le garde conforme à l'annonce.</li>
          <li>Le logement est visité par notre équipe avant sa mise en ligne.</li>
          <li>nzoo-immo retient une commission de {hostFee} % sur le prix des nuits. Le reste est versé sur le mobile money ou le compte bancaire choisi par l'hôte, à partir de {settings.payout_delay_hours} heures après l'arrivée du voyageur. Un virement bancaire peut prendre quelques jours de plus.</li>
          <li>Une annulation par l'hôte peut entraîner la suspension de l'annonce.</li>
          <li>L'hôte reste responsable de ses obligations fiscales et des autorisations nécessaires pour louer son logement.</li>
        </ul>
      </section>

      <section>
        <h2>7. Responsabilité</h2>
        <p>
          nzoo-immo agit comme intermédiaire. Sa responsabilité se limite aux services qu'elle fournit elle-même (vérification,
          paiement, suivi), dans les limites prévues par la loi. <Fill>clauses de responsabilité à valider par le juriste</Fill>
        </p>
      </section>

      <section>
        <h2>8. Droit applicable</h2>
        <p>
          Ces conditions sont soumises au droit de la République démocratique du Congo. En cas de litige, une solution amiable est
          cherchée d'abord ; à défaut, les tribunaux compétents de Kinshasa sont saisis. <Fill>à valider par le juriste</Fill>
        </p>
      </section>
    </LegalLayout>
  );
}

export function PrivacyPage() {
  return (
    <LegalLayout title="Politique de confidentialité" updated={UPDATED}>
      <section>
        <h2>1. Responsable</h2>
        <p>
          Les données sont traitées par <Fill>raison sociale</Fill>, <Fill>adresse</Fill>. Contact pour toute question sur vos
          données : <Fill>adresse e-mail de contact</Fill>.
        </p>
      </section>

      <section>
        <h2>2. Ce que nous recueillons</h2>
        <ul>
          <li>Identité et contact : nom, adresse e-mail, numéro de téléphone, et ceux de la personne qui séjourne si vous réservez pour quelqu'un.</li>
          <li>Réservations : logement, dates, nombre de voyageurs, montants, état du paiement et des remboursements.</li>
          <li>Séjour : messages avec l'hôte, problèmes signalés, photos de l'état des lieux.</li>
          <li>Hôtes : informations et photos du logement, numéro de mobile money ou coordonnées bancaires pour les versements, visibles seulement par l'hôte et l'équipe.</li>
          <li>Technique : données de connexion nécessaires au fonctionnement et à la sécurité du site.</li>
        </ul>
        <p>Nous ne recueillons pas de numéro de carte : le paiement se fait sur la page de CinetPay.</p>
      </section>

      <section>
        <h2>3. Pourquoi</h2>
        <ul>
          <li>Gérer votre réservation, votre paiement et votre séjour.</li>
          <li>Vous envoyer les e-mails liés à la réservation (dates retenues, confirmation, annulation).</li>
          <li>Verser les hôtes et traiter les remboursements.</li>
          <li>Prévenir la fraude et respecter nos obligations légales.</li>
        </ul>
        <p>Vos données ne sont pas vendues. Aucun message publicitaire n'est envoyé sans votre accord.</p>
      </section>

      <section>
        <h2>4. Qui y a accès</h2>
        <ul>
          <li>L'hôte du logement réservé, pour ce qui concerne votre séjour (nom, téléphone, dates).</li>
          <li>L'équipe nzoo-immo, pour le suivi et l'assistance.</li>
          <li>Nos prestataires techniques : Supabase (base de données et comptes), CinetPay (paiement), Resend (envoi d'e-mails), Cloudflare (hébergement du site). Certains sont situés hors de RDC.</li>
        </ul>
      </section>

      <section>
        <h2>5. Combien de temps</h2>
        <p>
          Les données de réservation sont gardées <Fill>durée</Fill> après le séjour, puis supprimées ou rendues anonymes, sauf
          obligation légale de les garder plus longtemps (par exemple pour la comptabilité).
        </p>
      </section>

      <section>
        <h2>6. Vos droits</h2>
        <p>
          Vous pouvez demander à consulter, corriger ou supprimer vos données, ou vous opposer à un traitement, en écrivant à{' '}
          <Fill>adresse e-mail de contact</Fill>. <Fill>références au texte applicable en RDC sur les données personnelles, à valider par le juriste</Fill>
        </p>
      </section>
    </LegalLayout>
  );
}

export function LegalNoticePage() {
  return (
    <LegalLayout title="Mentions légales" updated={UPDATED}>
      <section>
        <h2>Éditeur du site</h2>
        <ul>
          <li>Raison sociale : <Fill>raison sociale et forme juridique</Fill></li>
          <li>RCCM : <Fill>numéro RCCM</Fill></li>
          <li>Identification nationale : <Fill>numéro Id. Nat.</Fill></li>
          <li>Numéro impôt : <Fill>NIF</Fill></li>
          <li>Siège : <Fill>adresse complète à Kinshasa</Fill></li>
          <li>Contact : <Fill>téléphone et adresse e-mail</Fill></li>
          <li>Responsable de la publication : <Fill>nom et fonction</Fill></li>
        </ul>
      </section>

      <section>
        <h2>Hébergement</h2>
        <ul>
          <li>Site : Cloudflare, Inc., San Francisco, États-Unis (Cloudflare Pages).</li>
          <li>Base de données et comptes : Supabase, Inc., États-Unis.</li>
        </ul>
      </section>

      <section>
        <h2>Photos</h2>
        <p>Les photos des annonces de démonstration viennent de Pexels. Les photos des vraies annonces appartiennent à leurs hôtes.</p>
      </section>
    </LegalLayout>
  );
}
