import { useState } from 'react';
import { LifeBuoy } from 'lucide-react';
import { Badge, Button, Field, Select, Textarea } from '../ui';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import { reportIncident } from '../../lib/api';
import { INCIDENT_KINDS } from '../../lib/constants';
import { formatDateTime } from '../../lib/format';
import { errorMessage } from '../../lib/supabase';
import type { Incident, IncidentKind } from '../../lib/types';

const STATUS = {
  ouvert: { label: 'Reçu', tone: 'bg-amber-100 text-amber-800' },
  en_cours: { label: 'En cours', tone: 'bg-primary-100 text-primary-800' },
  resolu: { label: 'Réglé', tone: 'bg-emerald-100 text-emerald-800' },
} as const;

export default function IncidentsPanel({
  bookingId,
  incidents,
  canReport,
  onChange,
}: {
  bookingId: string;
  incidents: Incident[];
  canReport: boolean;
  onChange: () => void;
}) {
  const toast = useToast();
  const { settings, whatsappLink } = useSettings();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<IncidentKind>('logement_different');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      const i = await reportIncident(bookingId, kind, text.trim());
      toast(i.within_guarantee ? 'Signalement reçu dans le délai de garantie. Notre équipe vous contacte.' : 'Signalement reçu. Notre équipe vous contacte.');
      setText('');
      setOpen(false);
      onChange();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!canReport && incidents.length === 0) return null;
  const wa = whatsappLink(`Bonjour, problème sur ma réservation ${bookingId.slice(0, 8)}`);

  return (
    <section className="rounded-2xl border border-amber-200 bg-surface p-5 shadow-soft">
      <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><LifeBuoy className="h-5 w-5" /> Un problème ?</h2>
      {canReport && (
        <p className="mt-1 text-sm text-primary-600">
          Logement différent de l'annonce ou impossible d'entrer : signalez-le dans les {settings.issue_window_hours} heures après votre arrivée,
          nous vous relogeons ou vous remboursons. Pour tout autre souci, nous intervenons auprès de l'hôte.
        </p>
      )}
      {incidents.length > 0 && (
        <ul className="mt-3 divide-y divide-nzoo-gray/60 text-sm">
          {incidents.map((i) => (
            <li key={i.id} className="py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{INCIDENT_KINDS[i.kind]}</span>
                <Badge tone={STATUS[i.status].tone}>{STATUS[i.status].label}</Badge>
              </div>
              <p className="text-xs text-primary-500">
                {formatDateTime(i.created_at)}{i.within_guarantee ? ' · dans le délai de garantie' : ''}
              </p>
              <p className="mt-1 whitespace-pre-line text-primary-700">{i.description}</p>
              {i.resolution && <p className="mt-1 rounded-lg bg-emerald-50 px-2 py-1 text-emerald-900">Réponse de l'équipe : {i.resolution}</p>}
            </li>
          ))}
        </ul>
      )}
      {canReport && !open && (
        <div className="mt-3 flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => setOpen(true)}>Signaler un problème</Button>
          {wa && <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-xl px-4 py-2.5 text-sm font-semibold text-emerald-700">Appeler l'équipe sur WhatsApp</a>}
        </div>
      )}
      {canReport && open && (
        <div className="mt-3 space-y-3">
          <Field label="Type de problème">
            <Select value={kind} onChange={(e) => setKind(e.target.value as IncidentKind)}>
              {Object.entries(INCIDENT_KINDS).filter(([k]) => k !== 'hote_annule').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="Ce qui se passe" hint="Ajoutez des photos dans l'état des lieux ci-dessous si c'est utile">
            <Textarea className="min-h-[80px]" value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button variant="accent" loading={busy} disabled={text.trim().length < 10} onClick={submit}>Envoyer le signalement</Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
          </div>
        </div>
      )}
    </section>
  );
}
