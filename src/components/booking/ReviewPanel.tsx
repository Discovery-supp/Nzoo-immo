import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { Button, Field, Textarea } from '../ui';
import { StarPicker } from '../Stars';
import { ReviewItem } from '../Reviews';
import { useToast } from '../../context/ToastContext';
import { bookingReview, leaveReview } from '../../lib/api';
import { errorMessage } from '../../lib/supabase';
import type { Review } from '../../lib/types';

export default function ReviewPanel({ bookingId, canWrite }: { bookingId: string; canWrite: boolean }) {
  const toast = useToast();
  const [review, setReview] = useState<Review | null | undefined>(undefined);
  const [rating, setRating] = useState(0);
  const [matched, setMatched] = useState(true);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    bookingReview(bookingId).then(setReview).catch(() => setReview(null));
  }, [bookingId]);

  async function submit() {
    setBusy(true);
    try {
      setReview(await leaveReview(bookingId, rating, matched, comment.trim()));
      toast('Merci, votre avis est publié.');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (review === undefined) return null;
  if (review) {
    return (
      <section className="rounded-2xl bg-surface p-5 shadow-soft">
        <h2 className="font-heading text-lg font-bold">Votre avis</h2>
        <ul><ReviewItem review={review} /></ul>
      </section>
    );
  }
  if (!canWrite) return null;
  return (
    <section className="rounded-2xl bg-surface p-5 shadow-soft">
      <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><Star className="h-5 w-5" /> Comment s'est passé le séjour ?</h2>
      <p className="mt-1 text-xs text-primary-500">Votre avis sera publié tel quel, même s'il est négatif. L'hôte pourra répondre une fois.</p>
      <div className="mt-3 space-y-3">
        <StarPicker value={rating} onChange={setRating} />
        <div className="space-y-1 text-sm">
          <p className="font-medium">Le courant, l'eau et la sécurité étaient-ils comme sur la fiche ?</p>
          <label className="mr-4 inline-flex items-center gap-2"><input type="radio" checked={matched} onChange={() => setMatched(true)} /> Oui</label>
          <label className="inline-flex items-center gap-2"><input type="radio" checked={!matched} onChange={() => setMatched(false)} /> Non</label>
        </div>
        <Field label="Votre commentaire">
          <Textarea className="min-h-[80px]" maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
        <Button variant="accent" disabled={rating === 0} loading={busy} onClick={submit}>Publier l'avis</Button>
      </div>
    </section>
  );
}
