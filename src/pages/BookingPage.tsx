import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Smartphone,
  MapPin,
  Phone,
  KeyRound,
  Clock,
  MessageCircle,
  DoorOpen,
  LogOut,
  Check,
  BadgeCheck,
  UserRound,
  Receipt,
  Plane,
  HeartHandshake,
} from 'lucide-react';
import { Badge, Button, ErrorBox, Spinner, Textarea } from '../components/ui';
import { Money } from '../components/Money';
import MessagesPanel from '../components/booking/MessagesPanel';
import IncidentsPanel from '../components/booking/IncidentsPanel';
import StayPhotosPanel from '../components/booking/StayPhotosPanel';
import ReviewPanel from '../components/booking/ReviewPanel';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import {
  bookingIncidents,
  bookingPayments,
  cancelBooking,
  getBooking,
  getPrivateInfo,
  guestCard,
  hostCancelBooking,
  markArrived,
  refreshPayment,
  startPayment,
} from '../lib/api';
import { BOOKING_STATUS, CANCELLATION_POLICIES, DEPARTURE_CHECKLIST } from '../lib/constants';
import { formatDateTime, formatDay, formatUsd, plural, todayIso } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import type { Booking, GuestCard, Incident, ListingPrivateInfo, Payment } from '../lib/types';

/** Même règle que la base (refund_for), pour prévenir le voyageur avant qu'il annule. */
function refundPreview(b: Booking): number {
  const arrival = Date.parse(`${b.check_in}T00:00:00+01:00`);
  const now = Date.now();
  const day = 86_400_000;
  const total = Number(b.total_usd);
  if (now >= arrival) return 0;
  if (b.cancellation_policy === 'flexible') return now <= arrival - day ? total : Math.round(total * 50) / 100;
  if (b.cancellation_policy === 'moderee') return now <= arrival - 5 * day ? total : Math.round(total * 50) / 100;
  return now <= arrival - 7 * day ? Math.round(total * 50) / 100 : 0;
}

const CANCELLED_BY = {
  voyageur: 'par le voyageur',
  hote: 'par l\'hôte',
  equipe: 'par l\'équipe nzoo-immo',
  systeme: 'faute de paiement à temps',
};

export default function BookingPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const toast = useToast();
  const { user, profile } = useAuth();
  const { whatsappLink } = useSettings();
  const [booking, setBooking] = useState<Booking | null | undefined>(undefined);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [info, setInfo] = useState<ListingPrivateInfo | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [guest, setGuest] = useState<GuestCard | null>(null);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);
  const [checking, setChecking] = useState(false);
  const [hostReason, setHostReason] = useState('');
  const [showHostCancel, setShowHostCancel] = useState(false);

  const load = useCallback(async () => {
    try {
      const b = await getBooking(id);
      setBooking(b);
      if (b) {
        setPayments(await bookingPayments(b.id).catch(() => []));
        setIncidents(await bookingIncidents(b.id).catch(() => []));
        if (b.status === 'confirmee' || b.status === 'terminee') {
          setInfo(await getPrivateInfo(b.listing_id).catch(() => null));
        }
        if (b.guest_id !== user?.id) setGuest(await guestCard(b.id).catch(() => null));
      }
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id, user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  // Retour de la page de paiement : on redemande l'état à CinetPay
  const tx = params.get('tx');
  useEffect(() => {
    if (!tx) return;
    let tries = 0;
    let stop = false;
    async function poll() {
      setChecking(true);
      try {
        const status = await refreshPayment(tx!);
        if (status === 'confirmee') {
          toast('Paiement reçu : votre séjour est confirmé.');
          await load();
          setChecking(false);
          return;
        }
        if (status === 'refuse') {
          toast('Le paiement n\'a pas abouti. Vous pouvez réessayer.', 'error');
          await load();
          setChecking(false);
          return;
        }
      } catch {
        /* on réessaie */
      }
      tries += 1;
      if (!stop && tries < 8) setTimeout(poll, 4000);
      else setChecking(false);
    }
    void poll();
    return () => {
      stop = true;
    };
  }, [tx, load, toast]);

  async function pay() {
    if (!booking) return;
    setPaying(true);
    try {
      window.location.href = await startPayment(booking.id);
    } catch (e) {
      toast(errorMessage(e), 'error');
      setPaying(false);
    }
  }

  async function cancel() {
    if (!booking) return;
    const paid = booking.status === 'confirmee';
    const refund = paid ? refundPreview(booking) : 0;
    const question = paid
      ? `Annuler ce séjour ? Selon la politique ${CANCELLATION_POLICIES[booking.cancellation_policy].label.toLowerCase()}, vous serez remboursé de ${formatUsd(refund)} sur ${formatUsd(booking.total_usd)}.`
      : 'Annuler cette réservation ? Les dates seront libérées.';
    if (!confirm(question)) return;
    try {
      await cancelBooking(booking.id);
      toast(paid && refund > 0 ? 'Séjour annulé. Notre équipe vous rembourse sur votre mobile money.' : 'Réservation annulée.');
      await load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  async function arrived() {
    if (!booking) return;
    try {
      await markArrived(booking.id);
      toast('Bienvenue ! Si quelque chose ne va pas, signalez-le maintenant.');
      await load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  async function hostCancel() {
    if (!booking) return;
    if (!confirm('Annuler ce séjour ? Le voyageur sera remboursé en entier et relogé par notre équipe, et vous ne recevrez rien pour ce séjour.')) return;
    try {
      await hostCancelBooking(booking.id, hostReason.trim());
      toast('Séjour annulé. Notre équipe s\'occupe du voyageur.');
      setShowHostCancel(false);
      await load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  if (error) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorBox>{error}</ErrorBox></div>;
  if (booking === undefined) return <Spinner />;
  if (booking === null) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-heading text-2xl font-bold">Réservation introuvable</h1>
        <Link to="/mes-voyages" className="mt-4 inline-block font-semibold underline">Mes séjours</Link>
      </div>
    );
  }

  const status = BOOKING_STATUS[booking.status];
  const isGuest = booking.guest_id === user?.id;
  const isAdmin = profile?.role === 'admin';
  const isHost = !isGuest && booking.listing?.host_id === user?.id;
  const myRole = isGuest ? 'voyageur' : isHost ? 'hote' : 'equipe';
  const paid = booking.status === 'confirmee' || booking.status === 'terminee';
  const today = todayIso();
  const expired = booking.status === 'en_attente_paiement' && booking.expires_at && new Date(booking.expires_at) < new Date();
  const canArrive = isGuest && booking.status === 'confirmee' && !booking.arrived_at && today >= booking.check_in && today <= booking.check_out;
  const stayOver = today >= booking.check_out;
  const subtotal = Number(booking.price_per_night_usd) * booking.nights;
  const wa = whatsappLink(`Bonjour, au sujet de la réservation ${booking.id.slice(0, 8)}`);
  const back = isGuest
    ? { to: '/mes-voyages', label: 'Mes séjours' }
    : isHost
      ? { to: '/hote', label: 'Espace hôte' }
      : { to: '/admin', label: 'Équipe' };

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <div>
        <Link to={back.to} className="text-sm text-primary-500 hover:underline">← {back.label}</Link>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-2xl font-bold">{booking.listing?.title ?? 'Réservation'}</h1>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <p className="mt-1 text-sm text-primary-600">
          {booking.listing?.commune}
          {booking.listing?.quartier ? `, ${booking.listing.quartier}` : ''} · réservation {booking.id.slice(0, 8)}
        </p>
      </div>

      <div className="grid gap-4 rounded-2xl bg-surface p-5 shadow-soft sm:grid-cols-3">
        <div><p className="text-xs uppercase text-primary-500">Arrivée</p><p className="font-semibold">{formatDay(booking.check_in)}</p></div>
        <div><p className="text-xs uppercase text-primary-500">Départ</p><p className="font-semibold">{formatDay(booking.check_out)}</p></div>
        <div><p className="text-xs uppercase text-primary-500">Voyageurs</p><p className="font-semibold">{booking.guests}</p></div>
        {(booking.on_behalf_name || booking.wants_airport_pickup || booking.company_name) && (
          <div className="space-y-1 text-sm text-primary-700 sm:col-span-3">
            {booking.on_behalf_name && (
              <p className="flex items-center gap-2">
                <HeartHandshake className="h-4 w-4" /> Séjour de {booking.on_behalf_name}
                {booking.on_behalf_phone ? `, joignable au ${booking.on_behalf_phone}` : ''}
              </p>
            )}
            {booking.wants_airport_pickup && (
              <p className="flex items-center gap-2"><Plane className="h-4 w-4" /> Transfert depuis N'djili demandé, notre équipe confirme le chauffeur</p>
            )}
            {booking.company_name && <p className="flex items-center gap-2"><Receipt className="h-4 w-4" /> Facture au nom de {booking.company_name}</p>}
          </div>
        )}
      </div>

      {/* Montants : le voyageur voit ce qu'il paie, l'hôte ce qu'il reçoit */}
      <div className="space-y-1.5 rounded-2xl bg-surface p-5 text-sm shadow-soft">
        {(isGuest || isAdmin) && (
          <>
            <div className="flex justify-between"><span>{formatUsd(booking.price_per_night_usd)} × {plural(booking.nights, 'nuit', 'nuits')}</span><span>{formatUsd(subtotal)}</span></div>
            {Number(booking.discount_usd) > 0 && (
              <div className="flex justify-between text-emerald-700"><span>Réduction longue durée</span><span>-{formatUsd(booking.discount_usd)}</span></div>
            )}
            {Number(booking.cleaning_fee_usd) > 0 && <div className="flex justify-between"><span>Ménage</span><span>{formatUsd(booking.cleaning_fee_usd)}</span></div>}
            {Number(booking.service_fee_usd) > 0 && <div className="flex justify-between"><span>Frais de service</span><span>{formatUsd(booking.service_fee_usd)}</span></div>}
            <div className="flex items-baseline justify-between border-t border-nzoo-gray/60 pt-2 text-base font-bold">
              <span>Total payé par le voyageur</span>
              <Money usd={Number(booking.total_usd)} />
            </div>
          </>
        )}
        {(isHost || isAdmin) && (
          <div className={isAdmin ? 'mt-3 border-t border-nzoo-gray/60 pt-3' : ''}>
            <div className="flex justify-between"><span>Nuits et ménage</span><span>{formatUsd(Number(booking.host_payout_usd) + Number(booking.host_fee_usd))}</span></div>
            <div className="flex justify-between text-primary-600"><span>Commission nzoo-immo (sur les nuits seulement)</span><span>-{formatUsd(booking.host_fee_usd)}</span></div>
            <div className="flex justify-between border-t border-nzoo-gray/60 pt-2 text-base font-bold"><span>Versé à l'hôte</span><span>{formatUsd(booking.host_payout_usd)}</span></div>
            <p className="mt-1 text-xs text-primary-500">
              {booking.payout_status === 'verse'
                ? `Versé le ${booking.paid_out_at ? formatDateTime(booking.paid_out_at) : ''}${booking.payout_reference ? ` (réf. ${booking.payout_reference})` : ''}`
                : booking.payout_status === 'annule'
                  ? 'Aucun versement pour ce séjour'
                  : 'Versé sur le mobile money de l\'hôte 24 heures après l\'arrivée du voyageur, s\'il ne signale pas de problème'}
            </p>
          </div>
        )}
        {paid && isGuest && (
          <Link to={`/reservations/${booking.id}/recu`} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold underline">
            <Receipt className="h-4 w-4" /> Reçu{booking.company_name ? ' et facture' : ''}
          </Link>
        )}
      </div>

      {booking.status === 'annulee' && (
        <div className="rounded-2xl bg-surface-2 p-5 text-sm text-primary-700">
          <p className="font-semibold">
            Annulée {booking.cancelled_by ? CANCELLED_BY[booking.cancelled_by] : ''}
            {booking.cancelled_at ? ` le ${formatDateTime(booking.cancelled_at)}` : ''}.
          </p>
          {booking.cancel_reason && <p className="mt-1">Motif : {booking.cancel_reason}</p>}
          {Number(booking.refund_usd) > 0 && (
            <p className="mt-1">
              Remboursement de {formatUsd(booking.refund_usd)} : {booking.refund_status === 'rembourse' ? 'effectué' : 'en cours par notre équipe'}.
            </p>
          )}
          {booking.cancelled_by === 'hote' && isGuest && <p className="mt-1">Notre équipe vous contacte pour vous reloger dans un logement équivalent.</p>}
          {booking.cancelled_by === 'systeme' && isGuest && (
            <Link to={`/logements/${booking.listing_id}`} className="mt-2 inline-block font-semibold underline">Refaire une réservation</Link>
          )}
        </div>
      )}

      {isGuest && booking.status === 'en_attente_paiement' && !expired && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <p className="flex items-center gap-2 font-semibold text-amber-900">
            <Clock className="h-4 w-4" /> Payez avant {booking.expires_at ? formatDateTime(booking.expires_at) : 'la fin du délai'} pour garder ces dates
          </p>
          <p className="mt-1 text-sm text-amber-800">
            Vous passez sur la page sécurisée de CinetPay : mobile money (M-Pesa, Orange Money, Airtel Money) ou carte bancaire.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="accent" loading={paying || checking} onClick={pay}>
              <Smartphone className="h-4 w-4" /> {checking ? 'Vérification du paiement…' : `Payer ${formatUsd(booking.total_usd)}`}
            </Button>
            <Button variant="outline" onClick={cancel}>Annuler</Button>
          </div>
        </div>
      )}

      {expired && booking.status === 'en_attente_paiement' && (
        <div className="rounded-2xl bg-surface-2 p-5 text-sm text-primary-700">
          Le délai de paiement est passé et les dates ont été libérées.{' '}
          <Link to={`/logements/${booking.listing_id}`} className="font-semibold underline">Refaire une réservation</Link>
        </div>
      )}

      {paid && (
        <div className="rounded-2xl border border-emerald-200 bg-surface p-5 shadow-soft">
          <h2 className="font-heading text-lg font-bold">Infos d'arrivée</h2>
          {info ? (
            <div className="mt-3 space-y-3 text-sm">
              {info.address && <p className="flex gap-2"><MapPin className="h-4 w-4 shrink-0" /> {info.address}</p>}
              {info.host_phone && (
                <p className="flex gap-2"><Phone className="h-4 w-4 shrink-0" /> <a href={`tel:${info.host_phone}`} className="underline">{info.host_phone}</a></p>
              )}
              {info.access_instructions && <p className="flex gap-2 whitespace-pre-line"><KeyRound className="h-4 w-4 shrink-0" /> {info.access_instructions}</p>}
            </div>
          ) : (
            <p className="mt-2 text-sm text-primary-600">L'hôte n'a pas encore ajouté l'adresse. Notre équipe vous la transmet.</p>
          )}
          {booking.arrived_at ? (
            <p className="mt-4 flex items-center gap-2 text-sm text-emerald-700"><Check className="h-4 w-4" /> Arrivée confirmée le {formatDateTime(booking.arrived_at)}</p>
          ) : canArrive ? (
            <Button className="mt-4" variant="accent" onClick={arrived}><DoorOpen className="h-4 w-4" /> Je suis arrivé, tout va bien</Button>
          ) : null}
          <div className="mt-4 rounded-xl bg-primary-50 p-3 text-sm">
            <p className="flex items-center gap-2 font-semibold"><LogOut className="h-4 w-4" /> Au départ, seulement</p>
            <ul className="mt-1 space-y-0.5 text-primary-700">
              {DEPARTURE_CHECKLIST.map((item) => <li key={item}>· {item}</li>)}
            </ul>
          </div>
          {isGuest && booking.status === 'confirmee' && !booking.arrived_at && today < booking.check_in && (
            <div className="mt-4 text-sm text-primary-600">
              <p>Annulation {CANCELLATION_POLICIES[booking.cancellation_policy].label.toLowerCase()} : {CANCELLATION_POLICIES[booking.cancellation_policy].rule}</p>
              <p className="mt-1">Si vous annulez maintenant, vous êtes remboursé de <strong>{formatUsd(refundPreview(booking))}</strong>.</p>
              <Button variant="ghost" className="mt-1 px-0 text-red-600" onClick={cancel}>Annuler le séjour</Button>
            </div>
          )}
        </div>
      )}

      {(isHost || isAdmin) && guest && (
        <div className="rounded-2xl bg-surface p-5 shadow-soft">
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><UserRound className="h-5 w-5" /> Le voyageur</h2>
          <p className="mt-2 text-sm">
            {guest.first_name}, membre depuis {formatDay(guest.member_since)} · {plural(guest.past_stays, 'séjour terminé', 'séjours terminés')}
          </p>
          <p className={`mt-1 inline-flex items-center gap-1 text-sm ${guest.id_verified ? 'text-emerald-700' : 'text-primary-500'}`}>
            <BadgeCheck className="h-4 w-4" />
            {guest.id_verified ? 'Identité vérifiée par nzoo-immo' : 'Identité pas encore vérifiée'}
          </p>
          <p className="mt-1 text-xs text-primary-500">Notre équipe contrôle la pièce d'identité ; vous voyez le résultat sans recevoir le document.</p>
          {paid && booking.guest_phone && <p className="mt-2 text-sm">Téléphone : <a className="underline" href={`tel:${booking.guest_phone}`}>{booking.guest_phone}</a></p>}
          {booking.guest_message && <p className="mt-2 text-sm italic text-primary-600">« {booking.guest_message} »</p>}
          {isHost && (booking.status === 'confirmee' || booking.status === 'en_attente_paiement') && !booking.arrived_at && (
            <div className="mt-4 border-t border-nzoo-gray/60 pt-3">
              {!showHostCancel ? (
                <button className="text-sm text-red-600 underline" onClick={() => setShowHostCancel(true)}>Je dois annuler ce séjour</button>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-primary-700">
                    Le voyageur sera remboursé en entier et relogé par notre équipe. Les annulations répétées entraînent la suspension du logement.
                  </p>
                  <Textarea className="min-h-[60px]" value={hostReason} onChange={(e) => setHostReason(e.target.value)} placeholder="Raison expliquée au voyageur" />
                  <div className="flex gap-2">
                    <Button variant="danger" disabled={hostReason.trim().length < 10} onClick={hostCancel}>Confirmer l'annulation</Button>
                    <Button variant="ghost" onClick={() => setShowHostCancel(false)}>Retour</Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {(paid || incidents.length > 0) && (
        <IncidentsPanel bookingId={booking.id} incidents={incidents} canReport={paid && isGuest && !stayOver} onChange={load} />
      )}

      {paid && user && <StayPhotosPanel bookingId={booking.id} userId={user.id} canUpload={isGuest || isHost} />}

      {paid && <ReviewPanel bookingId={booking.id} canWrite={isGuest && stayOver} />}

      {booking.cancelled_by !== 'systeme' && <MessagesPanel bookingId={booking.id} myRole={myRole} paid={booking.status !== 'en_attente_paiement'} />}

      {payments.length > 0 && (
        <p className="text-xs text-primary-500">
          Dernier paiement : {payments[0].transaction_id} · {payments[0].amount} {payments[0].currency} ·{' '}
          {payments[0].status === 'accepte' ? 'reçu' : payments[0].status === 'refuse' ? 'refusé' : 'en cours'}
        </p>
      )}

      {wa && (
        <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700">
          <MessageCircle className="h-4 w-4" /> Une question ? Une personne de l'équipe vous répond sur WhatsApp
        </a>
      )}
    </div>
  );
}
