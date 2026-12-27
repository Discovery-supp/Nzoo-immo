import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Trash2, ImagePlus, Lock, CalendarX, Copy, RefreshCw } from 'lucide-react';
import { Badge, Button, ErrorBox, Field, Input, PageTitle, Select, Spinner, Textarea } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  blockedDays,
  calendarExportUrl,
  deleteListing,
  getCalendarSync,
  saveCalendarUrl,
  syncCalendar,
  getListing,
  getPrivateInfo,
  removePhoto,
  saveListing,
  savePrivateInfo,
  setBlockedDay,
  uploadPhoto,
} from '../../lib/api';
import { AMENITIES, CANCELLATION_POLICIES, COMMUNES, LISTING_STATUS, PROPERTY_TYPES, RAINY_ACCESS, SECURITY_FEATURES, WATER_SOURCES } from '../../lib/constants';
import { formatDay, todayIso } from '../../lib/format';
import { errorMessage, photoUrl } from '../../lib/supabase';
import type { CancellationPolicy, Listing, ListingDraft, ListingPhoto, ListingPrivateInfo, PropertyType, RainyAccess, WaterSource } from '../../lib/types';

const EMPTY: ListingDraft = {
  title: '',
  description: '',
  property_type: 'appartement',
  commune: 'Gombe',
  quartier: '',
  landmark: '',
  bedrooms: 1,
  beds: 1,
  bathrooms: 1,
  max_guests: 2,
  price_per_night_usd: 40,
  cleaning_fee_usd: 0,
  min_nights: 1,
  amenities: [],
  house_rules: '',
  snel_hours_per_day: null,
  has_generator: false,
  has_solar: false,
  water_source: null,
  has_water_tank: false,
  has_wifi: false,
  wifi_mbps: null,
  has_hot_water: false,
  generator_hours_per_day: null,
  generator_fuel_included: false,
  security_features: [],
  rainy_season_access: null,
  weekly_discount_pct: 0,
  monthly_discount_pct: 0,
  cancellation_policy: 'moderee',
};

function numOrNull(v: string, max: number): number | null {
  return v === '' ? null : Math.min(max, Math.max(0, Number(v)));
}

/** Ne garde que les champs modifiables par l'hôte. */
function toDraft(l: Listing): ListingDraft {
  const draft = { ...EMPTY };
  for (const key of Object.keys(EMPTY) as (keyof ListingDraft)[]) {
    (draft as Record<string, unknown>)[key] = l[key];
  }
  return draft;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface p-6 shadow-soft">
      <h2 className="font-heading text-lg font-bold">{title}</h2>
      {hint && <p className="mb-4 mt-1 text-sm text-primary-500">{hint}</p>}
      <div className={hint ? '' : 'mt-4'}>{children}</div>
    </section>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[#E3A43A]" />
      {label}
    </label>
  );
}

function toggleIn(list: string[], key: string, on: boolean): string[] {
  return on ? Array.from(new Set([...list, key])) : list.filter((k) => k !== key);
}

export default function ListingEditor() {
  const { id } = useParams();
  const isNew = !id || id === 'nouveau';
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [listing, setListing] = useState<Listing | null>(null);
  const [draft, setDraft] = useState<ListingDraft>(EMPTY);
  const [priv, setPriv] = useState<ListingPrivateInfo>({ listing_id: '', address: '', access_instructions: '', host_phone: '' });
  const [photos, setPhotos] = useState<ListingPhoto[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [newBlock, setNewBlock] = useState('');
  const [icalUrl, setIcalUrl] = useState('');
  const [icalResult, setIcalResult] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState<'draft' | 'submit' | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isNew || !id) return;
    (async () => {
      try {
        const l = await getListing(id);
        if (!l) {
          setError('Logement introuvable');
          return;
        }
        setListing(l);
        setDraft(toDraft(l));
        setPhotos(l.listing_photos ?? []);
        const p = await getPrivateInfo(id);
        setPriv(p ?? { listing_id: id, address: '', access_instructions: '', host_phone: '' });
        setBlocked(await blockedDays(id));
        const cal = await getCalendarSync(id).catch(() => null);
        if (cal) {
          setIcalUrl(cal.import_url);
          setIcalResult(cal.last_synced_at ? `${cal.last_result} (${new Date(cal.last_synced_at).toLocaleString('fr-FR')})` : '');
        }
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isNew]);

  const set = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  function validate(submit: boolean): string | null {
    if (draft.title.trim().length < 5) return 'Donnez un titre d\'au moins 5 caractères.';
    if (draft.price_per_night_usd < 5) return 'Le prix par nuit doit être d\'au moins 5 $.';
    if (submit) {
      if (draft.description.trim().length < 40) return 'Décrivez le logement en quelques phrases (40 caractères au moins).';
      if (draft.snel_hours_per_day === null) return 'Indiquez les heures de courant SNEL par jour.';
      if (!draft.water_source) return 'Indiquez la source d\'eau.';
      if (photos.length < 3) return 'Ajoutez au moins 3 photos avant de demander la visite.';
      if (!priv.address.trim()) return 'Ajoutez l\'adresse exacte (elle reste cachée jusqu\'au paiement).';
    }
    return null;
  }

  async function runSync() {
    if (!listing) return;
    setSyncing(true);
    try {
      await saveCalendarUrl(listing.id, icalUrl);
      const result = await syncCalendar(listing.id);
      setIcalResult(result);
      setBlocked(await blockedDays(listing.id));
      toast('Calendrier synchronisé.');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSyncing(false);
    }
  }

  async function save(submit: boolean) {
    const problem = validate(submit);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(submit ? 'submit' : 'draft');
    setError('');
    try {
      const saved = await saveListing(isNew ? null : id!, draft, submit);
      if (priv.address || priv.access_instructions || priv.host_phone || !isNew) {
        await savePrivateInfo({ ...priv, listing_id: saved.id });
      }
      setListing(saved);
      toast(submit ? 'Demande envoyée : notre équipe vous contacte pour la visite.' : 'Brouillon enregistré.');
      if (isNew) navigate(`/hote/logements/${saved.id}`, { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(null);
    }
  }

  async function addPhotos(files: FileList | null) {
    if (!files || !user || !listing) return;
    setUploading(true);
    try {
      let pos = photos.length;
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        if (file.size > 8 * 1024 * 1024) {
          toast(`${file.name} dépasse 8 Mo, il n'a pas été ajouté.`, 'error');
          continue;
        }
        const photo = await uploadPhoto(user.id, listing.id, file, pos++);
        setPhotos((list) => [...list, photo]);
      }
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setUploading(false);
    }
  }

  async function dropPhoto(p: ListingPhoto) {
    try {
      await removePhoto(p);
      setPhotos((list) => list.filter((x) => x.id !== p.id));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  async function toggleBlock(day: string, on: boolean) {
    if (!listing) return;
    try {
      await setBlockedDay(listing.id, day, on);
      setBlocked((list) => (on ? Array.from(new Set([...list, day])).sort() : list.filter((d) => d !== day)));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  async function remove() {
    if (!listing || !confirm('Supprimer ce logement ? Cette action est définitive.')) return;
    try {
      await deleteListing(listing.id);
      toast('Logement supprimé.');
      navigate('/hote');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  if (loading) return <Spinner />;

  const status = listing ? LISTING_STATUS[listing.status] : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link to="/hote" className="text-sm text-primary-500 hover:underline">← Espace hôte</Link>
      <PageTitle
        title={isNew ? 'Nouveau logement' : 'Modifier le logement'}
        subtitle="Les champs « réalité sur place » seront vérifiés par notre agent pendant sa visite."
        action={status && <Badge tone={status.tone}>{status.label}</Badge>}
      />

      {listing?.status === 'publie' && (
        <p className="mb-4 rounded-xl bg-primary-50 px-4 py-3 text-sm text-primary-700">
          Si vous changez la commune, le quartier ou la réalité sur place, le logement repassera en vérification.
        </p>
      )}
      {listing?.verification_notes && listing.status !== 'publie' && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Note de l'équipe : {listing.verification_notes}</p>
      )}

      <div className="space-y-6">
        <Section title="Le logement">
          <div className="grid gap-4">
            <Field label="Titre"><Input value={draft.title} maxLength={120} onChange={(e) => set('title', e.target.value)} placeholder="Appartement 2 chambres avec groupe, Gombe" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Type">
                <Select value={draft.property_type} onChange={(e) => set('property_type', e.target.value as PropertyType)}>
                  {Object.entries(PROPERTY_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
              <Field label="Voyageurs au plus"><Input type="number" min={1} max={40} value={draft.max_guests} onChange={(e) => set('max_guests', Number(e.target.value))} /></Field>
              <Field label="Chambres"><Input type="number" min={0} max={20} value={draft.bedrooms} onChange={(e) => set('bedrooms', Number(e.target.value))} /></Field>
              <Field label="Lits"><Input type="number" min={1} max={40} value={draft.beds} onChange={(e) => set('beds', Number(e.target.value))} /></Field>
              <Field label="Salles d'eau"><Input type="number" min={0} max={20} value={draft.bathrooms} onChange={(e) => set('bathrooms', Number(e.target.value))} /></Field>
            </div>
            <Field label="Description"><Textarea value={draft.description} onChange={(e) => set('description', e.target.value)} placeholder="Ce qui rend le logement agréable, l'ambiance du quartier, ce qui est à proximité…" /></Field>
          </div>
        </Section>

        <Section title="Emplacement" hint="La commune et le quartier sont affichés. L'adresse exacte reste privée.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Commune">
              <Select value={draft.commune} onChange={(e) => set('commune', e.target.value)}>
                {COMMUNES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Quartier"><Input value={draft.quartier} onChange={(e) => set('quartier', e.target.value)} placeholder="Ex. Socimat" /></Field>
            <div className="sm:col-span-2">
              <Field label="Repère connu" hint="Ex. « près du rond-point Victoire »"><Input value={draft.landmark} onChange={(e) => set('landmark', e.target.value)} /></Field>
            </div>
          </div>
        </Section>

        <Section title="Prix">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Prix par nuit (USD)"><Input type="number" min={5} step="1" value={draft.price_per_night_usd} onChange={(e) => set('price_per_night_usd', Number(e.target.value))} /></Field>
            <Field label="Frais de ménage (USD)"><Input type="number" min={0} step="1" value={draft.cleaning_fee_usd} onChange={(e) => set('cleaning_fee_usd', Number(e.target.value))} /></Field>
            <Field label="Nuits au minimum"><Input type="number" min={1} max={90} value={draft.min_nights} onChange={(e) => set('min_nights', Number(e.target.value))} /></Field>
            <Field label="Réduction dès 7 nuits (%)"><Input type="number" min={0} max={50} value={draft.weekly_discount_pct} onChange={(e) => set('weekly_discount_pct', Math.min(50, Math.max(0, Number(e.target.value))))} /></Field>
            <Field label="Réduction dès 28 nuits (%)" hint="Attire les missions et les ONG"><Input type="number" min={0} max={60} value={draft.monthly_discount_pct} onChange={(e) => set('monthly_discount_pct', Math.min(60, Math.max(0, Number(e.target.value))))} /></Field>
            <Field label="Politique d'annulation">
              <Select value={draft.cancellation_policy} onChange={(e) => set('cancellation_policy', e.target.value as CancellationPolicy)}>
                {Object.entries(CANCELLATION_POLICIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </Select>
            </Field>
          </div>
          <p className="mt-3 text-xs text-primary-500">
            {CANCELLATION_POLICIES[draft.cancellation_policy].rule} Les voyageurs voient le prix final, ménage compris, sans frais ajoutés.
            nzoo-immo retient sa commission sur les nuits seulement : le ménage vous revient en entier.
          </p>
        </Section>

        <Section title="La réalité sur place" hint="Soyez précis : notre agent vérifie ces points, et les voyageurs les voient avant de réserver.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Courant SNEL, heures par jour en moyenne">
              <Input type="number" min={0} max={24} value={draft.snel_hours_per_day ?? ''} onChange={(e) => set('snel_hours_per_day', e.target.value === '' ? null : Math.min(24, Math.max(0, Number(e.target.value))))} />
            </Field>
            <Field label="Source d'eau">
              <Select value={draft.water_source ?? ''} onChange={(e) => set('water_source', (e.target.value || null) as WaterSource | null)}>
                <option value="">Choisir…</option>
                {Object.entries(WATER_SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Accès en saison des pluies">
              <Select value={draft.rainy_season_access ?? ''} onChange={(e) => set('rainy_season_access', (e.target.value || null) as RainyAccess | null)}>
                <option value="">Choisir…</option>
                {Object.entries(RAINY_ACCESS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <div className="space-y-2 pt-6">
              <Toggle checked={draft.has_generator} onChange={(v) => set('has_generator', v)} label="Groupe électrogène" />
              <Toggle checked={draft.has_solar} onChange={(v) => set('has_solar', v)} label="Panneaux solaires" />
              <Toggle checked={draft.has_water_tank} onChange={(v) => set('has_water_tank', v)} label="Réservoir d'eau" />
              <Toggle checked={draft.has_hot_water} onChange={(v) => set('has_hot_water', v)} label="Eau chaude" />
              <Toggle checked={draft.has_wifi} onChange={(v) => set('has_wifi', v)} label="Wi-Fi" />
            </div>
            {draft.has_generator && (
              <>
                <Field label="Groupe : heures de marche par jour">
                  <Input type="number" min={0} max={24} value={draft.generator_hours_per_day ?? ''} onChange={(e) => set('generator_hours_per_day', numOrNull(e.target.value, 24))} />
                </Field>
                <div className="pt-6">
                  <Toggle checked={draft.generator_fuel_included} onChange={(v) => set('generator_fuel_included', v)} label="Carburant du groupe compris dans le prix" />
                </div>
              </>
            )}
            {draft.has_wifi && (
              <Field label="Débit Wi-Fi (Mb/s)" hint="Faites un test de vitesse sur place. Notre agent le mesure aussi.">
                <Input type="number" min={0} max={2000} value={draft.wifi_mbps ?? ''} onChange={(e) => set('wifi_mbps', numOrNull(e.target.value, 2000))} />
              </Field>
            )}
          </div>
          <p className="mb-2 mt-5 text-sm font-medium">Sécurité</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(SECURITY_FEATURES).map(([k, v]) => (
              <Toggle key={k} checked={draft.security_features.includes(k)} onChange={(on) => set('security_features', toggleIn(draft.security_features, k, on))} label={v} />
            ))}
          </div>
        </Section>

        <Section title="Équipements">
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(AMENITIES).map(([k, v]) => (
              <Toggle key={k} checked={draft.amenities.includes(k)} onChange={(on) => set('amenities', toggleIn(draft.amenities, k, on))} label={v} />
            ))}
          </div>
          <div className="mt-4">
            <Field label="Règles de la maison"><Textarea className="min-h-[80px]" value={draft.house_rules} onChange={(e) => set('house_rules', e.target.value)} placeholder="Arrivée après 14 h, pas de fête…" /></Field>
          </div>
        </Section>

        <Section title="Infos privées" hint="Visibles seulement par vous, notre équipe, et le voyageur une fois son paiement confirmé.">
          <div className="grid gap-4">
            <Field label="Adresse exacte"><Input value={priv.address} onChange={(e) => setPriv({ ...priv, address: e.target.value })} placeholder="N°, avenue, quartier" /></Field>
            <Field label="Téléphone pour l'arrivée"><Input type="tel" value={priv.host_phone} onChange={(e) => setPriv({ ...priv, host_phone: e.target.value })} placeholder="+243 …" /></Field>
            <Field label="Consignes d'arrivée"><Textarea className="min-h-[80px]" value={priv.access_instructions} onChange={(e) => setPriv({ ...priv, access_instructions: e.target.value })} placeholder="Où récupérer les clés, qui appeler…" /></Field>
          </div>
          <p className="mt-3 flex items-center gap-2 text-xs text-primary-500"><Lock className="h-3.5 w-3.5" /> Jamais affiché publiquement.</p>
        </Section>

        <Section title="Photos" hint={listing ? 'Au moins 3 photos, dont la façade, la chambre et la salle d\'eau. 8 Mo par photo au plus.' : 'Enregistrez d\'abord le brouillon pour ajouter des photos.'}>
          {listing && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photos.map((p, i) => (
                  <div key={p.id} className="group relative overflow-hidden rounded-xl">
                    <img src={photoUrl(p.storage_path, 480)} alt="" className="aspect-[4/3] w-full object-cover" />
                    {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-surface/90 px-2 py-0.5 text-xs font-semibold">Couverture</span>}
                    <button onClick={() => dropPhoto(p)} className="absolute right-2 top-2 rounded-full bg-surface/90 p-1.5 text-red-600 shadow" aria-label="Retirer la photo">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-nzoo-gray text-sm text-primary-500 hover:border-nzoo-dark">
                  <ImagePlus className="h-6 w-6" />
                  {uploading ? 'Envoi…' : 'Ajouter des photos'}
                  <input type="file" accept="image/*" multiple className="hidden" disabled={uploading} onChange={(e) => addPhotos(e.target.files)} />
                </label>
              </div>
            </>
          )}
        </Section>

        {listing && (
          <Section title="Dates fermées" hint="Bloquez les jours où le logement n'est pas disponible.">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Jour à bloquer"><Input type="date" min={todayIso()} value={newBlock} onChange={(e) => setNewBlock(e.target.value)} /></Field>
              <Button variant="outline" disabled={!newBlock} onClick={() => { void toggleBlock(newBlock, true); setNewBlock(''); }}>
                <CalendarX className="h-4 w-4" /> Bloquer
              </Button>
            </div>
            <div className="mt-6 rounded-xl bg-primary-50 p-4">
              <p className="text-sm font-semibold">Déjà sur Airbnb ou Booking ? Synchronisez les calendriers</p>
              <p className="mt-1 text-xs text-primary-600">
                1. Collez ici le lien iCal de votre annonce (Airbnb : Calendrier &gt; Disponibilités &gt; Exporter le calendrier). Les jours pris là-bas se ferment ici.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Input className="min-w-[240px] flex-1" value={icalUrl} onChange={(e) => setIcalUrl(e.target.value)} placeholder="https://www.airbnb.com/calendar/ical/…" />
                <Button variant="outline" loading={syncing} disabled={!icalUrl.trim()} onClick={runSync}><RefreshCw className="h-4 w-4" /> Synchroniser</Button>
              </div>
              {icalResult && <p className="mt-1 text-xs text-primary-600">Dernière synchronisation : {icalResult}</p>}
              {listing.status === 'publie' && (
                <>
                  <p className="mt-3 text-xs text-primary-600">2. Collez ce lien dans Airbnb ou Booking (Importer un calendrier) pour fermer là-bas les jours réservés ici :</p>
                  <div className="mt-1 flex gap-2">
                    <Input readOnly value={calendarExportUrl(listing.id)} onFocus={(e) => e.target.select()} />
                    <Button variant="outline" onClick={() => { void navigator.clipboard?.writeText(calendarExportUrl(listing.id)); toast('Lien copié.'); }} aria-label="Copier le lien">
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                </>
              )}
            </div>
            {blocked.filter((d) => d >= todayIso()).length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {blocked.filter((d) => d >= todayIso()).map((d) => (
                  <button key={d} onClick={() => toggleBlock(d, false)} className="rounded-full bg-primary-50 px-3 py-1 text-xs font-medium hover:bg-red-50 hover:text-red-700" title="Débloquer">
                    {formatDay(d)} ×
                  </button>
                ))}
              </div>
            )}
          </Section>
        )}

        {error && <ErrorBox>{error}</ErrorBox>}

        <div className="flex flex-wrap items-center gap-3">
          {listing?.status !== 'publie' && (
            <Button variant="outline" loading={saving === 'draft'} onClick={() => save(false)}>Enregistrer le brouillon</Button>
          )}
          {listing && listing.status !== 'publie' && listing.status !== 'suspendu' && (
            <Button variant="accent" loading={saving === 'submit'} onClick={() => save(true)}>
              {listing.status === 'en_attente' ? 'Enregistrer' : 'Demander la visite de vérification'}
            </Button>
          )}
          {listing?.status === 'publie' && (
            <Button variant="accent" loading={saving === 'submit'} onClick={() => save(false)}>Enregistrer les changements</Button>
          )}
          {listing && (
            <Button variant="danger" className="ml-auto" onClick={remove}><Trash2 className="h-4 w-4" /> Supprimer</Button>
          )}
        </div>
      </div>
    </div>
  );
}
