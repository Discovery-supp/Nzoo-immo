import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Building2, Check, CreditCard, HeartHandshake, Home, Lock, Plane, ShieldCheck, Smartphone, Star } from 'lucide-react';
import { Button, ErrorBox, Field, Input, Spinner, Textarea } from '../components/ui';
import { Money } from '../components/Money';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { createBooking, getListing, hostFirstName, quote, reviewStats, startPayment, unavailableDays } from '../lib/api';
import { CANCELLATION_POLICIES, PROPERTY_TYPES } from '../lib/constants';
import { isValidEmail, normalizePhone, sendEmailCode, translateOtpError, verifyEmailCode } from '../lib/contact';
import { formatDay, formatUsd, nightsBetween, plural, todayIso } from '../lib/format';
import { errorMessage, photoUrl } from '../lib/supabase';
import type { Listing, Quote, ReviewStats } from '../lib/types';

type StepId = 'contact' | 'sejour' | 'paiement' | 'verifier';
type Channel = 'MOBILE_MONEY' | 'CREDIT_CARD';

const CHANNELS: Record<Channel, { label: string; detail: string; icon: typeof Smartphone }> = {
  MOBILE_MONEY: { label: 'Mobile money', detail: 'M-Pesa, Orange Money, Airtel Money', icon: Smartphone },
  CREDIT_CARD: { label: 'Carte bancaire', detail: 'Visa ou Mastercard, pratique depuis l\'étranger', icon: CreditCard },
};

/** Un bloc numéroté : ouvert, fini (avec un résumé et « Modifier ») ou à venir. */
function StepCard({
  n,
  title,
  state,
  summary,
  onEdit,
  children,
}: {
  n: number;
  title: string;
  state: 'open' | 'done' | 'todo';
  summary?: ReactNode;
  onEdit?: () => void;
  children?: ReactNode;
}) {
  return (
    <section className={`rounded-xl border bg-surface p-5 sm:p-6 ${state === 'open' ? 'border-nzoo-gray shadow-medium' : 'border-nzoo-gray/70'}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className={`flex items-center gap-2 font-heading text-lg font-semibold ${state === 'todo' ? 'text-primary-400' : ''}`}>
            {state === 'done' ? (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold text-white"><Check className="h-4 w-4" /></span>
            ) : (
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-sm ${state === 'open' ? 'bg-nzoo-dark text-white' : 'bg-primary-100 text-primary-500'}`}>{n}</span>
            )}
            {title}
          </h2>
          {state === 'done' && summary && <div className="mt-1 pl-8 text-sm text-primary-600">{summary}</div>}
        </div>
        {state === 'done' && onEdit && (
          <button type="button" onClick={onEdit} className="shrink-0 rounded-lg bg-primary-50 px-3 py-1.5 text-sm font-semibold hover:bg-primary-100">
            Modifier
          </button>
        )}
      </div>
      {state === 'open' && <div className="mt-5">{children}</div>}
    </section>
  );
}

export default function CheckoutPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, profile } = useAuth();
  const { settings } = useSettings();

  const checkIn = params.get('arrivee') ?? '';
  const checkOut = params.get('depart') ?? '';
  const guests = Math.max(1, Number(params.get('voyageurs')) || 1);

  const [listing, setListing] = useState<Listing | null | undefined>(undefined);
  const [stats, setStats] = useState<ReviewStats | undefined>(undefined);
  const [host, setHost] = useState('');
  const [busyDays, setBusyDays] = useState<string[]>([]);
  const [q, setQ] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState('');

  // Les étapes
  const draftKey = `nzoo-resa-${id}`;
  const [open, setOpen] = useState<StepId>('contact');
  const [done, setDone] = useState<Record<StepId, boolean>>({ contact: false, sejour: false, paiement: false, verifier: false });
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [codeSentTo, setCodeSentTo] = useState('');
  const [code, setCode] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [message, setMessage] = useState('');
  const [forSomeone, setForSomeone] = useState(false);
  const [onBehalfName, setOnBehalfName] = useState('');
  const [onBehalfPhone, setOnBehalfPhone] = useState('');
  const [airport, setAirport] = useState(false);
  const [company, setCompany] = useState('');
  const [channel, setChannel] = useState<Channel>('MOBILE_MONEY');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Récapitulatif : dates et voyageurs modifiables
  const [editing, setEditing] = useState<'dates' | 'voyageurs' | null>(null);
  const [newIn, setNewIn] = useState(checkIn);
  const [newOut, setNewOut] = useState(checkOut);
  const [newGuests, setNewGuests] = useState(guests);

  useEffect(() => {
    window.scrollTo(0, 0);
    getListing(id)
      .then((l) => {
        setListing(l);
        if (l) {
          hostFirstName(l.host_id).then(setHost).catch(() => undefined);
          reviewStats([l.id]).then((s) => setStats(s[l.id])).catch(() => undefined);
          unavailableDays(l.id, todayIso(), todayIso(180)).then(setBusyDays).catch(() => setBusyDays([]));
        }
      })
      .catch(() => setListing(null));
  }, [id]);

  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
  const clash = useMemo(() => busyDays.filter((d) => d >= checkIn && d < checkOut), [busyDays, checkIn, checkOut]);

  useEffect(() => {
    setQ(null);
    setQuoteError('');
    if (!listing || nights <= 0) return;
    quote(listing.id, checkIn, checkOut)
      .then(setQ)
      .catch((e) => setQuoteError(errorMessage(e)));
  }, [listing, checkIn, checkOut, nights]);

  // Reprise de la saisie (retour par le lien de l'e-mail, ou rechargement)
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
    if (!phone && profile?.phone) setPhone(profile.phone);
  }, [profile?.phone, phone]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const cleanPhone = normalizePhone(phone);
  const phoneError = phone.trim() !== '' && !cleanPhone;
  const emailError = email.trim() !== '' && !isValidEmail(email);
  const behalfPhoneOk = !forSomeone || !!normalizePhone(onBehalfPhone);
  const hereUrl = `/logements/${id}/reserver?arrivee=${checkIn}&depart=${checkOut}&voyageurs=${guests}`;
  const backUrl = `/logements/${id}?arrivee=${checkIn}&depart=${checkOut}&voyageurs=${guests}`;

  function finish(step: StepId, next: StepId) {
    setDone((d) => ({ ...d, [step]: true }));
    setOpen(next);
    setError('');
  }

  function saveDraft() {
    sessionStorage.setItem(draftKey, JSON.stringify({ fullName: fullName.trim(), email: email.trim(), phone: cleanPhone ?? phone, message }));
  }

  async function contactNext() {
    setError('');
    if (!cleanPhone) return setError('Vérifiez votre numéro de téléphone (avec +243 ou l\'indicatif de votre pays).');
    if (user) {
      saveDraft();
      return finish('contact', 'sejour');
    }
    setBusy(true);
    try {
      if (!codeSentTo) {
        if (fullName.trim().length < 2) throw new Error('Indiquez votre nom.');
        if (!isValidEmail(email)) throw new Error('Vérifiez votre adresse e-mail.');
        saveDraft();
        await sendEmailCode(email, hereUrl, { full_name: fullName.trim(), phone: cleanPhone });
        setCodeSentTo(email.trim().toLowerCase());
        setResendIn(60);
        toast(`Code envoyé à ${email.trim()}`);
      } else {
        if (code.replace(/\D/g, '').length < 6) throw new Error('Saisissez le code à 6 chiffres reçu par e-mail.');
        await verifyEmailCode(codeSentTo, code);
        toast('E-mail confirmé.');
        finish('contact', 'sejour');
      }
    } catch (e) {
      setError(translateOtpError(errorMessage(e)));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError('');
    try {
      await sendEmailCode(codeSentTo, hereUrl);
      setResendIn(60);
      toast('Nouveau code envoyé.');
    } catch (e) {
      setError(translateOtpError(errorMessage(e)));
    }
  }

  function sejourNext() {
    if (forSomeone && (onBehalfName.trim() === '' || !behalfPhoneOk)) {
      return setError('Indiquez le nom et un numéro valide de la personne qui séjourne.');
    }
    saveDraft();
    finish('sejour', 'paiement');
  }

  async function confirmAndPay() {
    if (!listing || !q) return;
    setBusy(true);
    setError('');
    let bookingId = '';
    try {
      const booking = await createBooking({
        listingId: listing.id,
        checkIn,
        checkOut,
        guests,
        phone: cleanPhone ?? '',
        message,
        onBehalfName: forSomeone ? onBehalfName.trim() : '',
        onBehalfPhone: forSomeone ? normalizePhone(onBehalfPhone) ?? '' : '',
        company: company.trim(),
        airportPickup: airport,
      });
      bookingId = booking.id;
      sessionStorage.removeItem(draftKey);
      window.location.href = await startPayment(booking.id, channel);
    } catch (e) {
      if (bookingId) {
        // Les dates sont retenues : le voyageur peut réessayer le paiement depuis sa réservation
        toast(`Dates retenues, mais le paiement ne s'est pas ouvert : ${errorMessage(e)}`, 'error');
        navigate(`/reservations/${bookingId}`);
      } else {
        setError(errorMessage(e));
      }
      setBusy(false);
    }
  }

  function applyDates() {
    if (!newIn || !newOut || newOut <= newIn) return toast('Choisissez une date de départ après l\'arrivée.', 'error');
    const p = new URLSearchParams(params);
    p.set('arrivee', newIn);
    p.set('depart', newOut);
    setParams(p, { replace: true });
    setEditing(null);
  }

  function applyGuests() {
    const p = new URLSearchParams(params);
    p.set('voyageurs', String(newGuests));
    setParams(p, { replace: true });
    setEditing(null);
  }

  if (listing === undefined) return <Spinner />;
  if (listing === null) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-heading text-2xl font-bold">Logement introuvable</h1>
        <Link to="/logements" className="mt-4 inline-block font-semibold underline">Voir les logements</Link>
      </div>
    );
  }

  const title = listing.title.replace(/^\(Démo\)\s*/, '');
  const cover = listing.listing_photos?.[0];
  const policy = CANCELLATION_POLICIES[listing.cancellation_policy];
  const tooShort = nights > 0 && nights < listing.min_nights;
  const tooMany = guests > listing.max_guests;
  const stayProblem =
    nights <= 0
      ? 'Choisissez vos dates d\'arrivée et de départ.'
      : tooShort
        ? `Ce logement demande au moins ${plural(listing.min_nights, 'nuit', 'nuits')}.`
        : clash.length
          ? 'Le logement est déjà pris sur une partie de ces dates.'
          : tooMany
            ? `Ce logement accueille au plus ${listing.max_guests} personnes.`
            : quoteError;
  const allDone = done.contact && done.sejour && done.paiement;
  const contactSummary = (
    <>
      {user ? user.email : `${fullName.trim()} · ${email.trim()}`} · {cleanPhone ?? phone}
    </>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex items-center gap-3">
        <Link to={backUrl} className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-50 hover:bg-primary-100" aria-label="Retour au logement">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="font-heading text-2xl font-bold sm:text-3xl">Confirmer et payer</h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Étapes */}
        <div className="order-2 space-y-4 lg:order-1">
          {stayProblem && <ErrorBox>{stayProblem}</ErrorBox>}

          <StepCard
            n={1}
            title="Vos coordonnées"
            state={open === 'contact' ? 'open' : done.contact ? 'done' : 'todo'}
            summary={contactSummary}
            onEdit={() => setOpen('contact')}
          >
            {user ? (
              <p className="mb-4 text-sm text-primary-600">Vous réservez avec <strong>{user.email}</strong>.</p>
            ) : (
              <p className="mb-4 text-sm text-primary-600">
                Pas de compte ni de mot de passe à créer : nous vous envoyons un code par e-mail pour confirmer que l'adresse est bien la vôtre.{' '}
                <Link className="underline" to={`/connexion?suite=${encodeURIComponent(hereUrl)}`}>Déjà venu chez nous ?</Link>
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              {!user && (
                <>
                  <Field label="Prénom et nom">
                    <Input autoComplete="name" value={fullName} disabled={!!codeSentTo} onChange={(e) => setFullName(e.target.value)} />
                  </Field>
                  <Field label="E-mail" hint="Le code, puis le lien de votre réservation">
                    <Input type="email" autoComplete="email" inputMode="email" value={email} disabled={!!codeSentTo} onChange={(e) => setEmail(e.target.value)} placeholder="nom@exemple.com" />
                  </Field>
                </>
              )}
              <div className={user ? 'sm:col-span-2' : 'sm:col-span-2'}>
                <Field label="Téléphone (mobile money ou WhatsApp)" hint="Pour le paiement et pour que l'hôte vous joigne">
                  <Input type="tel" autoComplete="tel" inputMode="tel" placeholder="+243 812 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => cleanPhone && setPhone(cleanPhone)} />
                </Field>
              </div>
            </div>
            {emailError && <p className="mt-1 text-xs text-red-600">Cette adresse e-mail n'a pas l'air complète.</p>}
            {phoneError && <p className="mt-1 text-xs text-red-600">Ce numéro n'est pas valide. En RDC : 08x ou 09x, ou +243 suivi de 9 chiffres. À l'étranger : l'indicatif du pays (+33, +32…).</p>}

            {!user && codeSentTo && (
              <div className="mt-4 rounded-xl bg-primary-50 p-4">
                <Field label={`Code reçu à ${codeSentTo}`} hint="6 chiffres. Regardez aussi dans les courriers indésirables.">
                  <Input inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="max-w-[220px] text-lg tracking-[0.4em]" placeholder="••••••" />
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

            {open === 'contact' && error && <div className="mt-4"><ErrorBox>{error}</ErrorBox></div>}
            <div className="mt-5 flex justify-end">
              <Button variant="primary" loading={busy} disabled={phoneError || (!user && emailError)} onClick={contactNext}>
                {user ? 'Suivant' : codeSentTo ? 'Valider le code' : 'Recevoir mon code'}
              </Button>
            </div>
          </StepCard>

          <StepCard
            n={2}
            title="Votre séjour"
            state={open === 'sejour' ? 'open' : done.sejour ? 'done' : 'todo'}
            summary={
              [
                message.trim() ? 'Message pour l\'hôte' : 'Pas de message',
                forSomeone && onBehalfName.trim() ? `pour ${onBehalfName.trim()}` : '',
                airport ? 'transfert N\'djili' : '',
                company.trim() ? `facture ${company.trim()}` : '',
              ]
                .filter(Boolean)
                .join(' · ')
            }
            onEdit={() => setOpen('sejour')}
          >
            <div className="mb-3 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gold font-heading font-semibold text-white">{(host || 'H').charAt(0)}</span>
              <div>
                <p className="font-semibold">{host || 'Votre hôte'}</p>
                <p className="text-xs text-primary-500">Identité vérifiée par notre équipe</p>
              </div>
            </div>
            <Field label="Message à l'hôte (facultatif)">
              <Textarea className="min-h-[90px]" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Heure d'arrivée, motif du séjour, qui vous accompagne…" />
            </Field>
            <div className="mt-4 space-y-3">
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4" checked={forSomeone} onChange={(e) => setForSomeone(e.target.checked)} />
                <span><HeartHandshake className="mr-1 inline h-4 w-4" />Je réserve pour un proche (depuis l'étranger, par exemple)</span>
              </label>
              {forSomeone && (
                <div className="grid gap-3 rounded-xl bg-primary-50 p-3 sm:grid-cols-2">
                  <Field label="Nom de la personne qui séjourne"><Input value={onBehalfName} onChange={(e) => setOnBehalfName(e.target.value)} /></Field>
                  <Field label="Son téléphone à Kinshasa">
                    <Input type="tel" inputMode="tel" value={onBehalfPhone} onChange={(e) => setOnBehalfPhone(e.target.value)} placeholder="+243 812 345 678" />
                  </Field>
                  {onBehalfPhone.trim() !== '' && !behalfPhoneOk && <p className="text-xs text-red-600 sm:col-span-2">Ce numéro n'est pas valide.</p>}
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
            {open === 'sejour' && error && <div className="mt-4"><ErrorBox>{error}</ErrorBox></div>}
            <div className="mt-5 flex justify-end">
              <Button onClick={sejourNext}>Suivant</Button>
            </div>
          </StepCard>

          <StepCard
            n={3}
            title="Moyen de paiement"
            state={open === 'paiement' ? 'open' : done.paiement ? 'done' : 'todo'}
            summary={`${CHANNELS[channel].label} (${CHANNELS[channel].detail})`}
            onEdit={() => setOpen('paiement')}
          >
            <div className="divide-y divide-nzoo-gray/60 rounded-xl border border-nzoo-gray">
              {(Object.keys(CHANNELS) as Channel[]).map((c) => {
                const Icon = CHANNELS[c].icon;
                return (
                  <label key={c} className="flex cursor-pointer items-center gap-3 p-4">
                    <Icon className="h-5 w-5 shrink-0 text-gold" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{CHANNELS[c].label}</span>
                      <span className="block text-sm text-primary-500">{CHANNELS[c].detail}</span>
                    </span>
                    <input type="radio" name="channel" className="h-5 w-5 accent-[#1F3896]" checked={channel === c} onChange={() => setChannel(c)} />
                  </label>
                );
              })}
            </div>
            <p className="mt-3 flex items-start gap-2 text-sm text-primary-600">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              Vous payez sur la page sécurisée de CinetPay. nzoo-immo ne voit jamais votre code mobile money ni votre carte.
            </p>
            <div className="mt-5 flex justify-end">
              <Button onClick={() => finish('paiement', 'verifier')}>Suivant</Button>
            </div>
          </StepCard>

          <StepCard n={4} title="Vérifier et payer" state={open === 'verifier' && allDone ? 'open' : 'todo'}>
            <ul className="space-y-2 text-sm text-primary-700">
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> Annulation {policy.label.toLowerCase()} : {policy.rule}</li>
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> Si l'hôte annule, vous êtes remboursé en entier et relogé par notre équipe.</li>
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> L'adresse exacte et le numéro de l'hôte s'affichent dès que le paiement est reçu.</li>
            </ul>
            <p className="mt-4 text-xs text-primary-500">
              Les dates sont gardées {settings.payment_hold_minutes} minutes le temps de payer. En confirmant, vous acceptez les règles du logement, nos{' '}
              <Link to="/conditions" className="underline" target="_blank">conditions</Link> et{' '}
              <Link to="/garanties" className="underline" target="_blank">nos garanties</Link>. Vos données sont traitées selon notre{' '}
              <Link to="/confidentialite" className="underline" target="_blank">politique de confidentialité</Link>.
            </p>
            {open === 'verifier' && error && <div className="mt-4"><ErrorBox>{error}</ErrorBox></div>}
            <Button variant="accent" className="mt-5 w-full py-3 text-base" loading={busy} disabled={!q || !!stayProblem || !user} onClick={confirmAndPay}>
              Confirmer et payer {q ? formatUsd(q.total_usd) : ''}
            </Button>
          </StepCard>
        </div>

        {/* Récapitulatif */}
        <aside className="order-1 lg:order-2">
          <div className="space-y-4 rounded-xl border border-nzoo-gray bg-surface p-5 lg:sticky lg:top-28">
            <div className="flex gap-4">
              {cover ? (
                <img src={photoUrl(cover.storage_path, 240)} alt="" className="h-24 w-24 shrink-0 rounded-lg object-cover" />
              ) : (
                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg bg-primary-50"><Home className="h-6 w-6 text-primary-300" /></div>
              )}
              <div className="min-w-0">
                <p className="font-heading font-semibold leading-snug">{title}</p>
                <p className="mt-0.5 text-sm text-primary-500">{PROPERTY_TYPES[listing.property_type]} · {listing.commune}</p>
                {stats && stats.review_count > 0 && (
                  <p className="mt-1 inline-flex items-center gap-1 text-sm">
                    <Star className="h-3.5 w-3.5 fill-gold text-gold" /> {stats.avg_rating.toFixed(1).replace('.', ',')}
                    <span className="text-primary-500">({stats.review_count})</span>
                  </p>
                )}
              </div>
            </div>

            <div className="border-t border-nzoo-gray/60 pt-4 text-sm">
              <p className="font-semibold">Annulation {policy.label.toLowerCase()}</p>
              <p className="mt-0.5 text-primary-600">{policy.rule}</p>
            </div>

            <div className="border-t border-nzoo-gray/60 pt-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">Dates</p>
                  <p className="text-primary-600">{checkIn && checkOut ? `${formatDay(checkIn)} → ${formatDay(checkOut)}` : 'À choisir'}</p>
                </div>
                <button type="button" onClick={() => setEditing(editing === 'dates' ? null : 'dates')} className="rounded-lg bg-primary-50 px-3 py-1.5 font-semibold hover:bg-primary-100">Modifier</button>
              </div>
              {editing === 'dates' && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Input type="date" min={todayIso()} value={newIn} onChange={(e) => setNewIn(e.target.value)} aria-label="Arrivée" />
                  <Input type="date" min={newIn || todayIso(1)} value={newOut} onChange={(e) => setNewOut(e.target.value)} aria-label="Départ" />
                  <Button className="col-span-2" variant="outline" onClick={applyDates}>Valider les dates</Button>
                </div>
              )}
            </div>

            <div className="border-t border-nzoo-gray/60 pt-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">Voyageurs</p>
                  <p className="text-primary-600">{plural(guests, 'voyageur', 'voyageurs')}</p>
                </div>
                <button type="button" onClick={() => setEditing(editing === 'voyageurs' ? null : 'voyageurs')} className="rounded-lg bg-primary-50 px-3 py-1.5 font-semibold hover:bg-primary-100">Modifier</button>
              </div>
              {editing === 'voyageurs' && (
                <div className="mt-3 flex gap-2">
                  <Input type="number" min={1} max={listing.max_guests} value={newGuests} onChange={(e) => setNewGuests(Math.min(listing.max_guests, Math.max(1, Number(e.target.value) || 1)))} aria-label="Voyageurs" />
                  <Button variant="outline" onClick={applyGuests}>Valider</Button>
                </div>
              )}
            </div>

            <div className="border-t border-nzoo-gray/60 pt-4 text-sm">
              <p className="mb-2 font-semibold">Détail du prix</p>
              {q ? (
                <div className="space-y-1.5">
                  <div className="flex justify-between"><span>{plural(q.nights, 'nuit', 'nuits')} × {formatUsd(q.price_per_night_usd)}</span><span>{formatUsd(q.subtotal_usd)}</span></div>
                  {q.discount_usd > 0 && <div className="flex justify-between text-emerald-700"><span>{q.discount_label}</span><span>-{formatUsd(q.discount_usd)}</span></div>}
                  {q.cleaning_fee_usd > 0 && <div className="flex justify-between"><span>Ménage</span><span>{formatUsd(q.cleaning_fee_usd)}</span></div>}
                  {q.service_fee_usd > 0 && <div className="flex justify-between"><span>Frais de service</span><span>{formatUsd(q.service_fee_usd)}</span></div>}
                  <div className="flex items-baseline justify-between border-t border-nzoo-gray/60 pt-2 text-base font-bold">
                    <span>Total</span>
                    <Money usd={q.total_usd} />
                  </div>
                  <p className="text-xs text-primary-500">C'est le montant exact du paiement, rien ne s'ajoute ensuite.</p>
                </div>
              ) : (
                <p className="text-primary-500">{stayProblem || 'Calcul du prix…'}</p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
