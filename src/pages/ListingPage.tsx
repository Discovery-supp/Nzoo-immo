import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  BedDouble, Bath, Users, DoorOpen, MapPin, Home, ChevronLeft, ChevronRight, Check, ShieldCheck, LogOut, Plane, HeartHandshake, Building2,
  Snowflake, Fan, ChefHat, Refrigerator, Tv, ShowerHead, Car, Shirt, Laptop, Waves, Sun, Sparkles, Bug, Star, Zap, BadgeCheck, CalendarCheck,
  MessageCircle, Camera, X, ScrollText,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import ListingCard from '../components/ListingCard';
import RealityCard from '../components/RealityCard';
import { Money } from '../components/Money';
import { ReviewsSection } from '../components/Reviews';
import { useSettings } from '../context/SettingsContext';
import { Button, ErrorBox, Field, Input, Spinner, Textarea } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { createBooking, getListing, hostFirstName, listingReviews, quote, reviewStats, searchListings, unavailableDays } from '../lib/api';
import { AMENITIES, CANCELLATION_POLICIES, DEPARTURE_CHECKLIST, PROPERTY_TYPES } from '../lib/constants';
import { daysAgo, formatUsd, nightsBetween, plural, todayIso } from '../lib/format';
import { errorMessage, photoUrl } from '../lib/supabase';
import { isValidEmail, normalizePhone, sendEmailCode, translateOtpError, verifyEmailCode } from '../lib/contact';
import type { Listing, Quote, Review, ReviewStats } from '../lib/types';

const AMENITY_ICONS: Record<string, LucideIcon> = {
  climatisation: Snowflake,
  ventilateur: Fan,
  cuisine: ChefHat,
  refrigerateur: Refrigerator,
  television: Tv,
  eau_chaude: ShowerHead,
  parking: Car,
  lave_linge: Shirt,
  espace_travail: Laptop,
  piscine: Waves,
  balcon: Sun,
  menage: Sparkles,
  draps: BedDouble,
  moustiquaire: Bug,
};

/** Visionneuse plein écran des photos */
function Lightbox({ listing, start, onClose }: { listing: Listing; start: number; onClose: () => void }) {
  const photos = listing.listing_photos ?? [];
  const [i, setI] = useState(start);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((x) => (x + 1) % photos.length);
      if (e.key === 'ArrowLeft') setI((x) => (x - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose, photos.length]);
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="Photos du logement">
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <span className="text-sm">{i + 1} / {photos.length}</span>
        <button onClick={onClose} className="rounded-full p-2 hover:bg-white/10" aria-label="Fermer les photos">
          <X className="h-6 w-6" />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-6">
        <img src={photoUrl(photos[i].storage_path)} alt={`Photo ${i + 1}`} className="max-h-[calc(100vh-6rem)] max-w-full rounded-md object-contain" />
        {photos.length > 1 && (
          <>
            <button onClick={() => setI((i - 1 + photos.length) % photos.length)} className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-3 text-nzoo-dark" aria-label="Photo précédente">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button onClick={() => setI((i + 1) % photos.length)} className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-3 text-nzoo-dark" aria-label="Photo suivante">
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function Gallery({ listing }: { listing: Listing }) {
  const photos = listing.listing_photos ?? [];
  const [i, setI] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  if (!photos.length) {
    return (
      <div className="flex aspect-[16/9] items-center justify-center rounded-xl bg-primary-50 text-primary-300">
        <Home className="h-12 w-12" />
      </div>
    );
  }
  // Vignettes : 4, 2 ou 1, pour que la mosaïque reste pleine (les autres photos s'ouvrent avec « Voir les photos »)
  const rest = photos.length - 1;
  const side = photos.slice(1, 1 + (rest >= 4 ? 4 : rest >= 2 ? 2 : rest));
  return (
    <>
      {/* Mobile : une photo à la fois */}
      <div className="relative overflow-hidden rounded-xl bg-primary-100 sm:hidden">
        <button onClick={() => setOpen(i)} className="block w-full" aria-label="Agrandir la photo">
          <img src={photoUrl(photos[i].storage_path)} alt={`${listing.title}, photo ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
        </button>
        {photos.length > 1 && (
          <>
            <button onClick={() => setI((i - 1 + photos.length) % photos.length)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-nzoo-dark" aria-label="Photo précédente">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button onClick={() => setI((i + 1) % photos.length)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-nzoo-dark" aria-label="Photo suivante">
              <ChevronRight className="h-5 w-5" />
            </button>
            <span className="absolute bottom-3 right-3 rounded bg-black/60 px-2 py-0.5 text-xs text-white">{i + 1} / {photos.length}</span>
          </>
        )}
      </div>

      {/* Ordinateur : grande photo et vignettes */}
      <div className={`relative hidden h-[460px] gap-2 sm:grid ${side.length === 4 ? 'grid-cols-4 grid-rows-2' : side.length ? 'grid-cols-3 grid-rows-2' : 'grid-cols-1'}`}>
        <button onClick={() => setOpen(0)} className={`overflow-hidden bg-primary-100 ${side.length ? 'col-span-2 row-span-2 rounded-l-xl' : 'rounded-xl'}`} aria-label="Voir la photo 1">
          <img src={photoUrl(photos[0].storage_path)} alt={`${listing.title}, photo 1`} className="h-full w-full object-cover transition duration-300 hover:scale-[1.02]" />
        </button>
        {side.map((p, k) => (
          <button
            key={p.storage_path}
            onClick={() => setOpen(k + 1)}
            className={`overflow-hidden bg-primary-100 ${side.length === 4 ? (k === 1 ? 'rounded-tr-xl' : k === 3 ? 'rounded-br-xl' : '') : side.length === 1 ? 'row-span-2 rounded-r-xl' : k === 0 ? 'rounded-tr-xl' : 'rounded-br-xl'}`}
            aria-label={`Voir la photo ${k + 2}`}
          >
            <img src={photoUrl(p.storage_path)} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 hover:scale-[1.03]" />
          </button>
        ))}
        <button
          onClick={() => setOpen(0)}
          className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-md border border-nzoo-dark/10 bg-white px-4 py-2 text-sm font-medium shadow-soft hover:bg-primary-50"
        >
          <Camera className="h-4 w-4" /> Voir les {photos.length} photos
        </button>
      </div>
      {open !== null && <Lightbox listing={listing} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function BookingBox({ listing, stats }: { listing: Listing; stats?: ReviewStats }) {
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
  // Réservation sans compte : nom, e-mail et téléphone, puis un code reçu par e-mail
  const draftKey = `nzoo-resa-${listing.id}`;
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [codeSentTo, setCodeSentTo] = useState('');
  const [code, setCode] = useState('');
  const [resendIn, setResendIn] = useState(0);

  // Reprend la saisie après un clic sur le lien de l'e-mail (même navigateur)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (!raw) return;
      const d = JSON.parse(raw) as Record<string, string>;
      if (d.fullName) setFullName(d.fullName);
      if (d.email) setEmail(d.email);
      if (d.phone) setPhone(d.phone);
      if (d.message) setMessage(d.message);
    } catch {
      /* rien à reprendre */
    }
  }, [draftKey]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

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

  const cleanPhone = normalizePhone(phone);
  const phoneError = phone.trim() !== '' && !cleanPhone;
  const emailError = email.trim() !== '' && !isValidEmail(email);
  const behalfPhoneOk = !forSomeone || !!normalizePhone(onBehalfPhone);

  async function requestCode() {
    if (fullName.trim().length < 2) return setError('Indiquez votre nom.');
    if (!isValidEmail(email)) return setError('Vérifiez votre adresse e-mail.');
    if (!cleanPhone) return setError('Vérifiez votre numéro de téléphone (avec +243 ou l\'indicatif de votre pays).');
    const next = `/logements/${listing.id}?arrivee=${checkIn}&depart=${checkOut}&voyageurs=${guests}#reserver`;
    sessionStorage.setItem(draftKey, JSON.stringify({ fullName: fullName.trim(), email: email.trim(), phone: cleanPhone, message }));
    await sendEmailCode(email, next, { full_name: fullName.trim(), phone: cleanPhone });
    setCodeSentTo(email.trim().toLowerCase());
    setCode('');
    setResendIn(60);
    toast(`Code envoyé à ${email.trim()}`);
  }

  async function book() {
    setSubmitting(true);
    setError('');
    try {
      if (!user && !codeSentTo) {
        await requestCode();
        return;
      }
      if (!cleanPhone) throw new Error('Vérifiez votre numéro de téléphone (avec +243 ou l\'indicatif de votre pays).');
      if (!user) {
        if (code.replace(/\D/g, '').length < 6) throw new Error('Saisissez le code à 6 chiffres reçu par e-mail.');
        await verifyEmailCode(codeSentTo, code);
      }
      const booking = await createBooking({
        listingId: listing.id,
        checkIn,
        checkOut,
        guests,
        phone: cleanPhone,
        message,
        onBehalfName: forSomeone ? onBehalfName.trim() : '',
        onBehalfPhone: forSomeone ? normalizePhone(onBehalfPhone) ?? '' : '',
        company: company.trim(),
        airportPickup: airport,
      });
      sessionStorage.removeItem(draftKey);
      toast('Dates retenues. Il reste à payer pour confirmer.');
      navigate(`/reservations/${booking.id}`);
    } catch (e) {
      setError(translateOtpError(errorMessage(e)));
    } finally {
      setSubmitting(false);
    }
  }

  async function resend() {
    setError('');
    try {
      await sendEmailCode(codeSentTo, `/logements/${listing.id}?arrivee=${checkIn}&depart=${checkOut}&voyageurs=${guests}#reserver`);
      setResendIn(60);
      toast('Nouveau code envoyé.');
    } catch (e) {
      setError(translateOtpError(errorMessage(e)));
    }
  }

  const canBook =
    nights > 0 && !tooShort && clash.length === 0 && !!q && (!forSomeone || (onBehalfName.trim() !== '' && behalfPhoneOk));

  return (
    <div id="reserver" className="scroll-mt-28 rounded-xl border border-nzoo-gray bg-surface p-6 shadow-medium">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <p>
          <span className="font-heading text-[28px] font-bold">{formatUsd(listing.price_per_night_usd)}</span>
          <span className="text-primary-500"> / nuit</span>
        </p>
        {stats && stats.review_count > 0 && (
          <span className="inline-flex items-center gap-1 text-sm">
            <Star className="h-4 w-4 fill-gold text-gold" /> {stats.avg_rating.toFixed(1).replace('.', ',')}
            <span className="text-primary-500">({stats.review_count})</span>
          </span>
        )}
      </div>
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
          {!user && (
            <div className="rounded-xl bg-primary-50 p-3">
              <p className="font-heading text-sm font-semibold">Vos coordonnées</p>
              <p className="mt-0.5 text-xs text-primary-600">
                Pas de compte ni de mot de passe à créer : nous vous envoyons un code par e-mail pour confirmer que l'adresse est bien la vôtre.
              </p>
              <div className="mt-3 grid gap-3">
                <Field label="Prénom et nom">
                  <Input autoComplete="name" value={fullName} disabled={!!codeSentTo} onChange={(e) => setFullName(e.target.value)} />
                </Field>
                <Field label="E-mail" hint="Votre code, puis le lien de votre réservation, arrivent ici">
                  <Input type="email" autoComplete="email" inputMode="email" value={email} disabled={!!codeSentTo} onChange={(e) => setEmail(e.target.value)} placeholder="nom@exemple.com" />
                </Field>
                {emailError && <p className="-mt-2 text-xs text-red-600">Cette adresse e-mail n'a pas l'air complète.</p>}
              </div>
            </div>
          )}
          <Field label="Votre téléphone (mobile money ou WhatsApp)" hint="Pour le paiement et pour que l'hôte vous joigne">
            <Input type="tel" autoComplete="tel" inputMode="tel" placeholder="+243 812 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => cleanPhone && setPhone(cleanPhone)} />
          </Field>
          {phoneError && <p className="-mt-2 text-xs text-red-600">Ce numéro n'est pas valide. En RDC : 08x ou 09x, ou +243 suivi de 9 chiffres. À l'étranger : indicatif du pays (+33, +32…).</p>}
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
                <Input type="tel" inputMode="tel" value={onBehalfPhone} onChange={(e) => setOnBehalfPhone(e.target.value)} placeholder="+243 812 345 678" />
              </Field>
              {onBehalfPhone.trim() !== '' && !behalfPhoneOk && <p className="-mt-2 text-xs text-red-600">Ce numéro n'est pas valide.</p>}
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

      {!user && codeSentTo && canBook && (
        <div className="mt-4 rounded-xl border border-gold/40 bg-surface p-3">
          <Field label={`Code reçu à ${codeSentTo}`} hint="6 chiffres. Regardez aussi dans les courriers indésirables.">
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className="tracking-[0.4em] text-lg"
              placeholder="••••••"
            />
          </Field>
          <p className="mt-1 text-xs text-primary-500">Vous pouvez aussi cliquer sur le lien de l'e-mail, sur ce même appareil.</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <button type="button" className="underline disabled:no-underline disabled:opacity-50" disabled={resendIn > 0} onClick={resend}>
              {resendIn > 0 ? `Renvoyer le code (${resendIn} s)` : 'Renvoyer le code'}
            </button>
            <button type="button" className="underline" onClick={() => { setCodeSentTo(''); setCode(''); }}>Changer d'e-mail</button>
          </div>
        </div>
      )}

      {error && <div className="mt-3"><ErrorBox>{error}</ErrorBox></div>}

      <Button
        variant="accent"
        className="mt-5 w-full py-3 text-base"
        disabled={!canBook || phoneError || (!user && emailError)}
        loading={submitting}
        onClick={book}
      >
        {user ? 'Réserver et payer' : codeSentTo ? 'Valider le code et réserver' : 'Recevoir mon code'}
      </Button>
      {!user && (
        <p className="mt-2 text-center text-xs text-primary-500">
          Déjà venu chez nous ?{' '}
          <Link className="underline" to={`/connexion?suite=${encodeURIComponent(`/logements/${listing.id}?arrivee=${checkIn}&depart=${checkOut}&voyageurs=${guests}`)}`}>
            Se connecter
          </Link>
        </p>
      )}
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
  const [similar, setSimilar] = useState<Listing[]>([]);
  const { settings } = useSettings();

  useEffect(() => {
    window.scrollTo(0, 0);
    getListing(id)
      .then((l) => {
        setListing(l);
        if (l) {
          hostFirstName(l.host_id).then(setHost).catch(() => undefined);
          listingReviews(l.id).then(setReviews).catch(() => setReviews([]));
          reviewStats([l.id]).then((s) => setStats(s[l.id])).catch(() => undefined);
          searchListings({})
            .then((rows) => {
              const others = rows.filter((r) => r.id !== l.id);
              const same = others.filter((r) => r.commune === l.commune);
              setSimilar([...same, ...others.filter((r) => r.commune !== l.commune)].slice(0, 3));
            })
            .catch(() => setSimilar([]));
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

  const isDemo = listing.title.startsWith('(Démo)');
  const displayTitle = isDemo ? listing.title.replace(/^\(Démo\)\s*/, '') : listing.title;
  const reliablePower = listing.snel_hours_per_day === 24 || listing.has_generator || listing.has_solar;
  const policy = CANCELLATION_POLICIES[listing.cancellation_policy];
  const highlights = [
    reliablePower && {
      icon: Zap,
      title: 'Courant assuré',
      text: [listing.has_generator && 'groupe électrogène', listing.has_solar && 'panneaux solaires', listing.snel_hours_per_day === 24 && 'SNEL 24 h/24']
        .filter(Boolean)
        .join(', ')
        .replace(/^./, (c) => c.toUpperCase()) + ' pendant les coupures.',
    },
    listing.verified_at && {
      icon: BadgeCheck,
      title: 'Vérifié sur place',
      text: `Notre équipe a visité ce logement ${daysAgo(listing.verified_at)}.`,
    },
    {
      icon: CalendarCheck,
      title: `Annulation ${policy.label.toLowerCase()}`,
      text: policy.rule,
    },
  ].filter(Boolean) as { icon: LucideIcon; title: string; text: string }[];

  return (
    <div className="pb-24 lg:pb-0">
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:pt-8">
        <nav className="mb-3 text-sm text-primary-500" aria-label="Fil d'Ariane">
          <Link to="/logements" className="hover:text-nzoo-dark hover:underline">Logements</Link>
          <span className="mx-2">›</span>
          <Link to={`/logements?commune=${encodeURIComponent(listing.commune)}`} className="hover:text-nzoo-dark hover:underline">{listing.commune}</Link>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-heading text-[26px] font-semibold leading-tight sm:text-[32px]">{displayTitle}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-primary-600">
              {stats && stats.review_count > 0 && (
                <a href="#avis" className="inline-flex items-center gap-1 font-medium text-nzoo-dark hover:underline">
                  <Star className="h-4 w-4 fill-gold text-gold" /> {stats.avg_rating.toFixed(1).replace('.', ',')} · {plural(stats.review_count, 'avis', 'avis')}
                </a>
              )}
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-4 w-4" /> {listing.commune}
                {listing.quartier ? `, ${listing.quartier}` : ''}
                {listing.landmark ? ` · près de ${listing.landmark}` : ''}
              </span>
            </p>
          </div>
          {isDemo && <span className="rounded bg-primary-100 px-2.5 py-1 text-xs font-medium text-primary-700">Démo</span>}
        </div>

        {listing.status !== 'publie' && (
          <p className="mt-3 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-800">
            Aperçu : ce logement n'est pas encore visible par les voyageurs.
          </p>
        )}

        <div className="mt-5"><Gallery listing={listing} /></div>
        {isDemo && (
          <p className="mt-2 text-xs text-primary-500">
            Annonce fictive de démonstration, pour essayer le site. Photos d'illustration Pexels, qui ne montrent pas un vrai logement.
          </p>
        )}

        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
          <div className="min-w-0">
            <section className="border-b border-nzoo-gray pb-6">
              <h2 className="text-xl font-semibold">
                {PROPERTY_TYPES[listing.property_type]}{host ? ` chez ${host}` : ''}
              </h2>
              <ul className="mt-3 flex flex-wrap gap-2 text-sm">
                {[
                  { icon: Users, label: plural(listing.max_guests, 'voyageur', 'voyageurs') },
                  { icon: DoorOpen, label: listing.bedrooms === 0 ? 'Studio' : plural(listing.bedrooms, 'chambre', 'chambres') },
                  { icon: BedDouble, label: plural(listing.beds, 'lit', 'lits') },
                  { icon: Bath, label: plural(listing.bathrooms, "salle d'eau", "salles d'eau") },
                ].map(({ icon: Icon, label }) => (
                  <li key={label} className="inline-flex items-center gap-2 rounded-full border border-nzoo-gray px-3 py-1.5">
                    <Icon className="h-4 w-4 text-gold" /> {label}
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-5 border-b border-nzoo-gray py-6">
              {highlights.map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex gap-4">
                  <Icon className="mt-0.5 h-6 w-6 shrink-0 text-gold" />
                  <div>
                    <p className="font-heading font-semibold">{title}</p>
                    <p className="text-sm text-primary-600">{text}</p>
                  </div>
                </div>
              ))}
            </section>

            {listing.description && (
              <section className="border-b border-nzoo-gray py-6">
                <h2 className="mb-3 text-xl font-semibold">Le logement</h2>
                <p className="whitespace-pre-line leading-relaxed text-primary-700">{listing.description}</p>
              </section>
            )}

            <section className="border-b border-nzoo-gray py-6">
              <RealityCard listing={listing} />
            </section>

            {listing.amenities.length > 0 && (
              <section className="border-b border-nzoo-gray py-6">
                <h2 className="mb-4 text-xl font-semibold">Ce que propose le logement</h2>
                <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {listing.amenities.map((a) => {
                    const Icon = AMENITY_ICONS[a] ?? Check;
                    return (
                      <li key={a} className="flex items-center gap-3">
                        <Icon className="h-5 w-5 shrink-0 text-primary-600" /> {AMENITIES[a] ?? a}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <section className="border-b border-nzoo-gray py-6">
              <h2 className="mb-4 text-xl font-semibold">Bon à savoir</h2>
              <div className="grid gap-6 sm:grid-cols-3">
                <div>
                  <p className="mb-2 flex items-center gap-2 font-heading font-semibold"><ScrollText className="h-4 w-4 text-gold" /> Règles</p>
                  <p className="whitespace-pre-line text-sm text-primary-700">{listing.house_rules || 'Pas de règle particulière.'}</p>
                </div>
                <div>
                  <p className="mb-2 flex items-center gap-2 font-heading font-semibold"><CalendarCheck className="h-4 w-4 text-gold" /> Annulation {policy.label.toLowerCase()}</p>
                  <p className="text-sm text-primary-700">{policy.rule}</p>
                  <p className="mt-2 text-xs text-primary-500">Si l'hôte annule, vous êtes remboursé en entier et relogé.</p>
                </div>
                <div>
                  <p className="mb-2 flex items-center gap-2 font-heading font-semibold"><LogOut className="h-4 w-4 text-gold" /> Au départ, c'est tout</p>
                  <ul className="space-y-1 text-sm text-primary-700">
                    {DEPARTURE_CHECKLIST.map((item) => <li key={item} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> {item}</li>)}
                  </ul>
                </div>
              </div>
            </section>

            {host && <section className="border-b border-nzoo-gray py-6">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gold font-heading text-xl font-semibold text-white">
                  {host.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h2 className="text-xl font-semibold">Votre hôte : {host}</h2>
                  <p className="text-sm text-primary-600">Identité et titre de propriété ou mandat vérifiés par notre équipe.</p>
                </div>
              </div>
              <p className="mt-4 flex items-start gap-2 text-sm text-primary-700">
                <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                Vous échangez avec l'hôte dans votre réservation. Notre équipe à Kinshasa répond aussi sur WhatsApp en {settings.support_reply_minutes} minutes environ, {settings.support_hours}.
              </p>
            </section>}

            <section className="my-6 rounded-xl bg-primary-50 p-5 text-sm text-primary-700">
              <p className="flex items-center gap-2 font-heading font-semibold text-nzoo-dark"><ShieldCheck className="h-5 w-5 text-gold" /> Vous êtes couvert</p>
              <p className="mt-1">
                Logement différent de l'annonce ou impossible d'entrer ? Signalez-le dans les {settings.issue_window_hours} heures après votre arrivée :
                nous vous relogeons ou vous remboursons. <Link to="/garanties" className="font-semibold text-gold underline">Nos garanties</Link>
              </p>
              <p className="mt-2">L'adresse exacte, le numéro de l'hôte et les consignes d'arrivée s'affichent dans votre réservation dès que le paiement est confirmé.</p>
            </section>

            <div id="avis" className="scroll-mt-28 py-2">
              <ReviewsSection reviews={reviews} stats={stats} />
            </div>
          </div>

          <aside className="lg:sticky lg:top-28 lg:self-start">
            {listing.status === 'publie' ? <BookingBox listing={listing} stats={stats} /> : null}
          </aside>
        </div>
      </div>

      {similar.length > 0 && (
        <section className="mt-14 bg-primary-50 py-12">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="mb-6 text-2xl font-semibold">D'autres logements qui pourraient vous plaire</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {similar.map((l) => <ListingCard key={l.id} listing={l} />)}
            </div>
          </div>
        </section>
      )}

      {listing.status === 'publie' && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-nzoo-gray bg-white px-4 py-3 lg:hidden">
          <p>
            <span className="font-heading text-lg font-bold">{formatUsd(listing.price_per_night_usd)}</span>
            <span className="text-sm text-primary-500"> / nuit</span>
          </p>
          <a href="#reserver" className="rounded-md bg-gold px-5 py-2.5 font-heading text-sm font-semibold text-white">Réserver</a>
        </div>
      )}
    </div>
  );
}
