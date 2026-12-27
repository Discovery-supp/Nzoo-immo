import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Home, BadgeCheck } from 'lucide-react';
import { Button, ErrorBox, Field, Input, PageTitle, Select, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { updateProfile } from '../lib/api';
import { errorMessage, supabase } from '../lib/supabase';
import { PAYOUT_METHODS } from '../lib/constants';
import type { PayoutMethod } from '../lib/types';

export default function AccountPage() {
  const { user, profile, refreshProfile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod | ''>('');
  const [payoutNumber, setPayoutNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [codeOk, setCodeOk] = useState(false);

  useEffect(() => {
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => setCodeOk(data?.currentLevel === 'aal2'));
  }, [user?.id]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name);
      setPhone(profile.phone ?? '');
      setPayoutMethod(profile.payout_method ?? '');
      setPayoutNumber(profile.payout_number ?? '');
    }
  }, [profile]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <h1 className="font-heading text-2xl font-bold">Proposer votre logement</h1>
        <p className="mt-2 text-primary-600">Créez un compte, puis passez en mode hôte pour décrire votre logement.</p>
        <Link to="/inscription?suite=%2Fcompte" className="mt-5 inline-flex rounded-xl bg-nzoo-dark px-5 py-3 text-sm font-semibold text-night">
          Créer un compte
        </Link>
      </div>
    );
  }
  if (!profile) return <Spinner />;

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await updateProfile(profile!.id, {
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        ...(profile!.role !== 'voyageur'
          ? { payout_method: payoutMethod || null, payout_number: payoutNumber.trim() }
          : {}),
      });
      await refreshProfile();
      toast('Profil enregistré.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function becomeHost() {
    setBusy(true);
    try {
      await updateProfile(profile!.id, { role: 'hote' });
      await refreshProfile();
      toast('Vous êtes maintenant hôte. Décrivez votre premier logement.');
      navigate('/hote/logements/nouveau');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <PageTitle title="Mon compte" subtitle={user.email ?? ''} />

      <form onSubmit={save} className="space-y-4 rounded-2xl bg-surface p-6 shadow-soft">
        <Field label="Nom complet"><Input value={fullName} onChange={(e) => setFullName(e.target.value)} required /></Field>
        <Field label="Téléphone"><Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+243 …" /></Field>
        {profile.role !== 'voyageur' && (
          <div className="grid gap-4 rounded-xl bg-primary-50 p-4 sm:grid-cols-2">
            <p className="text-sm font-semibold sm:col-span-2">Où recevoir vos versements</p>
            {profile.role === 'hote' && !codeOk && (
              <p className="text-xs text-primary-600 sm:col-span-2">
                Pour changer ce numéro, ouvrez d'abord l'<Link to="/hote" className="underline">espace hôte</Link> et entrez votre code de connexion.
              </p>
            )}
            {profile.payout_check_needed && (
              <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900 sm:col-span-2">
                Nouveau numéro en cours de vérification : notre équipe vous appelle avant le prochain versement.
              </p>
            )}
            <Field label="Mobile money">
              <Select disabled={profile.role === 'hote' && !codeOk} value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value as PayoutMethod | '')}>
                <option value="">Choisir…</option>
                {Object.entries(PAYOUT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Numéro"><Input disabled={profile.role === 'hote' && !codeOk} type="tel" value={payoutNumber} onChange={(e) => setPayoutNumber(e.target.value)} placeholder="+243 …" /></Field>
            <p className="text-xs text-primary-500 sm:col-span-2">Votre part est versée sur ce numéro 24 heures après l'arrivée du voyageur.</p>
          </div>
        )}
        <p className={`flex items-center gap-2 text-sm ${profile.id_verified_at ? 'text-emerald-700' : 'text-primary-500'}`}>
          <BadgeCheck className="h-4 w-4" />
          {profile.id_verified_at
            ? 'Identité vérifiée par notre équipe : les hôtes le voient sur vos demandes.'
            : 'Identité pas encore vérifiée. Notre équipe la vérifie par appel vidéo, sans garder de copie de votre pièce.'}
        </p>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" loading={busy}>Enregistrer</Button>
      </form>

      {profile.role === 'voyageur' ? (
        <div className="mt-6 rounded-2xl bg-surface p-6 shadow-soft">
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><Home className="h-5 w-5" /> Vous avez un logement à louer ?</h2>
          <p className="mt-2 text-sm text-primary-600">
            Passez en mode hôte pour décrire votre logement et ajouter des photos. Notre équipe passe ensuite le vérifier avant la mise en ligne.
          </p>
          <Button className="mt-4" variant="accent" loading={busy} onClick={becomeHost}>Devenir hôte</Button>
        </div>
      ) : (
        <div className="mt-6 flex items-center justify-between gap-3 rounded-2xl bg-surface p-6 shadow-soft">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <BadgeCheck className="h-5 w-5 text-emerald-600" /> {profile.role === 'admin' ? 'Compte équipe nzoo-immo' : 'Compte hôte'}
          </p>
          <Link to="/hote" className="text-sm font-semibold underline">Espace hôte</Link>
        </div>
      )}
    </div>
  );
}
