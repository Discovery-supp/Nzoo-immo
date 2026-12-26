import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BedDouble, Bath, Users, DoorOpen, MapPin, Home, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import RealityCard from '../components/RealityCard';
import { Button, ErrorBox, Field, Input, Spinner, Textarea } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { createBooking, getListing, hostFirstName, quote, unavailableDays } from '../lib/api';
import { AMENITIES, PROPERTY_TYPES } from '../lib/constants';
import { formatUsd, nightsBetween, plural, todayIso } from '../lib/format';
import { errorMessage, photoUrl } from '../lib/supabase';
import type { Listing, Quote } from '../lib/types';

function Gallery({ listing }: { listing: Listing }) {
  const photos = listing.listing_photos ?? [];
  const [i, setI] = useState(0);
  if (!photos.length) {
    return (
      <div className="flex aspect-[16/9] items-center justify-center rounded-2xl bg-primary-50 text-primary-300">
        <Home className="h-12 w-12" />
      </div>
    );
  }
  return (
    <div className="relative overflow-hidden rounded-2xl bg-black">
      <img src={photoUrl(photos[i].storage_path)} alt={`${listing.title}, photo ${i + 1}`} className="aspect-[16/9] w-full object-cover" />
      {photos.length > 1 && (
        <>
          <button
            onClick={() => setI((i - 1 + photos.length) % photos.length)}
            className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow"
            aria-label="Photo précédente"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={() => setI((i + 1) % photos.length)}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow"
            aria-label="Photo suivante"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white">
            {i + 1} / {photos.length}
          </span>
        </>
      )}
    </div>
  );
}

function BookingBox({ listing }: { listing: Listing }) {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [checkIn, setCheckIn] = useState(params.get('arrivee') ?? '');
  const [checkOut, setCheckOut] = useState(params.get('depart') ?? '');
  const [guests, setGuests] = useState(Math.min(Number(params.get('voyageurs')) || 1, listing.max_guests));
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [q, setQ] = useState<Quote | null>(null);
  const [busyDays, setBusyDays] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    unavailableDays(listing.id, todayIso(), todayIso(180)).then(setBusyDays).catch(() => setBusyDays([]));
  }, [listing.id]);

  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
  const clash = useMemo(
    () => (checkIn && checkOut ? busyDays.filter((d) => d >= checkIn && d < checkOut) : []),
    [busyDays, checkIn, checkOut],
  );
  const tooShort = nights > 0 && nights < listing.min_nights;

  useEffect(() => {
    setQ(null);
    if (nights > 0 && !tooShort) {
      quote(listing.id, checkIn, checkOut).then(setQ).catch(() => setQ(null));
    }
  }, [listing.id, checkIn, checkOut, nights, tooShort]);

  async function book() {
    if (!user) {
      navigate(`/connexion?suite=${encodeURIComponent(`/logements/${listing.id}?arrivee=${checkIn}&depart=${checkOut}&voyageurs=${guests}`)}`);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const booking = await createBooking({ listingId: listing.id, checkIn, checkOut, guests, phone, message });
      toast('Dates retenues. Il reste à payer pour confirmer.');
      navigate(`/reservations/${booking.id}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  const canBook = nights > 0 && !tooShort && clash.length === 0 && !!q;

  return (
    <div className="rounded-2xl bg-white p-5 shadow-medium">
      <p className="mb-4">
        <span className="text-2xl font-bold">{formatUsd(listing.price_per_night_usd)}</span>
        <span className="text-primary-500"> / nuit</span>
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Arrivée">
          <Input type="date" min={todayIso()} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
        </Field>
        <Field label="Départ">
          <Input type="date" min={checkIn || todayIso(1)} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
        </Field>
      </div>
      <div className="mt-3">
        <Field label="Voyageurs" hint={`Au plus ${listing.max_guests}`}>
          <Input type="number" min={1} max={listing.max_guests} value={guests} onChange={(e) => setGuests(Math.min(listing.max_guests, Math.max(1, Number(e.target.value) || 1)))} />
        </Field>
      </div>

      {tooShort && <p className="mt-3 text-sm text-amber-700">Ce logement demande au moins {plural(listing.min_nights, 'nuit', 'nuits')}.</p>}
      {clash.length > 0 && <p className="mt-3 text-sm text-red-600">Le logement est déjà pris sur une partie de ces dates.</p>}

      {q && clash.length === 0 && (
        <div className="mt-4 space-y-1.5 border-t border-nzoo-gray/60 pt-4 text-sm">
          <div className="flex justify-between"><span>{formatUsd(q.price_per_night_usd)} × {plural(q.nights, 'nuit', 'nuits')}</span><span>{formatUsd(q.subtotal_usd)}</span></div>
          {q.cleaning_fee_usd > 0 && <div className="flex justify-between"><span>Ménage</span><span>{formatUsd(q.cleaning_fee_usd)}</span></div>}
          <div className="flex justify-between"><span>Frais de service nzoo-immo</span><span>{formatUsd(q.service_fee_usd)}</span></div>
          <div className="flex justify-between border-t border-nzoo-gray/60 pt-2 text-base font-bold"><span>Total à payer</span><span>{formatUsd(q.total_usd)}</span></div>
        </div>
      )}

      {canBook && (
        <div className="mt-4 space-y-3">
          <Field label="Votre numéro mobile money" hint="Pour le paiement et pour que l'hôte vous joigne">
            <Input type="tel" placeholder="+243 8x xxx xxxx" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="Message à l'hôte (facultatif)">
            <Textarea className="min-h-[70px]" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Heure d'arrivée, motif du séjour…" />
          </Field>
        </div>
      )}

      {error && <div className="mt-3"><ErrorBox>{error}</ErrorBox></div>}

      <Button variant="accent" className="mt-4 w-full py-3" disabled={!canBook} loading={submitting} onClick={book}>
        {user ? 'Réserver et payer' : 'Se connecter pour réserver'}
      </Button>
      <p className="mt-2 text-center text-xs text-primary-500">Les dates sont gardées 30 minutes le temps de payer.</p>
    </div>
  );
}

export default function ListingPage() {
  const { id = '' } = useParams();
  const [listing, setListing] = useState<Listing | null | undefined>(undefined);
  const [host, setHost] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    getListing(id)
      .then((l) => {
        setListing(l);
        if (l) hostFirstName(l.host_id).then(setHost).catch(() => undefined);
      })
      .catch((e) => setError(errorMessage(e)));
  }, [id]);

  if (error) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorBox>{error}</ErrorBox></div>;
  if (listing === undefined) return <Spinner />;
  if (listing === null) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-heading text-2xl font-bold">Logement introuvable</h1>
        <p className="mt-2 text-primary-500">Il a peut-être été retiré.</p>
        <Link to="/logements" className="mt-4 inline-block font-semibold underline">Voir les logements</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-heading text-2xl font-bold sm:text-3xl">{listing.title}</h1>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-primary-600">
        <MapPin className="h-4 w-4" /> {listing.commune}
        {listing.quartier ? `, ${listing.quartier}` : ''}
        {listing.landmark ? ` · près de ${listing.landmark}` : ''}
      </p>

      {listing.status !== 'publie' && (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Aperçu : ce logement n'est pas encore visible par les voyageurs.
        </p>
      )}

      <div className="mt-5"><Gallery listing={listing} /></div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-8">
          <div className="flex flex-wrap gap-5 border-b border-nzoo-gray/60 pb-6 text-sm">
            <span className="inline-flex items-center gap-2"><Home className="h-4 w-4" /> {PROPERTY_TYPES[listing.property_type]}{host ? ` chez ${host}` : ''}</span>
            <span className="inline-flex items-center gap-2"><Users className="h-4 w-4" /> {plural(listing.max_guests, 'voyageur', 'voyageurs')}</span>
            <span className="inline-flex items-center gap-2"><DoorOpen className="h-4 w-4" /> {plural(listing.bedrooms, 'chambre', 'chambres')}</span>
            <span className="inline-flex items-center gap-2"><BedDouble className="h-4 w-4" /> {plural(listing.beds, 'lit', 'lits')}</span>
            <span className="inline-flex items-center gap-2"><Bath className="h-4 w-4" /> {plural(listing.bathrooms, 'salle d\'eau', 'salles d\'eau')}</span>
          </div>

          <RealityCard listing={listing} />

          {listing.description && (
            <section>
              <h2 className="mb-2 font-heading text-lg font-bold">Le logement</h2>
              <p className="whitespace-pre-line text-primary-700">{listing.description}</p>
            </section>
          )}

          {listing.amenities.length > 0 && (
            <section>
              <h2 className="mb-3 font-heading text-lg font-bold">Équipements</h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {listing.amenities.map((a) => (
                  <li key={a} className="flex items-center gap-2 text-sm"><Check className="h-4 w-4 text-emerald-600" /> {AMENITIES[a] ?? a}</li>
                ))}
              </ul>
            </section>
          )}

          {listing.house_rules && (
            <section>
              <h2 className="mb-2 font-heading text-lg font-bold">Règles de la maison</h2>
              <p className="whitespace-pre-line text-sm text-primary-700">{listing.house_rules}</p>
            </section>
          )}

          <section className="rounded-2xl bg-primary-50 p-5 text-sm text-primary-700">
            L'adresse exacte, le numéro de l'hôte et les consignes d'arrivée s'affichent dans votre réservation dès que le paiement est confirmé.
          </section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          {listing.status === 'publie' ? <BookingBox listing={listing} /> : null}
        </aside>
      </div>
    </div>
  );
}
