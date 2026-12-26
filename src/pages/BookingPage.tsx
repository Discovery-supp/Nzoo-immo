import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Smartphone, MapPin, Phone, KeyRound, Clock, MessageCircle } from 'lucide-react';
import { Badge, Button, ErrorBox, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { bookingPayments, cancelBooking, getBooking, getPrivateInfo, refreshPayment, startPayment } from '../lib/api';
import { BOOKING_STATUS, SUPPORT_WHATSAPP } from '../lib/constants';
import { formatDateTime, formatDay, formatUsd, plural } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import type { Booking, ListingPrivateInfo, Payment } from '../lib/types';

export default function BookingPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const toast = useToast();
  const { user } = useAuth();
  const [booking, setBooking] = useState<Booking | null | undefined>(undefined);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [info, setInfo] = useState<ListingPrivateInfo | null>(null);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);
  const [checking, setChecking] = useState(false);

  const load = useCallback(async () => {
    try {
      const b = await getBooking(id);
      setBooking(b);
      if (b) {
        setPayments(await bookingPayments(b.id).catch(() => []));
        if (b.status === 'confirmee' || b.status === 'terminee') {
          setInfo(await getPrivateInfo(b.listing_id).catch(() => null));
        }
      }
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);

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
          return;
        }
        if (status === 'refuse') {
          toast('Le paiement n\'a pas abouti. Vous pouvez réessayer.', 'error');
          await load();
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
      const url = await startPayment(booking.id);
      window.location.href = url;
    } catch (e) {
      toast(errorMessage(e), 'error');
      setPaying(false);
    }
  }

  async function cancel() {
    if (!booking || !confirm('Annuler cette réservation ? Les dates seront libérées.')) return;
    try {
      setBooking({ ...booking, ...(await cancelBooking(booking.id)) });
      toast('Réservation annulée.');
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
  const expired = booking.status === 'en_attente_paiement' && booking.expires_at && new Date(booking.expires_at) < new Date();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link to="/mes-voyages" className="text-sm text-primary-500 hover:underline">← Mes séjours</Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold">{booking.listing?.title ?? 'Votre réservation'}</h1>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <p className="mt-1 text-sm text-primary-600">
        {booking.listing?.commune}
        {booking.listing?.quartier ? `, ${booking.listing.quartier}` : ''}
      </p>

      <div className="mt-6 grid gap-4 rounded-2xl bg-white p-5 shadow-soft sm:grid-cols-3">
        <div><p className="text-xs uppercase text-primary-500">Arrivée</p><p className="font-semibold">{formatDay(booking.check_in)}</p></div>
        <div><p className="text-xs uppercase text-primary-500">Départ</p><p className="font-semibold">{formatDay(booking.check_out)}</p></div>
        <div><p className="text-xs uppercase text-primary-500">Voyageurs</p><p className="font-semibold">{booking.guests}</p></div>
      </div>

      <div className="mt-4 space-y-1.5 rounded-2xl bg-white p-5 text-sm shadow-soft">
        <div className="flex justify-between"><span>{formatUsd(booking.price_per_night_usd)} × {plural(booking.nights, 'nuit', 'nuits')}</span><span>{formatUsd(booking.price_per_night_usd * booking.nights)}</span></div>
        {Number(booking.cleaning_fee_usd) > 0 && <div className="flex justify-between"><span>Ménage</span><span>{formatUsd(booking.cleaning_fee_usd)}</span></div>}
        <div className="flex justify-between"><span>Frais de service</span><span>{formatUsd(booking.service_fee_usd)}</span></div>
        <div className="flex justify-between border-t border-nzoo-gray/60 pt-2 text-base font-bold"><span>Total</span><span>{formatUsd(booking.total_usd)}</span></div>
      </div>

      {isGuest && booking.status === 'en_attente_paiement' && !expired && (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <p className="flex items-center gap-2 font-semibold text-amber-900">
            <Clock className="h-4 w-4" /> Payez avant {booking.expires_at ? formatDateTime(booking.expires_at) : 'la fin du délai'} pour garder ces dates
          </p>
          <p className="mt-1 text-sm text-amber-800">Vous serez envoyé sur la page sécurisée de CinetPay pour payer par mobile money.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="accent" loading={paying || checking} onClick={pay}>
              <Smartphone className="h-4 w-4" /> {checking ? 'Vérification du paiement…' : `Payer ${formatUsd(booking.total_usd)}`}
            </Button>
            <Button variant="outline" onClick={cancel}>Annuler</Button>
          </div>
        </div>
      )}

      {expired && (
        <div className="mt-4 rounded-2xl bg-gray-50 p-5 text-sm text-primary-700">
          Le délai de paiement est passé et les dates ont été libérées.{' '}
          <Link to={`/logements/${booking.listing_id}`} className="font-semibold underline">Refaire une réservation</Link>
        </div>
      )}

      {(booking.status === 'confirmee' || booking.status === 'terminee') && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-soft">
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
            <p className="mt-2 text-sm text-primary-600">L'hôte n'a pas encore ajouté l'adresse. Notre équipe vous la transmettra.</p>
          )}
        </div>
      )}

      {payments.length > 0 && (
        <p className="mt-4 text-xs text-primary-500">
          Dernier paiement : {payments[0].transaction_id} · {payments[0].amount} {payments[0].currency} ·{' '}
          {payments[0].status === 'accepte' ? 'reçu' : payments[0].status === 'refuse' ? 'refusé' : 'en cours'}
        </p>
      )}

      {SUPPORT_WHATSAPP && (
        <a
          href={`https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(`Bonjour, au sujet de ma réservation ${booking.id.slice(0, 8)}`)}`}
          target="_blank"
          rel="noreferrer"
          className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700"
        >
          <MessageCircle className="h-4 w-4" /> Une question ? Écrivez à l'équipe sur WhatsApp
        </a>
      )}
    </div>
  );
}
