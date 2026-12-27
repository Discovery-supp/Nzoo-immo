import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Eye, Home, LifeBuoy, Wallet, Undo2, UserCheck, Settings } from 'lucide-react';
import RealityCard from '../../components/RealityCard';
import HostsTab from './HostsTab';
import { Badge, Button, EmptyState, ErrorBox, Field, Input, PageTitle, Spinner, Textarea } from '../../components/ui';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import {
  adminConfirmPayoutNumber,
  adminBookings,
  adminConfirmPaid,
  adminIncidents,
  adminListings,
  adminMarkPayout,
  adminMarkRefunded,
  adminPayouts,
  adminProfiles,
  adminProfilesByIds,
  adminRefunds,
  adminReviewListing,
  adminSetIdentityVerified,
  adminUpdateIncident,
  saveSettings,
} from '../../lib/api';
import { BOOKING_STATUS, INCIDENT_KINDS, LISTING_STATUS, payoutLabel } from '../../lib/constants';
import { formatDateTime, formatDay, formatUsd } from '../../lib/format';
import { errorMessage, photoUrl } from '../../lib/supabase';
import type { AppSettings, Booking, Incident, Listing, ListingStatus, Profile } from '../../lib/types';

// ------------------------------------------------------------ Logements

function ReviewCard({ listing, onDone }: { listing: Listing; onDone: () => void }) {
  const toast = useToast();
  const [notes, setNotes] = useState(listing.verification_notes);
  const [ownership, setOwnership] = useState(listing.ownership_checked);
  const [teamPhotos, setTeamPhotos] = useState(listing.photos_by_team);
  const [busy, setBusy] = useState<ListingStatus | null>(null);
  const [open, setOpen] = useState(false);

  async function decide(status: ListingStatus) {
    if (status !== 'publie' && !notes.trim()) {
      toast('Expliquez à l\'hôte pourquoi, dans la note.', 'error');
      return;
    }
    if (status === 'publie' && !ownership) {
      toast('Cochez le contrôle du titre de propriété ou du mandat avant de publier.', 'error');
      return;
    }
    setBusy(status);
    try {
      await adminReviewListing(listing.id, status, notes.trim(), ownership, teamPhotos);
      toast(status === 'publie' ? 'Logement publié.' : 'Décision enregistrée.');
      onDone();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  }

  const s = LISTING_STATUS[listing.status];
  return (
    <div className="rounded-2xl bg-surface p-4 shadow-soft">
      <div className="flex gap-4">
        <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-primary-50">
          {listing.listing_photos?.[0] ? (
            <img src={photoUrl(listing.listing_photos[0].storage_path, 320)} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-primary-300"><Home className="h-6 w-6" /></div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{listing.title}</p>
            <Badge tone={s.tone}>{s.label}</Badge>
          </div>
          <p className="text-sm text-primary-600">
            {listing.commune}{listing.quartier ? `, ${listing.quartier}` : ''} · {formatUsd(listing.price_per_night_usd)} / nuit · {listing.listing_photos?.length ?? 0} photo(s)
          </p>
          <p className="text-xs text-primary-500">
            Mis à jour le {formatDateTime(listing.updated_at)}
            {listing.verified_at ? ` · dernière visite le ${formatDateTime(listing.verified_at)}` : ''}
          </p>
          <div className="mt-2 flex gap-4 text-sm">
            <button onClick={() => setOpen(!open)} className="font-semibold underline">{open ? 'Masquer' : 'Détail de la visite'}</button>
            <Link to={`/logements/${listing.id}`} className="inline-flex items-center gap-1 text-primary-600 underline"><Eye className="h-3.5 w-3.5" /> Aperçu</Link>
          </div>
        </div>
      </div>
      {open && (
        <div className="mt-4 space-y-3">
          <RealityCard listing={listing} />
          <div className="space-y-2 rounded-xl bg-primary-50 p-3 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={ownership} onChange={(e) => setOwnership(e.target.checked)} /> Titre de propriété ou mandat de gestion vu et vérifié</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={teamPhotos} onChange={(e) => setTeamPhotos(e.target.checked)} /> Photos prises par notre agent pendant la visite</label>
            <p className="text-xs text-primary-500">Pendant la visite, l'agent mesure aussi le débit Wi-Fi et contrôle les heures de groupe déclarées.</p>
          </div>
          <Textarea className="min-h-[70px]" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ce que l'agent a constaté sur place, ou ce que l'hôte doit corriger" />
          <div className="flex flex-wrap gap-2">
            <Button variant="accent" loading={busy === 'publie'} onClick={() => decide('publie')}>
              {listing.status === 'publie' ? 'Nouvelle visite faite : mettre à jour' : 'Visite faite : publier'}
            </Button>
            <Button variant="outline" loading={busy === 'refuse'} onClick={() => decide('refuse')}>Refuser</Button>
            {listing.status === 'publie' && <Button variant="danger" loading={busy === 'suspendu'} onClick={() => decide('suspendu')}>Suspendre</Button>}
          </div>
        </div>
      )}
    </div>
  );
}

function ListingsTab() {
  const [filter, setFilter] = useState<ListingStatus | 'tous'>('en_attente');
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setListings(null);
    adminListings(filter).then(setListings).catch((e) => setError(errorMessage(e)));
  }, [filter]);
  useEffect(load, [load]);

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {(['en_attente', 'publie', 'refuse', 'suspendu', 'brouillon', 'tous'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 ${filter === f ? 'bg-primary-100 font-semibold' : 'bg-surface'}`}>
            {f === 'tous' ? 'Tous' : LISTING_STATUS[f].label}
          </button>
        ))}
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      {listings === null ? (
        <Spinner />
      ) : listings.length === 0 ? (
        <EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title="Rien à traiter ici" />
      ) : (
        <div className="space-y-3">{listings.map((l) => <ReviewCard key={l.id} listing={l} onDone={load} />)}</div>
      )}
    </>
  );
}

// ------------------------------------------------------------ Réservations

function BookingsTab() {
  const toast = useToast();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setBookings(null);
    adminBookings().then(setBookings).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  async function markPaid(b: Booking) {
    if (!confirm(`Confirmer que ${formatUsd(b.total_usd)} ont bien été reçus pour cette réservation ?`)) return;
    try {
      await adminConfirmPaid(b.id);
      toast('Réservation confirmée.');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (bookings === null) return <Spinner />;
  if (bookings.length === 0) return <EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title="Aucune réservation" />;
  return (
    <div className="overflow-x-auto rounded-2xl bg-surface shadow-soft">
      <table className="w-full text-left text-sm">
        <thead className="bg-primary-50 text-xs uppercase text-primary-600">
          <tr>
            <th className="px-4 py-3">Logement</th>
            <th className="px-4 py-3">Dates</th>
            <th className="px-4 py-3">Total</th>
            <th className="px-4 py-3">Statut</th>
            <th className="px-4 py-3"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-nzoo-gray/60">
          {bookings.map((b) => (
            <tr key={b.id}>
              <td className="px-4 py-3">
                <Link to={`/reservations/${b.id}`} className="font-medium underline">{b.listing?.title ?? '—'}</Link>
                <div className="text-xs text-primary-500">
                  {b.guest_phone}
                  {b.wants_airport_pickup ? ' · transfert N\'djili demandé' : ''}
                  {b.on_behalf_name ? ` · pour ${b.on_behalf_name}` : ''}
                </div>
              </td>
              <td className="px-4 py-3">{formatDay(b.check_in)} → {formatDay(b.check_out)}</td>
              <td className="px-4 py-3">{formatUsd(b.total_usd)}</td>
              <td className="px-4 py-3"><Badge tone={BOOKING_STATUS[b.status].tone}>{BOOKING_STATUS[b.status].label}</Badge></td>
              <td className="px-4 py-3 text-right">
                {b.status === 'en_attente_paiement' && (
                  <Button variant="outline" className="px-3 py-1.5 text-xs" onClick={() => markPaid(b)}>Paiement reçu</Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ------------------------------------------------------------ Incidents

function IncidentRow({ incident, onDone }: { incident: Incident & { booking?: Booking }; onDone: () => void }) {
  const toast = useToast();
  const [resolution, setResolution] = useState(incident.resolution);
  const [busy, setBusy] = useState(false);
  async function update(status: Incident['status']) {
    setBusy(true);
    try {
      await adminUpdateIncident(incident.id, status, resolution.trim());
      toast('Incident mis à jour.');
      onDone();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={`rounded-2xl bg-surface p-4 shadow-soft ${incident.within_guarantee && incident.status !== 'resolu' ? 'border-l-4 border-red-400' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{INCIDENT_KINDS[incident.kind]}</p>
        <span className="text-xs text-primary-500">{formatDateTime(incident.created_at)}</span>
      </div>
      {incident.within_guarantee && <p className="text-xs font-semibold text-red-700">Garantie de relogement ou de remboursement</p>}
      {incident.booking && (
        <Link to={`/reservations/${incident.booking.id}`} className="text-sm underline">
          {incident.booking.listing?.title} · {formatDay(incident.booking.check_in)} → {formatDay(incident.booking.check_out)} · {incident.booking.guest_phone}
        </Link>
      )}
      <p className="mt-2 whitespace-pre-line text-sm text-primary-700">{incident.description}</p>
      <Textarea className="mt-2 min-h-[60px]" value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="Réponse visible par le voyageur et l'hôte (relogement, remboursement, intervention…)" />
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="outline" loading={busy} onClick={() => update('en_cours')}>Pris en charge</Button>
        <Button variant="accent" loading={busy} disabled={!resolution.trim()} onClick={() => update('resolu')}>Réglé</Button>
      </div>
    </div>
  );
}

function IncidentsTab() {
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [rows, setRows] = useState<Array<Incident & { booking?: Booking }> | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setRows(null);
    adminIncidents(onlyOpen).then(setRows).catch((e) => setError(errorMessage(e)));
  }, [onlyOpen]);
  useEffect(load, [load]);
  return (
    <>
      <label className="mb-4 inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} /> Seulement ceux à régler</label>
      {error && <ErrorBox>{error}</ErrorBox>}
      {rows === null ? <Spinner /> : rows.length === 0 ? (
        <EmptyState icon={<LifeBuoy className="h-5 w-5" />} title="Aucun incident" />
      ) : (
        <div className="space-y-3">{rows.map((i) => <IncidentRow key={i.id} incident={i} onDone={load} />)}</div>
      )}
    </>
  );
}

// ------------------------------------------------------------ Versements et remboursements

function MoneyTab() {
  const toast = useToast();
  const { settings } = useSettings();
  const [payouts, setPayouts] = useState<Booking[] | null>(null);
  const [refunds, setRefunds] = useState<Booking[] | null>(null);
  const [hosts, setHosts] = useState<Record<string, Profile>>({});
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [p, r] = await Promise.all([adminPayouts(), adminRefunds()]);
      setPayouts(p);
      setRefunds(r);
      const ids = Array.from(new Set(p.map((b) => b.listing?.host_id).filter(Boolean) as string[]));
      setHosts(await adminProfilesByIds(ids));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const dueAt = (b: Booking) => {
    const start = b.arrived_at ? Date.parse(b.arrived_at) : Date.parse(`${b.check_in}T14:00:00+01:00`);
    return start + settings.payout_delay_hours * 3_600_000;
  };

  async function confirmNumber(hostId: string) {
    try {
      await adminConfirmPayoutNumber(hostId);
      toast('Moyen de versement confirmé.');
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function payout(b: Booking) {
    const ref = (refs[b.id] ?? '').trim();
    if (!ref) {
      toast('Indiquez la référence de la transaction mobile money.', 'error');
      return;
    }
    try {
      await adminMarkPayout(b.id, ref);
      toast('Versement enregistré.');
      void load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  async function refunded(b: Booking) {
    if (!confirm(`Confirmer que ${formatUsd(b.refund_usd)} ont été remboursés au voyageur ?`)) return;
    try {
      await adminMarkRefunded(b.id);
      toast('Remboursement enregistré.');
      void load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (payouts === null || refunds === null) return <Spinner />;
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-1 font-heading text-lg font-bold">Remboursements à faire</h2>
        <p className="mb-3 text-sm text-primary-500">Annulations par l'hôte, par l'équipe ou par le voyageur dans le délai de sa politique.</p>
        {refunds.length === 0 ? <p className="text-sm text-primary-500">Rien à rembourser.</p> : (
          <ul className="divide-y divide-nzoo-gray/60 rounded-2xl bg-surface shadow-soft">
            {refunds.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <Link to={`/reservations/${b.id}`} className="font-medium underline">{b.listing?.title}</Link>
                  <p className="text-xs text-primary-500">{b.guest_phone} · annulée le {b.cancelled_at ? formatDateTime(b.cancelled_at) : ''}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold">{formatUsd(b.refund_usd)}</span>
                  <Button variant="outline" className="px-3 py-1.5 text-xs" onClick={() => refunded(b)}><Undo2 className="h-3.5 w-3.5" /> Remboursé</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="mb-1 font-heading text-lg font-bold">Versements aux hôtes</h2>
        <p className="mb-3 text-sm text-primary-500">
          À verser {settings.payout_delay_hours} h après l'arrivée du voyageur, si aucun incident n'est ouvert sur le séjour.
        </p>
        {payouts.length === 0 ? <p className="text-sm text-primary-500">Aucun versement en attente.</p> : (
          <ul className="divide-y divide-nzoo-gray/60 rounded-2xl bg-surface shadow-soft">
            {payouts.map((b) => {
              const host = b.listing?.host_id ? hosts[b.listing.host_id] : undefined;
              const ready = Date.now() >= dueAt(b);
              return (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div>
                    <Link to={`/reservations/${b.id}`} className="font-medium underline">{b.listing?.title}</Link>
                    <p className="text-xs text-primary-500">
                      {host?.full_name ?? 'Hôte'} · {payoutLabel(host)}
                    </p>
                    {host?.payout_check_needed && (
                      <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900">
                        En pause : moyen de versement changé{host.payout_changed_at ? ` le ${formatDateTime(host.payout_changed_at)}` : ''} (ancien : {host.payout_previous || 'inconnu'}).
                        Appelez l'hôte sur son ancien numéro ou son téléphone connu avant de confirmer.{' '}
                        <button type="button" className="font-semibold underline" onClick={() => confirmNumber(host.id)}>Nouveau moyen vérifié</button>
                      </p>
                    )}
                    <p className={`text-xs ${ready ? 'text-emerald-700' : 'text-primary-500'}`}>
                      {ready ? 'À verser maintenant' : `À verser à partir du ${formatDateTime(new Date(dueAt(b)).toISOString())}`}
                      {b.arrived_at ? '' : ' (arrivée non confirmée par le voyageur)'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{formatUsd(b.host_payout_usd)}</span>
                    <Input className="w-36 py-1.5 text-xs" placeholder="Réf. transaction" value={refs[b.id] ?? ''} onChange={(e) => setRefs({ ...refs, [b.id]: e.target.value })} />
                    <Button variant="outline" className="px-3 py-1.5 text-xs" disabled={!!host?.payout_check_needed} onClick={() => payout(b)}><Wallet className="h-3.5 w-3.5" /> Versé</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

// ------------------------------------------------------------ Voyageurs

function PeopleTab() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<Profile[] | null>(null);
  const load = useCallback(() => {
    adminProfiles(search).then(setRows).catch(() => setRows([]));
  }, [search]);
  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  async function toggle(p: Profile) {
    try {
      await adminSetIdentityVerified(p.id, !p.id_verified_at);
      toast(p.id_verified_at ? 'Vérification retirée.' : 'Identité marquée comme vérifiée.');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  return (
    <>
      <p className="mb-3 text-sm text-primary-500">
        Vérifiez la pièce d'identité en personne ou par appel vidéo, puis marquez le compte. Ne gardez aucune copie du document dans l'application.
      </p>
      <Input className="mb-4 max-w-sm" placeholder="Nom ou téléphone" value={search} onChange={(e) => setSearch(e.target.value)} />
      {rows === null ? <Spinner /> : (
        <ul className="divide-y divide-nzoo-gray/60 rounded-2xl bg-surface shadow-soft">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div>
                <p className="font-medium">{p.full_name || 'Sans nom'} <span className="text-xs text-primary-500">· {p.role}</span></p>
                <p className="text-xs text-primary-500">{p.phone || 'pas de téléphone'} · inscrit le {formatDateTime(p.created_at)}</p>
              </div>
              <Button variant={p.id_verified_at ? 'ghost' : 'outline'} className="px-3 py-1.5 text-xs" onClick={() => toggle(p)}>
                <UserCheck className="h-3.5 w-3.5" /> {p.id_verified_at ? 'Vérifié · retirer' : 'Marquer vérifié'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ------------------------------------------------------------ Réglages

function SettingsTab() {
  const toast = useToast();
  const { settings, reload } = useSettings();
  const [form, setForm] = useState<AppSettings>(settings);
  const [busy, setBusy] = useState(false);
  useEffect(() => setForm(settings), [settings]);
  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => setForm((f) => ({ ...f, [k]: v }));
  const num = (v: string) => (v === '' ? null : Number(v));

  async function save() {
    setBusy(true);
    try {
      await saveSettings({
        host_fee_rate: form.host_fee_rate,
        service_fee_rate: form.service_fee_rate,
        usd_to_cdf_rate: form.usd_to_cdf_rate,
        support_whatsapp: form.support_whatsapp.replace(/\D/g, ''),
        support_hours: form.support_hours,
        support_reply_minutes: form.support_reply_minutes,
        issue_window_hours: form.issue_window_hours,
        payout_delay_hours: form.payout_delay_hours,
        airport_pickup_price_usd: form.airport_pickup_price_usd,
      });
      await reload();
      toast('Réglages enregistrés.');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl bg-surface p-6 shadow-soft">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Commission sur l'hôte (%)" hint="Prise sur les nuits, jamais sur le ménage">
          <Input type="number" min={0} max={30} step="0.5" value={Math.round(form.host_fee_rate * 1000) / 10} onChange={(e) => set('host_fee_rate', Number(e.target.value) / 100)} />
        </Field>
        <Field label="Frais ajoutés au voyageur (%)" hint="0 recommandé : le prix affiché est le prix payé">
          <Input type="number" min={0} max={30} step="0.5" value={Math.round(form.service_fee_rate * 1000) / 10} onChange={(e) => set('service_fee_rate', Number(e.target.value) / 100)} />
        </Field>
        <Field label="Taux du jour : 1 USD en francs congolais" hint="Affiche les prix en FC et sert au paiement en CDF">
          <Input type="number" min={0} step="1" value={form.usd_to_cdf_rate ?? ''} onChange={(e) => set('usd_to_cdf_rate', num(e.target.value))} placeholder="Non réglé" />
        </Field>
        <Field label="Numéro WhatsApp du support" hint="Format international, chiffres seulement, ex. 243…">
          <Input value={form.support_whatsapp} onChange={(e) => set('support_whatsapp', e.target.value)} placeholder="243…" />
        </Field>
        <Field label="Horaires du support"><Input value={form.support_hours} onChange={(e) => set('support_hours', e.target.value)} /></Field>
        <Field label="Délai de réponse annoncé (minutes)">
          <Input type="number" min={5} max={1440} value={form.support_reply_minutes} onChange={(e) => set('support_reply_minutes', Number(e.target.value))} />
        </Field>
        <Field label="Délai pour signaler un logement non conforme (heures)">
          <Input type="number" min={1} max={48} value={form.issue_window_hours} onChange={(e) => set('issue_window_hours', Number(e.target.value))} />
        </Field>
        <Field label="Versement à l'hôte après l'arrivée (heures)">
          <Input type="number" min={0} max={240} value={form.payout_delay_hours} onChange={(e) => set('payout_delay_hours', Number(e.target.value))} />
        </Field>
        <Field label="Prix du transfert depuis N'djili (USD)" hint="Laissez vide pour un prix donné sur WhatsApp">
          <Input type="number" min={0} value={form.airport_pickup_price_usd ?? ''} onChange={(e) => set('airport_pickup_price_usd', num(e.target.value))} />
        </Field>
      </div>
      <Button loading={busy} onClick={save}><Settings className="h-4 w-4" /> Enregistrer les réglages</Button>
    </div>
  );
}

// ------------------------------------------------------------ Page

const TABS = [
  { key: 'verif', label: 'Logements' },
  { key: 'resas', label: 'Réservations' },
  { key: 'incidents', label: 'Incidents' },
  { key: 'argent', label: 'Versements et remboursements' },
  { key: 'hotes', label: 'Hôtes' },
  { key: 'gens', label: 'Identités' },
  { key: 'reglages', label: 'Réglages' },
] as const;

export default function AdminPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('verif');
  const tabClass = (active: boolean) =>
    `rounded-xl px-4 py-2 text-sm font-semibold ${active ? 'bg-nzoo-dark text-night' : 'bg-surface text-nzoo-dark shadow-soft'}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <PageTitle title="Équipe nzoo-immo" subtitle="Visites, réservations, incidents, versements et réglages" />
      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.key} className={tabClass(tab === t.key)} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </div>
      {tab === 'verif' && <ListingsTab />}
      {tab === 'resas' && <BookingsTab />}
      {tab === 'incidents' && <IncidentsTab />}
      {tab === 'argent' && <MoneyTab />}
      {tab === 'hotes' && <HostsTab />}
      {tab === 'gens' && <PeopleTab />}
      {tab === 'reglages' && <SettingsTab />}
    </div>
  );
}
