// E-mails envoyés à chaque étape d'une réservation (créée, payée, annulée).
// Appelée seulement par la base (déclencheur sur bookings), avec le secret interne.
// Envoi par Resend si le secret RESEND_API_KEY existe ; sinon rien n'est envoyé.
import { adminClient, json } from '../_shared/cinetpay.ts';

type Mail = { to: string[]; subject: string; html: string };

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const usd = (n: unknown) =>
  `${Number(n ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $US`;

const day = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const time = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' });

function layout(title: string, body: string, button?: { label: string; url: string }, whatsapp?: string) {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#1c1d1f">
<div style="max-width:560px;margin:0 auto;padding:24px">
  <p style="font-weight:bold;color:#1F3896;font-size:18px;margin:0 0 16px">N'ZOO IMMOBILIER</p>
  <div style="background:#ffffff;border-radius:12px;padding:24px">
    <h1 style="font-size:20px;margin:0 0 12px">${esc(title)}</h1>
    ${body}
    ${button ? `<p style="margin:24px 0 0"><a href="${button.url}" style="background:#1F3896;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block;font-weight:bold">${esc(button.label)}</a></p>` : ''}
  </div>
  <p style="font-size:12px;color:#5F6369;margin:16px 0 0">
    ${whatsapp ? `Une question ? Notre équipe à Kinshasa vous répond sur <a href="https://wa.me/${whatsapp}" style="color:#1F3896">WhatsApp</a>.<br>` : ''}
    Vous recevez ce message à propos de votre compte ou d'une réservation sur nzoo-immo.
  </p>
</div></body></html>`;
}

const p = (s: string) => `<p style="margin:0 0 10px;line-height:1.5">${s}</p>`;

type Db = ReturnType<typeof adminClient>;

async function sendAll(mails: Mail[], label: string): Promise<Response> {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) {
    console.log(`booking-notify ${label} : ${mails.length} e-mail(s) prêts, non envoyés (RESEND_API_KEY absent)`);
    return json({ skipped: true, prepared: mails.length });
  }
  const from = Deno.env.get('RESEND_FROM') ?? "N'ZOO IMMOBILIER <onboarding@resend.dev>";
  let sent = 0;
  for (const m of mails) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: m.to, subject: m.subject, html: m.html }),
    });
    if (res.ok) sent += 1;
    else console.error('booking-notify : envoi refusé', res.status, (await res.text()).slice(0, 300));
  }
  return json({ sent, prepared: mails.length });
}

/** Ne montre que la fin d'un numéro dans un e-mail. */
const tail = (n: unknown) => {
  const digits = String(n ?? '').replace(/\D/g, '');
  return digits ? `se terminant par ${digits.slice(-3)}` : 'vide';
};

async function payoutChanged(db: Db, hostId: string): Promise<Response> {
  const { data: host } = await db
    .from('profiles')
    .select('id, full_name, phone, payout_method, payout_number, payout_account_number, payout_previous, payout_changed_at, payout_check_needed')
    .eq('id', hostId)
    .single();
  if (!host || !host.payout_check_needed) return json({ skipped: true });
  const site = (Deno.env.get('SITE_URL') ?? 'https://nzoo-immo.pages.dev').replace(/\/$/, '');
  const emailOf = async (id: string) => (await db.auth.admin.getUserById(id)).data.user?.email ?? null;
  const hostEmail = await emailOf(host.id);
  const { data: admins } = await db.from('profiles').select('id').eq('role', 'admin');
  const teamEmails = (await Promise.all((admins ?? []).map((a) => emailOf(a.id)))).filter(Boolean) as string[];
  const extraTeam = (Deno.env.get('TEAM_EMAIL') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const team = [...new Set([...teamEmails, ...extraTeam])];
  const when = host.payout_changed_at ? time(host.payout_changed_at) : '';
  // Jamais le numéro complet dans un e-mail : seulement le type et les 3 derniers chiffres
  const now = host.payout_method === 'virement'
    ? `compte bancaire ${tail(host.payout_account_number)}`
    : `mobile money ${tail(host.payout_number)}`;
  const before = String(host.payout_previous ?? '').startsWith('virement')
    ? `compte bancaire ${tail(host.payout_previous)}`
    : `mobile money ${tail(host.payout_previous)}`;
  const { data: settings } = await db.from('app_settings').select('support_whatsapp').eq('id', true).maybeSingle();
  const whatsapp = String(settings?.support_whatsapp ?? '').replace(/\D/g, '');
  const mails: Mail[] = [];
  if (team.length) {
    mails.push({
      to: team,
      subject: `Moyen de versement changé · ${host.full_name || 'hôte'}`,
      html: layout('Un hôte a changé son moyen de versement',
        p(`<strong>${esc(host.full_name || 'Hôte')}</strong> a changé son moyen de versement ${when ? `le ${esc(when)}` : ''} : avant, ${esc(before)} ; maintenant, ${esc(now)}.`) +
        p("Ses versements sont en pause. Appelez l'hôte sur son numéro connu pour vérifier que c'est bien lui, puis confirmez le nouveau moyen dans l'écran Équipe."),
        { label: "Ouvrir l'écran Équipe", url: `${site}/admin` }),
    });
  }
  if (hostEmail) {
    mails.push({
      to: [hostEmail],
      subject: 'Votre moyen de versement a été changé',
      html: layout('Votre moyen de versement a été changé',
        p(`Le moyen qui reçoit vos versements nzoo-immo a été changé${when ? ` le ${esc(when)}` : ''} : ${esc(now)}.`) +
        p("Par sécurité, notre équipe vous appelle pour le confirmer avant le prochain versement. Si vous n'êtes pas à l'origine de ce changement, contactez-nous tout de suite."),
        undefined, whatsapp),
    });
  }
  return await sendAll(mails, `versement_change ${String(host.id).slice(0, 8)}`);
}

async function remindHost(db: Db, hostId: string, note: string): Promise<Response> {
  const { data: host } = await db.from('profiles').select('id, full_name').eq('id', hostId).single();
  if (!host) return json({ skipped: true });
  const email = (await db.auth.admin.getUserById(host.id)).data.user?.email;
  if (!email) return json({ skipped: true, reason: 'pas d\'e-mail' });
  const site = (Deno.env.get('SITE_URL') ?? 'https://nzoo-immo.pages.dev').replace(/\/$/, '');
  const { data: listings } = await db.from('listings').select('status').eq('host_id', host.id);
  const drafts = (listings ?? []).filter((l) => l.status === 'brouillon').length;
  const live = (listings ?? []).filter((l) => l.status === 'publie').length;
  const { data: settings } = await db.from('app_settings').select('support_whatsapp').eq('id', true).maybeSingle();
  const whatsapp = String(settings?.support_whatsapp ?? '').replace(/\D/g, '');
  const tips = [
    live ? 'Vérifiez que votre calendrier est à jour, pour ne recevoir que des réservations possibles.' : null,
    live ? 'Relisez vos prix de la saison : un prix juste fait remonter votre logement dans la recherche.' : null,
    drafts ? `Vous avez ${drafts} logement${drafts > 1 ? 's' : ''} en brouillon : envoyez-le pour la visite de notre équipe.` : null,
    !live && !drafts ? 'Ajoutez votre premier logement : notre équipe le visite avant de le mettre en ligne.' : null,
  ].filter(Boolean) as string[];
  const html = layout(`Bonjour ${host.full_name || ''}`.trim(),
    p("Nous n'avons pas vu d'activité sur votre compte hôte nzoo-immo depuis un moment. Des voyageurs cherchent des logements à Kinshasa en ce moment.") +
    (note.trim() ? p(esc(note.trim())) : '') +
    `<ul style="margin:0 0 10px;padding-left:20px;line-height:1.5">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`,
    { label: 'Ouvrir mon espace hôte', url: `${site}/hote` }, whatsapp);
  return await sendAll([{ to: [email], subject: 'Votre espace hôte nzoo-immo vous attend', html }], `relance_hote ${String(host.id).slice(0, 8)}`);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);
  const db = adminClient();

  const secret = req.headers.get('x-nzoo-secret') ?? '';
  const { data: allowed } = await db.rpc('check_internal_secret', { p_secret: secret });
  if (allowed !== true) return json({ error: 'Non autorisé' }, 401);

  try {
    const { booking_id, event, host_id, note } = await req.json().catch(() => ({}));

    // L'équipe relance un hôte inactif (seulement quand un admin clique)
    if (event === 'relance_hote') {
      if (typeof host_id !== 'string') return json({ error: 'Demande incomplète' }, 400);
      return await remindHost(db, host_id, typeof note === 'string' ? note.slice(0, 600) : '');
    }

    // Un hôte a changé son numéro de versement : alerte à l'équipe et à l'hôte
    if (event === 'versement_change') {
      if (typeof host_id !== 'string') return json({ error: 'Demande incomplète' }, 400);
      return await payoutChanged(db, host_id);
    }

    if (typeof booking_id !== 'string' || !['creee', 'confirmee', 'annulee'].includes(event)) {
      return json({ error: 'Demande incomplète' }, 400);
    }

    const { data: b } = await db
      .from('bookings')
      .select('*, listing:listings(id, title, commune, quartier, host_id)')
      .eq('id', booking_id)
      .single();
    if (!b) return json({ error: 'Réservation introuvable' }, 404);

    const site = (Deno.env.get('SITE_URL') ?? 'https://nzoo-immo.pages.dev').replace(/\/$/, '');
    const link = `${site}/reservations/${b.id}`;
    const ref = String(b.id).slice(0, 8);
    const title = String(b.listing?.title ?? 'Logement').replace(/^\(Démo\)\s*/, '');
    const place = [b.listing?.commune, b.listing?.quartier].filter(Boolean).join(', ');
    const { data: settings } = await db.from('app_settings').select('support_whatsapp').eq('id', true).maybeSingle();
    const whatsapp = String(settings?.support_whatsapp ?? '').replace(/\D/g, '');

    const emailOf = async (id?: string | null) => (id ? (await db.auth.admin.getUserById(id)).data.user?.email ?? null : null);
    const guestEmail = await emailOf(b.guest_id);
    const hostEmail = await emailOf(b.listing?.host_id);
    const { data: admins } = await db.from('profiles').select('id').eq('role', 'admin');
    const teamEmails = (await Promise.all((admins ?? []).map((a) => emailOf(a.id)))).filter(Boolean) as string[];
    const extraTeam = (Deno.env.get('TEAM_EMAIL') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const team = [...new Set([...teamEmails, ...extraTeam])];

    const stay = p(`<strong>${esc(title)}</strong>${place ? `, ${esc(place)}` : ''}<br>Du ${esc(day(b.check_in))} au ${esc(day(b.check_out))} · ${b.guests} voyageur(s)`);
    const behalf = b.on_behalf_name ? p(`Séjour de ${esc(b.on_behalf_name)}${b.on_behalf_phone ? `, joignable au ${esc(b.on_behalf_phone)}` : ''}.`) : '';
    const mails: Mail[] = [];

    if (event === 'creee' && guestEmail) {
      mails.push({
        to: [guestEmail],
        subject: `Vos dates sont retenues · réservation ${ref}`,
        html: layout('Vos dates sont retenues', stay + behalf +
          p(`Total à payer : <strong>${usd(b.total_usd)}</strong>, ménage compris.`) +
          (b.expires_at ? p(`Payez avant le ${esc(time(b.expires_at))} pour garder ces dates. Passé ce délai, elles sont libérées.`) : ''),
          { label: 'Payer ma réservation', url: link }, whatsapp),
      });
    }

    if (event === 'confirmee') {
      if (guestEmail) {
        mails.push({
          to: [guestEmail],
          subject: `Séjour confirmé · réservation ${ref}`,
          html: layout('Votre séjour est confirmé', stay + behalf +
            p(`Paiement reçu : <strong>${usd(b.total_usd)}</strong>.`) +
            p("L'adresse exacte, le numéro de l'hôte et les consignes d'arrivée sont dans votre réservation."),
            { label: 'Voir ma réservation', url: link }, whatsapp),
        });
      }
      if (hostEmail) {
        mails.push({
          to: [hostEmail],
          subject: `Nouvelle réservation confirmée · ${title}`,
          html: layout('Nouvelle réservation confirmée', stay + behalf +
            p(`Vous recevrez <strong>${usd(b.host_payout_usd)}</strong> par le moyen de versement choisi dans votre compte, après l'arrivée du voyageur.`) +
            (b.wants_airport_pickup ? p("Le voyageur a demandé un transfert depuis l'aéroport de N'djili : notre équipe s'en occupe.") : '') +
            p('Préparez le logement et répondez à ses messages dans la réservation.'),
            { label: 'Ouvrir la réservation', url: link }, whatsapp),
        });
      }
      if (team.length) {
        mails.push({
          to: team,
          subject: `Réservation payée ${ref} · ${usd(b.total_usd)}`,
          html: layout('Réservation payée', stay + behalf +
            p(`Total : ${usd(b.total_usd)} · versement hôte : ${usd(b.host_payout_usd)} · commission : ${usd(b.host_fee_usd)}`) +
            (b.wants_airport_pickup ? p('Transfert N\'djili demandé.') : '') +
            (b.company_name ? p(`Facture au nom de ${esc(b.company_name)}.`) : ''),
            { label: 'Ouvrir la réservation', url: link }),
        });
      }
    }

    if (event === 'annulee') {
      const refund = Number(b.refund_usd ?? 0);
      if (b.cancelled_by === 'systeme') {
        if (guestEmail) {
          mails.push({
            to: [guestEmail],
            subject: `Dates libérées · réservation ${ref}`,
            html: layout('Le délai de paiement est passé', stay +
              p("Nous n'avons pas reçu le paiement à temps, les dates ont été libérées. Vous pouvez refaire une réservation si le logement est toujours libre."),
              { label: 'Revoir le logement', url: `${site}/logements/${b.listing_id}` }, whatsapp),
          });
        }
      } else {
        const why = b.cancelled_by === 'hote' ? "par l'hôte" : b.cancelled_by === 'equipe' ? "par l'équipe nzoo-immo" : 'par le voyageur';
        const refundLine = refund > 0 ? p(`Remboursement prévu : <strong>${usd(refund)}</strong>, sur le mobile money utilisé pour payer.`) : '';
        if (guestEmail) {
          mails.push({
            to: [guestEmail],
            subject: `Réservation annulée · ${ref}`,
            html: layout('Votre réservation est annulée', stay + p(`Annulée ${why}.`) + refundLine +
              (b.cancelled_by === 'hote' ? p('Notre équipe vous contacte pour vous reloger dans un logement équivalent.') : ''),
              { label: 'Voir la réservation', url: link }, whatsapp),
          });
        }
        if (hostEmail && b.cancelled_by !== 'hote') {
          mails.push({
            to: [hostEmail],
            subject: `Réservation annulée · ${title}`,
            html: layout('Une réservation est annulée', stay + p(`Annulée ${why}. Les dates sont de nouveau libres.`), { label: 'Voir la réservation', url: link }, whatsapp),
          });
        }
        if (team.length && refund > 0) {
          mails.push({
            to: team,
            subject: `Remboursement à faire ${ref} · ${usd(refund)}`,
            html: layout('Remboursement à faire', stay + p(`Annulée ${why}. Remboursement de ${usd(refund)} à faire.`), { label: 'Ouvrir la réservation', url: link }),
          });
        }
      }
    }

    return await sendAll(mails, `${event} ${ref}`);
  } catch (e) {
    console.error(e);
    return json({ error: 'Erreur interne' }, 500);
  }
});
