import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BedDouble, Bath, Users, DoorOpen, MapPin, Home, ChevronLeft, ChevronRight, Check, ShieldCheck, LogOut, Plane, HeartHandshake, Building2 } from 'lucide-react';
import RealityCard from '../components/RealityCard';
import { Money } from '../components/Money';
import { ReviewsSection } from '../components/Reviews';
import { useSettings } from '../context/SettingsContext';
import { Button, ErrorBox, Field, Input, Spinner, Textarea } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { createBooking, getListing, hostFirstName, listingReviews, quote, reviewStats, unavailableDays } from '../lib/api';
import { AMENITIES, CANCELLATION_POLICIES, DEPARTURE_CHECKLIST, PROPERTY_TYPES } from '../lib/constants';
import { formatUsd, nightsBetween, plural, todayIso } from '../lib/format';
import { errorMessage, photoUrl } from '../lib/supabase';
import type { Listing, Quote, Review, ReviewStats } from '../lib/types';

function Gallery({ listing }: { listing: Listing }) {
  const photos = listing.listing_photos ?? [];
  const [i, setI] = useState(0);
  if (!photos.length) {
    return (
      <div className="flex aspect-[16/9] items-center justify-center rounded-3xl bg-primary-50 text-primary-300">
        <Home className="h-12 w-12" />
      </div>
    );
  }
  const others = photos.map((p, idx) => ({ p, idx })).filter((o) => o.idx !== i).slice(0, 3);
  return (
    <div className="grid gap-3 lg:h-[480px] lg:grid-cols-4 lg:grid-rows-3">
      <div className="relative overflow-hidden rounded-3xl bg-black lg:col-span-3 lg:row-span-3">
        <img src={photoUrl(photos[i].storage_path)} alt={`${listing.title}, photo ${i + 1}`} className="aspect-[16/10] w-full object-cover lg:aspect-auto lg:h-full" />
        {photos.length > 1 && (
          <>
            <button
              onClick={() => setI((i - 1 + photos.length) % photos.length)}
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-night/80 p-2.5 text-nzoo-dark backdrop-blur hover:bg-night"
              aria-label="Photo précédente"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              onClick={() => setI((i + 1) % photos.length)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-night/80 p-2.5 text-nzoo-dark backdrop-blur hover:bg-night"
              aria-label="Photo suivante"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <span className="absolute bottom-3 right-3 rounded-full bg-night/80 px-3 py-1 text-xs text-nzoo-dark backdrop-blur">
              {i + 1} / {photos.length}
            </span>
          </>
        )}
      </div>
      {others.map(({ p, idx }) => (
        <button
          key={p.storage_path}
          onClick={() => setI(idx)}
          className="hidden overflow-hidden rounded-2xl bg-primary-50 lg:block"
          aria-label={`Voir la photo ${idx + 1}`}
        >
          <img src={photoUrl(p.storage_path)} alt="" loading="lazy" className="h-full w-full object-cover transition hover:opacity-80" />
        </button>
      ))}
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
  const [forSomeone, setForSomeone] = useState(false);
  const [onBehalfName, setOnBehalfName] = useState('');
  const [onBehalfPhone, setOnBehalfPhone] = useState('');
  const [company, setCompany] = useState('');
  const [airport, setAirport] = useState(false);
  const { settings } = useSettings();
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
      const booking = await createBooking({
        listingId: listing.id,
        checkIn,
        checkOut,
        guests,
        phone,
        message,
        onBehalfName: forSomeone ? onBehalfName.trim() : '',
        onBehalfPhone: forSomeone ? onBehalfPhone.trim() : '',
        company: company.trim(),
        airportPickup: airport,
      });
      toast('Dates retenues. Il reste à payer pour confirmer.');
      navigate(`/reservations/${booking.id}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  const canBook =
    nights > 0 && !tooShort && clash.length === 0 && !!q && (!forSomeone || (onBehalfName.trim() !== '' && onBehalfPhone.trim() !== ''));

  return (
    <div className="rounded-3xl border border-nzoo-gray bg-surface p-6 shadow-medium">
      <p className="mb-1">
        <span className="text-2xl font-bold">{formatUsd(listing.price_per_night_usd)}</span>
        <span className="text-primary-500"> / nuit</span>
      </p>
      <p className="mb-4 text-xs text-primary-500">
        {Number(listing.cleaning_fee_usd) > 0 ? `Ménage ${formatUsd(listing.cleaning_fee_usd)} par séjour, inclus dans le total. ` : 'Ménage inclus. '}
        Aucun frais ajouté au paiement.
        {listing.weekly_discount_pct > 0 && ` -${listing.weekly_discount_pct} % dès 7 nuits.`}
        {listing.monthly_discount_pct > 0 && ` -${listing.monthly_discount_pct} % dès 28 nuits.`}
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
          {q.discount_usd > 0 && <div className="flex justify-between text-emerald-700"><span>{q.discount_label}</span><span>-{formatUsd(q.discount_usd)}</span></div>}
          {q.cleaning_fee_usd > 0 && <div className="flex justify-between"><span>Ménage</span><span>{formatUsd(q.cleaning_fee_usd)}</span></div>}
          {q.service_fee_usd > 0 && <div className="flex justify-between"><span>Frais de service</span><span>{formatUsd(q.service_fee_usd)}</span></div>}
          <div className="flex items-baseline justify-between border-t border-nzoo-gray/60 pt-2 text-base font-bold">
            <span>Total à payer</span>
            <Money usd={q.total_usd} />
          </div>
          <p className="text-xs text-primary-500">C'est le montant exact du paiement, rien ne s'ajoute ensuite.</p>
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
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={forSomeone} onChange={(e) => setForSomeone(e.target.checked)} />
            <span><HeartHandshake className="mr-1 inline h-4 w-4" />Je réserve pour un proche (depuis l'étranger, par exemple)</span>
          </label>
          {forSomeone && (
            <div className="grid gap-3 rounded-xl bg-primary-50 p-3">
              <Field label="Nom de la personne qui séjourne"><Input value={onBehalfName} onChange={(e) => setOnBehalfName(e.target.value)} /></Field>
              <Field label="Son téléphone à Kinshasa" hint="L'hôte et notre équipe la contacteront pour l'arrivée">
                <Input type="tel" value={onBehalfPhone} onChange={(e) => setOnBehalfPhone(e.target.value)} placeholder="+243 …" />
              </Field>
            </div>
          )}
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={airport} onChange={(e) => setAirport(e.target.checked)} />
            <span>
              <Plane className="mr-1 inline h-4 w-4" />Transfert depuis l'aéroport de N'djili
              <span className="block text-xs text-primary-500">
                {settings.airport_pickup_price_usd != null
                  ? `${formatUsd(settings.airport_pickup_price_usd)}, réglé au chauffeur. Notre équipe vous confirme le chauffeur sur WhatsApp.`
                  : 'Notre équipe vous propose un chauffeur et un prix fixe sur WhatsApp.'}
              </span>
            </span>
          </label>
          <Field label="Facture au nom d'une société (facultatif)" hint="Pour une mission, une ONG ou une entreprise">
            <div className="relative">
              <Building2 className="absolute left-3 top-3 h-4 w-4 text-primary-400" />
              <Input className="pl-9" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Nom de la société" />
            </div>
          </Field>
        </div>
      )}

      {error && <div className="mt-3"><ErrorBox>{error}</ErrorBox></div>}

      <Button variant="accent" className="mt-4 w-full py-3" disabled={!canBook} loading={submitting} onClick={book}>
        {user ? 'Réserver et payer' : 'Se connecter pour réserver'}
      </Button>
      <p className="mt-2 text-center text-xs text-primary-500">
        Les dates sont gardées {settings.payment_hold_minutes} minutes le temps de payer, par mobile money ou par carte.
      </p>
    </div>
  );
}

export default function ListingPage() {
  const { id = '' } = useParams();
  const [listing, setListing] = useState<Listing | null | undefined>(undefined);
  const [host, setHost] = useState('');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [stats, setStats] = useState<ReviewStats | undefined>(undefined);
  const [error, setError] = useState('');
  const { settings } = useSettings();

  useEffect(() => {
    getListing(id)
      .then((l) => {
        setListing(l);
        if (l) {
          hostFirstName(l.host_id).then(setHost).catch(() => undefined);
          listingReviews(l.id).then(setReviews).catch(() => setReviews([]));
          reviewStats([l.id]).then((s) => setStats(s[l.id])).catch(() => undefined);
        }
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
    <div className="mx-auto max-w-6xl px-4 py-10">
      <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-gold">{listing.commune}{listing.quartier ? ` · ${listing.quartier}` : ''}</p>
      <h1 className="font-heading text-3xl font-extrabold leading-[1.05] sm:text-[46px]">{listing.title}</h1>
      <p className="mt-2 flex items-center gap-1.5 text-sm text-primary-600">
        <MapPin className="h-4 w-4" /> {listing.commune}
        {listing.quartier ? `, ${listing.quartier}` : ''}
        {listing.landmark ? ` · près de ${listing.landmark}` : ''}
      </p>

      {listing.title.startsWith('(Démo)') && (
        <p className="mt-3 rounded-xl bg-primary-50 px-4 py-2 text-sm text-primary-700">
          Annonce fictive de démonstration, pour essayer le site. Photos d'illustration Pexels, qui ne montrent pas un vrai logement.
        </p>
      )}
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

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-surface p-5 shadow-soft">
              <h2 className="mb-2 font-heading font-bold">Annulation : {CANCELLATION_POLICIES[listing.cancellation_policy].label}</h2>
              <p className="text-sm text-primary-700">{CANCELLATION_POLICIES[listing.cancellation_policy].rule}</p>
              <p className="mt-2 text-xs text-primary-500">Si l'hôte annule, vous êtes remboursé en entier et notre équipe vous trouve un logement équivalent.</p>
            </div>
            <div className="rounded-2xl bg-surface p-5 shadow-soft">
              <h2 className="mb-2 flex items-center gap-2 font-heading font-bold"><LogOut className="h-4 w-4" /> Au départ, c'est tout</h2>
              <ul className="space-y-1 text-sm text-primary-700">
                {DEPARTURE_CHECKLIST.map((item) => <li key={item} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {item}</li>)}
              </ul>
              <p className="mt-2 text-xs text-primary-500">Pas de lessive, pas de vaisselle imposée, pas d'amende.</p>
            </div>
          </section>

          <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 text-sm text-primary-700">
            <p className="flex items-center gap-2 font-semibold text-emerald-900"><ShieldCheck className="h-4 w-4" /> Vous êtes couvert</p>
            <p className="mt-1">
              Logement différent de l'annonce ou impossible d'entrer ? Signalez-le dans les {settings.issue_window_hours} heures après votre arrivée :
              nous vous relogeons ou vous remboursons. Une personne de notre équipe répond sur WhatsApp en {settings.support_reply_minutes} minutes environ,{' '}
              {settings.support_hours}. <Link to="/garanties" className="font-semibold underline">Nos garanties</Link>
            </p>
            <p className="mt-2">L'adresse exacte, le numéro de l'hôte et les consignes d'arrivée s'affichent dans votre réservation dès que le paiement est confirmé.</p>
          </section>

          <ReviewsSection reviews={reviews} stats={stats} />
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          {listing.status === 'publie' ? <BookingBox listing={listing} /> : null}
        </aside>
      </div>
    </div>
  );
}
