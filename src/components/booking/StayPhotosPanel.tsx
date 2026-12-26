import { useCallback, useEffect, useState } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { stayPhotos, uploadStayPhoto } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { errorMessage } from '../../lib/supabase';
import type { StayPhoto } from '../../lib/types';

type Row = StayPhoto & { url: string };

export default function StayPhotosPanel({ bookingId, userId, canUpload }: { bookingId: string; userId: string; canUpload: boolean }) {
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState<'arrivee' | 'depart' | null>(null);

  const load = useCallback(() => {
    stayPhotos(bookingId).then(setRows).catch(() => setRows([]));
  }, [bookingId]);
  useEffect(load, [load]);

  async function add(moment: 'arrivee' | 'depart', files: FileList | null) {
    if (!files?.length) return;
    setBusy(moment);
    try {
      for (const f of Array.from(files).slice(0, 10)) {
        if (f.size > 8 * 1024 * 1024) throw new Error(`${f.name} dépasse 8 Mo`);
        await uploadStayPhoto(bookingId, userId, moment, f);
      }
      toast('Photos ajoutées à l\'état des lieux.');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  }

  const group = (moment: 'arrivee' | 'depart') => rows.filter((r) => r.moment === moment);

  return (
    <section className="rounded-2xl bg-surface p-5 shadow-soft">
      <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><Camera className="h-5 w-5" /> État des lieux en photos</h2>
      <p className="mt-1 text-xs text-primary-500">
        Quelques photos à l'arrivée et au départ protègent tout le monde en cas de dégâts. Elles ne sont visibles que par le voyageur, l'hôte et notre équipe, et ne peuvent pas être supprimées.
      </p>
      {(['arrivee', 'depart'] as const).map((moment) => (
        <div key={moment} className="mt-4">
          <p className="mb-2 text-sm font-semibold">{moment === 'arrivee' ? 'À l\'arrivée' : 'Au départ'}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {group(moment).map((p) => (
              <a key={p.id} href={p.url} target="_blank" rel="noreferrer" title={formatDateTime(p.created_at)}>
                <img src={p.url} alt="" className="aspect-square w-full rounded-lg object-cover" />
              </a>
            ))}
            {canUpload && (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-nzoo-gray text-xs text-primary-500 hover:border-nzoo-dark">
                <ImagePlus className="h-5 w-5" />
                {busy === moment ? 'Envoi…' : 'Ajouter'}
                <input type="file" accept="image/*" multiple capture="environment" className="hidden" disabled={busy !== null} onChange={(e) => add(moment, e.target.files)} />
              </label>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
