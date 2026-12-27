import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { supabase, errorMessage } from '../lib/supabase';
import { Button, ErrorBox, Field, Input, Spinner } from './ui';

type State =
  | { kind: 'loading' }
  | { kind: 'ok' }
  | { kind: 'challenge'; factorId: string }
  | { kind: 'enroll' };

/** Vérifie le niveau de connexion de l'hôte : code exigé à chaque connexion. */
async function readState(): Promise<State> {
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === 'aal2') return { kind: 'ok' };
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const totp = factors?.totp?.find((f) => f.status === 'verified');
  if (totp) return { kind: 'challenge', factorId: totp.id };
  return { kind: 'enroll' };
}

function CodeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Input
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      placeholder="123456"
      className="text-center text-lg tracking-[0.4em]"
    />
  );
}

function Challenge({ factorId, onDone }: { factorId: string; onDone: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    setBusy(false);
    if (err) setError(err.message.toLowerCase().includes('invalid') ? 'Code incorrect ou expiré. Entrez le code affiché maintenant.' : errorMessage(err));
    else onDone();
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-primary-600">Ouvrez votre application d'authentification et entrez le code à 6 chiffres affiché pour nzoo-immo.</p>
      <Field label="Code de connexion"><CodeInput value={code} onChange={setCode} /></Field>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Button type="submit" loading={busy} disabled={code.length !== 6} className="w-full">Valider</Button>
    </form>
  );
}

function Enroll({ onDone }: { onDone: () => void }) {
  const [factor, setFactor] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function start() {
    setBusy(true);
    setError('');
    try {
      // Retire un essai précédent resté inachevé
      const { data: list } = await supabase.auth.mfa.listFactors();
      for (const f of list?.all ?? []) {
        if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error: err } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `nzoo-immo ${Date.now()}` });
      if (err) throw err;
      setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (!factor) return;
    setBusy(true);
    setError('');
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    setBusy(false);
    if (err) setError(err.message.toLowerCase().includes('invalid') ? 'Code incorrect. Entrez le code affiché maintenant dans l\'application.' : errorMessage(err));
    else onDone();
  }

  if (!factor) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-primary-600">
          Pour protéger votre compte et vos versements, l'espace hôte demande un code à chaque connexion. Il suffit d'une
          application gratuite sur votre téléphone : Google Authenticator ou Microsoft Authenticator.
        </p>
        <ol className="ml-5 list-decimal space-y-1 text-sm text-primary-700">
          <li>Installez l'application sur votre téléphone.</li>
          <li>Appuyez sur le bouton ci-dessous, puis scannez le code qui s'affiche.</li>
          <li>Entrez le code à 6 chiffres donné par l'application.</li>
        </ol>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button onClick={start} loading={busy} className="w-full">Activer le code de connexion</Button>
      </div>
    );
  }
  return (
    <form onSubmit={verify} className="space-y-4">
      <p className="text-sm text-primary-600">Scannez ce code avec l'application, puis entrez le code à 6 chiffres qu'elle affiche.</p>
      <img src={factor.qr} alt="Code à scanner avec l'application d'authentification" className="mx-auto h-48 w-48 rounded-xl bg-white p-2" />
      <p className="text-center text-xs text-primary-500">
        Pas d'appareil photo ? Saisissez cette clé dans l'application : <span className="select-all font-mono">{factor.secret}</span>
      </p>
      <Field label="Code de l'application"><CodeInput value={code} onChange={setCode} /></Field>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Button type="submit" loading={busy} disabled={code.length !== 6} className="w-full">Terminer</Button>
    </form>
  );
}

/** L'espace hôte s'ouvre seulement avec le code de connexion. */
export default function HostMfaGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const refresh = useCallback(() => {
    readState().then(setState).catch(() => setState({ kind: 'enroll' }));
  }, []);
  useEffect(refresh, [refresh]);

  if (state.kind === 'loading') return <Spinner />;
  if (state.kind === 'ok') return <>{children}</>;
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-2xl bg-surface p-6 shadow-soft">
        <h1 className="mb-3 flex items-center gap-2 font-heading text-xl font-bold">
          <ShieldCheck className="h-6 w-6 text-gold" /> {state.kind === 'challenge' ? 'Code de connexion' : 'Protégez votre compte hôte'}
        </h1>
        {state.kind === 'challenge' ? <Challenge factorId={state.factorId} onDone={refresh} /> : <Enroll onDone={refresh} />}
      </div>
    </div>
  );
}
