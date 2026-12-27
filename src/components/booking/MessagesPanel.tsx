import { useCallback, useEffect, useRef, useState } from 'react';
import { Send, MessagesSquare, ShieldAlert } from 'lucide-react';
import { Button, Textarea } from '../ui';
import { bookingMessages, sendMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { errorMessage } from '../../lib/supabase';
import type { BookingMessage } from '../../lib/types';

const ROLE_LABEL = { voyageur: 'Voyageur', hote: 'Hôte', equipe: 'Équipe nzoo-immo' } as const;

export default function MessagesPanel({ bookingId, myRole, paid = true }: { bookingId: string; myRole: 'voyageur' | 'hote' | 'equipe'; paid?: boolean }) {
  const [rows, setRows] = useState<BookingMessage[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    bookingMessages(bookingId).then(setRows).catch(() => undefined);
  }, [bookingId]);

  useEffect(() => {
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [rows.length]);

  async function send() {
    if (!text.trim()) return;
    setBusy(true);
    setError('');
    try {
      await sendMessage(bookingId, text.trim());
      setText('');
      load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl bg-surface p-5 shadow-soft">
      <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><MessagesSquare className="h-5 w-5" /> Messages</h2>
      <p className="mt-1 text-xs text-primary-500">Entre le voyageur, l'hôte et notre équipe, qui lit aussi cette conversation en cas de litige.</p>
      <p className="mt-3 flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          nzoo-immo ne vous demandera jamais de payer par message, par WhatsApp ou par un lien. Payez seulement avec le bouton de cette réservation.
          {!paid && myRole !== 'equipe' && ' Avant le paiement, les liens, adresses e-mail et numéros de téléphone ne passent pas : le numéro de l\'hôte s\'affiche dès que le paiement est reçu.'}
        </span>
      </p>
      <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
        {rows.length === 0 && <p className="text-sm text-primary-500">Pas encore de message.</p>}
        {rows.map((m) => {
          const mine = m.sender_role === myRole;
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? 'bg-nzoo-dark text-night' : m.sender_role === 'equipe' ? 'bg-amber-50 text-amber-950' : 'bg-primary-50'}`}>
                <p className={`text-[11px] font-semibold ${mine ? 'text-night/70' : 'text-primary-500'}`}>
                  {ROLE_LABEL[m.sender_role]} · {formatDateTime(m.created_at)}
                </p>
                <p className="whitespace-pre-line">{m.body}</p>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <div className="mt-3 flex gap-2">
        <Textarea className="min-h-[44px] flex-1" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Votre message…" />
        <Button onClick={send} loading={busy} disabled={!text.trim()} aria-label="Envoyer"><Send className="h-4 w-4" /></Button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  );
}
