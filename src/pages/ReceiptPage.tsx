import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { Button, ErrorBox, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { bookingPayments, getBooking } from '../lib/api';
import { formatCdf, formatDateTime, formatDay, formatUsd, plural } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import type { Booking, Payment } from '../lib/types';

/** Reçu imprimable, avec le nom de la société quand le séjour est une mission. */
export default function ReceiptPage() {
  const { id = '' } = useParams();
  const { profile } = useAuth();
  const [booking, setBooking] = useState<Booking | null | undefined>(undefined);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getBooking(id)
      .then(async (b) => {
        setBooking(b);
        if (b) {
          const ps = await bookingPayments(b.id).catch(() => []);
          setPayment(ps.find((p) => p.status === 'accepte') ?? null);
        }
      })
      .catch((e) => setError(errorMessage(e)));
  }, [id]);

  if (error) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorBox>{error}</ErrorBox></div>;
  if (booking === undefined) return <Spinner />;
  if (!booking || !(booking.status === 'confirmee' || booking.status === 'terminee')) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p>Le reçu est disponible une fois le paiement confirmé.</p>
        <Link to={`/reservations/${id}`} className="mt-4 inline-block font-semibold underline">Retour à la réservation</Link>
      </div>
    );
  }

  const subtotal = Number(booking.price_per_night_usd) * booking.nights;
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link to={`/reservations/${booking.id}`} className="text-sm text-primary-500 hover:underline">← Réservation</Link>
        <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Imprimer ou enregistrer en PDF</Button>
      </div>
      <article className="rounded-2xl bg-surface p-8 shadow-soft print:shadow-none">
        <div className="flex items-start justify-between gap-4">
          <img src="/logo-nzoo-immo-header-dark.svg" alt="nzoo-immo" className="h-9 w-auto print:hidden" />
          <img src="/logo-nzoo-immo-header.svg" alt="" className="hidden h-9 w-auto print:block" />
          <div className="text-right text-sm">
            <p className="font-heading text-lg font-bold">{booking.company_name ? 'Facture' : 'Reçu'}</p>
            <p>N° NZ-{booking.id.slice(0, 8).toUpperCase()}</p>
            <p>{booking.confirmed_at ? formatDateTime(booking.confirmed_at) : ''}</p>
          </div>
        </div>
        <div className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase text-primary-500">Client</p>
            {booking.company_name && <p className="font-semibold">{booking.company_name}</p>}
            <p>{profile?.full_name}</p>
            {booking.on_behalf_name && <p>Séjour de : {booking.on_behalf_name}</p>}
          </div>
          <div>
            <p className="text-xs uppercase text-primary-500">Séjour</p>
            <p className="font-semibold">{booking.listing?.title}</p>
            <p>{booking.listing?.commune}, Kinshasa</p>
            <p>Du {formatDay(booking.check_in)} au {formatDay(booking.check_out)} · {plural(booking.nights, 'nuit', 'nuits')}</p>
          </div>
        </div>
        <table className="mt-6 w-full text-sm">
          <tbody className="divide-y divide-nzoo-gray/60">
            <tr><td className="py-2">Hébergement, {plural(booking.nights, 'nuit', 'nuits')} à {formatUsd(booking.price_per_night_usd)}</td><td className="py-2 text-right">{formatUsd(subtotal)}</td></tr>
            {Number(booking.discount_usd) > 0 && <tr><td className="py-2">Réduction longue durée</td><td className="py-2 text-right">-{formatUsd(booking.discount_usd)}</td></tr>}
            {Number(booking.cleaning_fee_usd) > 0 && <tr><td className="py-2">Ménage</td><td className="py-2 text-right">{formatUsd(booking.cleaning_fee_usd)}</td></tr>}
            {Number(booking.service_fee_usd) > 0 && <tr><td className="py-2">Frais de service</td><td className="py-2 text-right">{formatUsd(booking.service_fee_usd)}</td></tr>}
            <tr className="font-bold"><td className="py-2">Total payé</td><td className="py-2 text-right">{formatUsd(booking.total_usd)}</td></tr>
          </tbody>
        </table>
        {payment && (
          <p className="mt-4 text-xs text-primary-500">
            Payé via CinetPay, transaction {payment.transaction_id}, {payment.currency === 'CDF' ? formatCdf(Number(payment.amount)) : `${payment.amount} ${payment.currency}`}.
          </p>
        )}
      </article>
    </div>
  );
}
