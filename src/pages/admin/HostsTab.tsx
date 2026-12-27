import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, BellRing, ChevronDown, ChevronUp, RotateCcw, Users } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorBox, Input, Spinner, Textarea } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { adminBanHost, adminHostMoney, adminHostOverview, adminRemindHost, adminUnbanHost, hostScores } from '../../lib/api';
import { HOST_LEVELS } from '../../lib/constants';
import { daysAgo, formatDateTime, formatDay, formatUsd } from '../../lib/format';
import { errorMessage } from '../../lib/supabase';
import type { HostMoneyRow, HostOverview, HostScore } from '../../lib/types';

/** Nombre de jours sans activité au-delà duquel un hôte est dit inactif. */
const INACTIVE_DAYS = 30;

function lastActivity(h: HostOverview): string | null {
  const dates = [h.last_sign_in_at, h.last_booking_at, h.last_listing_update].filter(Boolean) as string[];
  if (!dates.length) return null;
  return dates.sort().at(-1) ?? null;
}

function isInactive(h: HostOverview): boolean {
  const last = lastActivity(h) ?? h.created_at;
  return Date.now() - Date.parse(last) > INACTIVE_DAYS * 86_400_000;
}

const when = (iso: string | null) => (iso ? daysAgo(iso) : 'jamais');

const PAYOUT_LABEL: Record<HostMoneyRow['payout_status'], string> = {
  a_verser: 'À verser',
  verse: 'Versé',
  annule: 'Annulé',
};

function MoneyRows({ hostId }: { hostId: string }) {
  const [rows, setRows] = useState<HostMoneyRow[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    adminHostMoney(hostId).then(setRows).catch((e) => setError(errorMessage(e)));
  }, [hostId]);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (rows === null) return <Spinner />;
  if (!rows.length) return <p className="text-sm text-primary-500">Aucune réservation payée pour ses logements.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-xs">
        <thead className="text-primary-500">
          <tr>
            <th className="py-2 pr-3 font-medium">Séjour</th>
            <th className="py-2 pr-3 font-medium">Payé par le voyageur</th>
            <th className="py-2 pr-3 font-medium">Part de l'hôte</th>
            <th className="py-2 font-medium">Versement nzoo-immo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-nzoo-gray/60">
          {rows.map((r) => (
            <tr key={r.booking_id} className="align-top">
              <td className="py-2 pr-3">
                <p className="font-medium">{r.listing_title}</p>
                <p className="text-primary-500">{formatDay(r.check_in)} → {formatDay(r.check_out)}{r.booking_status === 'annulee' ? ' · annulé' : ''}</p>
              </td>
              <td className="py-2 pr-3">
                <p>{formatUsd(r.total_usd)}</p>
                <p className="text-primary-500">
                  {r.payment_at ? `le ${formatDateTime(r.payment_at)}` : r.confirmed_at ? `confirmé le ${formatDateTime(r.confirmed_at)}` : ''}
                  {r.payment_currency && r.payment_currency !== 'USD' && r.payment_amount ? ` · ${r.payment_amount} ${r.payment_currency}` : ''}
                </p>
              </td>
              <td className="py-2 pr-3">{formatUsd(r.host_payout_usd)}</td>
              <td className="py-2">
                <p className={r.payout_status === 'verse' ? 'font-medium text-emerald-700' : ''}>{PAYOUT_LABEL[r.payout_status]}</p>
                {r.paid_out_at && <p className="text-primary-500">le {formatDateTime(r.paid_out_at)}</p>}
                {r.payout_reference && <p className="text-primary-500">réf. {r.payout_reference}</p>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Action = { kind: 'relance' | 'ban'; host: HostOverview } | null;

export default function HostsTab() {
  const toast = useToast();
  const [rows, setRows] = useState<HostOverview[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'tous' | 'inactifs' | 'bannis'>('tous');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [action, setAction] = useState<Action>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const [scores, setScores] = useState<Record<string, HostScore>>({});
  const load = useCallback(() => {
    adminHostOverview().then(setRows).catch((e) => setError(errorMessage(e)));
    hostScores().then(setScores);
  }, []);
  useEffect(load, [load]);

  const counts = useMemo(() => {
    const all = rows ?? [];
    const banned = all.filter((h) => h.banned_at).length;
    const inactive = all.filter((h) => !h.banned_at && isInactive(h)).length;
    return { total: all.length, banned, inactive, active: all.length - banned - inactive };
  }, [rows]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter((h) => {
      if (filter === 'bannis' && !h.banned_at) return false;
      if (filter === 'inactifs' && (h.banned_at || !isInactive(h))) return false;
      if (!q) return true;
      return [h.full_name, h.phone, h.email].some((v) => String(v ?? '').toLowerCase().includes(q));
    });
  }, [rows, filter, search]);

  async function confirmAction() {
    if (!action) return;
    setBusy(true);
    try {
      if (action.kind === 'relance') {
        await adminRemindHost(action.host.id, text);
        toast('Relance envoyée. Elle part par e-mail dès que l\'envoi des e-mails est activé.');
      } else {
        if (!text.trim()) throw new Error('Indiquez le motif du bannissement.');
        const n = await adminBanHost(action.host.id, text);
        toast(n ? `Hôte banni. ${n} réservation${n > 1 ? 's' : ''} à venir signalée${n > 1 ? 's' : ''} dans Incidents.` : 'Hôte banni. Aucune réservation à venir.');
      }
      setAction(null);
      setText('');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function unban(h: HostOverview) {
    if (!window.confirm(`Lever le bannissement de ${h.full_name || 'cet hôte'} ? Ses logements vérifiés reviennent dans la recherche.`)) return;
    try {
      await adminUnbanHost(h.id);
      toast('Bannissement levé.');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (rows === null) return <Spinner />;

  const chip = (key: typeof filter, label: string, n: number) => (
    <button
      type="button"
      onClick={() => setFilter(key)}
      className={`rounded-full border px-3 py-1.5 text-xs font-medium ${filter === key ? 'border-nzoo-dark bg-nzoo-dark text-white' : 'border-nzoo-gray bg-surface text-night'}`}
    >
      {label} · {n}
    </button>
  );

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Hôtes', counts.total],
          ['Actifs', counts.active],
          [`Inactifs (${INACTIVE_DAYS} j et plus)`, counts.inactive],
          ['Bannis', counts.banned],
        ].map(([label, n]) => (
          <div key={label} className="rounded-2xl bg-surface p-4 shadow-soft">
            <p className="font-heading text-2xl font-semibold">{n}</p>
            <p className="text-xs text-primary-500">{label}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {chip('tous', 'Tous', counts.total)}
        {chip('inactifs', 'Inactifs', counts.inactive)}
        {chip('bannis', 'Bannis', counts.banned)}
        <Input className="ml-auto max-w-xs" placeholder="Nom, téléphone ou e-mail" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {action && (
        <div className="mb-4 rounded-2xl border border-gold/50 bg-surface p-4 shadow-soft">
          <p className="font-medium">
            {action.kind === 'relance' ? `Relancer ${action.host.full_name || 'cet hôte'}` : `Bannir ${action.host.full_name || 'cet hôte'}`}
          </p>
          <p className="mt-1 text-sm text-primary-500">
            {action.kind === 'relance'
              ? 'Un e-mail lui rappelle de mettre à jour son calendrier et ses prix, ou d\'envoyer ses brouillons. Vous pouvez ajouter un mot.'
              : 'Ses logements sont retirés de la recherche, il ne peut plus les modifier, et chaque réservation à venir est signalée dans Incidents pour reloger le voyageur. Vous pourrez lever le bannissement.'}
          </p>
          <Textarea
            className="mt-3"
            rows={3}
            placeholder={action.kind === 'relance' ? 'Mot facultatif ajouté à l\'e-mail' : 'Motif (obligatoire, visible par l\'équipe)'}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-3 flex gap-2">
            <Button variant={action.kind === 'ban' ? 'danger' : 'primary'} loading={busy} onClick={confirmAction}>
              {action.kind === 'relance' ? 'Envoyer la relance' : 'Confirmer le bannissement'}
            </Button>
            <Button variant="ghost" onClick={() => { setAction(null); setText(''); }}>Annuler</Button>
          </div>
        </div>
      )}

      {!shown.length ? (
        <EmptyState icon={<Users className="h-5 w-5" />} title="Aucun hôte dans cette liste" />
      ) : (
        <ul className="space-y-3">
          {shown.map((h) => (
            <li key={h.id} className="rounded-2xl bg-surface p-4 shadow-soft">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">
                    {h.full_name || 'Sans nom'}{' '}
                    {h.banned_at ? (
                      <Badge tone="bg-red-100 text-red-800">Banni</Badge>
                    ) : isInactive(h) ? (
                      <Badge tone="bg-amber-100 text-amber-800">Inactif</Badge>
                    ) : (
                      <Badge tone="bg-emerald-100 text-emerald-800">Actif</Badge>
                    )}
                  </p>
                  <p className="text-xs text-primary-500">{[h.phone, h.email].filter(Boolean).join(' · ') || 'pas de contact'} · inscrit le {formatDay(h.created_at.slice(0, 10))}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!h.banned_at && (
                    <Button variant="outline" className="px-3 py-1.5 text-xs" onClick={() => { setAction({ kind: 'relance', host: h }); setText(''); }}>
                      <BellRing className="h-3.5 w-3.5" /> Relancer
                    </Button>
                  )}
                  {h.banned_at ? (
                    <Button variant="outline" className="px-3 py-1.5 text-xs" onClick={() => unban(h)}>
                      <RotateCcw className="h-3.5 w-3.5" /> Lever le bannissement
                    </Button>
                  ) : (
                    <Button variant="ghost" className="px-3 py-1.5 text-xs text-red-700" onClick={() => { setAction({ kind: 'ban', host: h }); setText(''); }}>
                      <Ban className="h-3.5 w-3.5" /> Bannir
                    </Button>
                  )}
                </div>
              </div>

              {(() => {
                const s = scores[h.id];
                if (!s) return null;
                const lvl = HOST_LEVELS[s.level];
                return (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <Badge tone={lvl.tone}>{lvl.label}{s.score != null ? ` · ${s.score}/100` : ''}</Badge>
                    <span className="text-primary-500">
                      {s.review_count} avis{s.avg_rating != null ? `, ${s.avg_rating.toFixed(1)}/5` : ''}
                      {s.reality_pct != null ? `, conforme à l'annonce à ${s.reality_pct} %` : ''}
                      {`, ${s.host_cancellations ?? 0} annulation${(s.host_cancellations ?? 0) > 1 ? 's' : ''} par l'hôte`}
                      {`, ${s.incidents ?? 0} incident${(s.incidents ?? 0) > 1 ? 's' : ''} garantie (12 mois)`}
                    </span>
                  </div>
                );
              })()}

              {h.banned_at && (
                <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
                  Banni le {formatDateTime(h.banned_at)}. Motif : {h.ban_reason || 'non indiqué'}
                </p>
              )}

              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
                <div><dt className="text-primary-500">Dernière connexion</dt><dd>{when(h.last_sign_in_at)}</dd></div>
                <div><dt className="text-primary-500">Dernière réservation</dt><dd>{when(h.last_booking_at)}</dd></div>
                <div><dt className="text-primary-500">Logements mis à jour</dt><dd>{when(h.last_listing_update)}</dd></div>
                <div><dt className="text-primary-500">Logements en ligne</dt><dd>{h.listings_published} sur {h.listings_total}</dd></div>
                <div><dt className="text-primary-500">Payé par les voyageurs</dt><dd>{formatUsd(h.paid_total_usd)} · {h.bookings_paid} séjour{h.bookings_paid > 1 ? 's' : ''}</dd></div>
                <div><dt className="text-primary-500">Déjà versé à l'hôte</dt><dd>{formatUsd(h.payout_done_usd)}</dd></div>
                <div><dt className="text-primary-500">Reste à verser</dt><dd className={h.payout_due_usd > 0 ? 'font-medium' : ''}>{formatUsd(h.payout_due_usd)}</dd></div>
                <div><dt className="text-primary-500">Dernier versement</dt><dd>{h.last_payout_at ? formatDateTime(h.last_payout_at) : 'aucun'}</dd></div>
              </dl>
              {h.last_reminder_at && <p className="mt-2 text-xs text-primary-500">Dernière relance : {formatDateTime(h.last_reminder_at)}</p>}

              <button
                type="button"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-nzoo-dark"
                onClick={() => setOpen(open === h.id ? null : h.id)}
              >
                {open === h.id ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                {open === h.id ? 'Masquer les paiements' : 'Voir les paiements et versements'}
              </button>
              {open === h.id && <div className="mt-3 border-t border-nzoo-gray/60 pt-3"><MoneyRows hostId={h.id} /></div>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
