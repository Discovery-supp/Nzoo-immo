import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, ErrorBox, Field, Input, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { errorMessage, supabase } from '../lib/supabase';
import { isValidEmail, sendEmailCode, translateOtpError, verifyEmailCode } from '../lib/contact';

/** Seules les adresses internes au site sont acceptées après connexion. */
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  return raw;
}

function translateAuthError(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'E-mail ou mot de passe incorrect.';
  if (/email not confirmed/i.test(message)) return 'Confirmez d\'abord votre adresse e-mail grâce au lien reçu.';
  if (/already registered/i.test(message)) return 'Un compte existe déjà avec cet e-mail.';
  if (/password should be at least/i.test(message)) return 'Le mot de passe doit faire au moins 8 caractères.';
  return message;
}

function AuthCard({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-2xl bg-surface p-6 shadow-medium sm:p-8">
        <h1 className="mb-6 font-heading text-2xl font-bold">{title}</h1>
        {children}
      </div>
      {footer && <div className="mt-4 text-center text-sm text-primary-600">{footer}</div>}
    </div>
  );
}

// Le bouton Google ne s'affiche que si la connexion Google est activée dans Supabase
// (Authentication > Sign In / Providers > Google) et que VITE_GOOGLE_AUTH=1 est défini au build.
const GOOGLE_ENABLED = import.meta.env.VITE_GOOGLE_AUTH === '1';

function GoogleButton({ next }: { next: string }) {
  if (!GOOGLE_ENABLED) return null;
  return (
    <>
    <div className="my-5 flex items-center gap-3 text-xs text-primary-400"><span className="h-px flex-1 bg-nzoo-gray" /> ou <span className="h-px flex-1 bg-nzoo-gray" /></div>
    <Button
      variant="outline"
      className="w-full"
      type="button"
      onClick={() =>
        supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: `${window.location.origin}/auth/callback?suite=${encodeURIComponent(next)}` },
        })
      }
    >
      Continuer avec Google
    </Button>
    </>
  );
}

/** Connexion sans mot de passe : un code à 6 chiffres envoyé par e-mail. Sert aussi à retrouver une réservation. */
function EmailCodeLogin({ next }: { next: string }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (!sentTo) {
        if (!isValidEmail(email)) throw new Error('Vérifiez votre adresse e-mail.');
        await sendEmailCode(email, next);
        setSentTo(email.trim().toLowerCase());
      } else {
        await verifyEmailCode(sentTo, code);
        navigate(next, { replace: true });
      }
    } catch (err) {
      setError(translateOtpError(errorMessage(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {!sentTo ? (
        <Field label="E-mail utilisé pour réserver">
          <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
      ) : (
        <Field label={`Code reçu à ${sentTo}`} hint="6 chiffres. Regardez aussi dans les courriers indésirables.">
          <Input inputMode="numeric" autoComplete="one-time-code" maxLength={8} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="tracking-[0.4em] text-lg" />
        </Field>
      )}
      {error && <ErrorBox>{error}</ErrorBox>}
      <Button type="submit" className="w-full" loading={busy}>{sentTo ? 'Valider le code' : 'Recevoir un code'}</Button>
      {sentTo && (
        <button type="button" className="text-sm underline" onClick={() => { setSentTo(''); setCode(''); }}>Changer d'e-mail</button>
      )}
    </form>
  );
}

export function LoginPage() {
  const [params] = useSearchParams();
  const next = safeNext(params.get('suite'));
  const { user } = useAuth();
  const navigate = useNavigate();
  const lookingForBooking = next.startsWith('/reservations') || next.startsWith('/mes-voyages');
  const [mode, setMode] = useState<'code' | 'password'>(lookingForBooking || params.get('mode') === 'code' ? 'code' : 'password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={next} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError(translateAuthError(error.message));
    else navigate(next, { replace: true });
  }

  return (
    <AuthCard
      title={mode === 'code' && lookingForBooking ? 'Retrouver ma réservation' : 'Se connecter'}
      footer={<>Pas encore de compte ? <Link to={`/inscription?suite=${encodeURIComponent(next)}`} className="font-semibold underline">Créer un compte</Link></>}
    >
      {mode === 'code' ? (
        <>
          <p className="-mt-3 mb-4 text-sm text-primary-600">Saisissez l'e-mail donné au moment de réserver : nous vous envoyons un code, sans mot de passe.</p>
          <EmailCodeLogin next={next} />
          <button type="button" className="mt-4 text-sm text-primary-500 underline" onClick={() => setMode('password')}>J'ai un mot de passe</button>
        </>
      ) : (
        <>
          <form onSubmit={submit} className="space-y-4">
            <Field label="E-mail"><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Mot de passe"><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
            {error && <ErrorBox>{error}</ErrorBox>}
            <Button type="submit" className="w-full" loading={busy}>Se connecter</Button>
            <div className="flex justify-between text-sm">
              <button type="button" className="text-primary-500 underline" onClick={() => setMode('code')}>Recevoir un code par e-mail</button>
              <Link to="/mot-de-passe-oublie" className="text-primary-500 underline">Mot de passe oublié ?</Link>
            </div>
          </form>
          <GoogleButton next={next} />
        </>
      )}
    </AuthCard>
  );
}

export function SignupPage() {
  const [params] = useSearchParams();
  const next = safeNext(params.get('suite'));
  const { user } = useAuth();
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  if (user) return <Navigate to={next} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.password.length < 8) {
      setError('Le mot de passe doit faire au moins 8 caractères.');
      return;
    }
    setBusy(true);
    setError('');
    const { data, error } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        data: { full_name: form.fullName.trim(), phone: form.phone.trim() },
        emailRedirectTo: `${window.location.origin}/auth/callback?suite=${encodeURIComponent(next)}`,
      },
    });
    setBusy(false);
    if (error) setError(translateAuthError(error.message));
    else if (!data.session) setSent(true);
  }

  if (sent) {
    return (
      <AuthCard title="Vérifiez vos e-mails">
        <p className="text-sm text-primary-700">
          Nous avons envoyé un lien de confirmation à <strong>{form.email}</strong>. Cliquez dessus pour activer votre compte.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Créer un compte"
      footer={<>Déjà inscrit ? <Link to={`/connexion?suite=${encodeURIComponent(next)}`} className="font-semibold underline">Se connecter</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nom complet"><Input required autoComplete="name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
        <Field label="Téléphone" hint="Utile pour le paiement mobile money et pour l'hôte"><Input type="tel" autoComplete="tel" placeholder="+243 …" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
        <Field label="E-mail"><Input type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Mot de passe" hint="8 caractères au moins"><Input type="password" required autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" className="w-full" loading={busy}>Créer mon compte</Button>
      </form>
      <GoogleButton next={next} />
    </AuthCard>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/nouveau-mot-de-passe`,
    });
    setBusy(false);
    if (error) setError(translateAuthError(error.message));
    else setSent(true);
  }

  return (
    <AuthCard title="Mot de passe oublié">
      {sent ? (
        <p className="text-sm text-primary-700">Si un compte existe pour {email}, un lien pour choisir un nouveau mot de passe vient d'être envoyé.</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="E-mail du compte"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          {error && <ErrorBox>{error}</ErrorBox>}
          <Button type="submit" className="w-full" loading={busy}>Recevoir le lien</Button>
        </form>
      )}
    </AuthCard>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError('Le mot de passe doit faire au moins 8 caractères.');
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(translateAuthError(error.message));
    else {
      toast('Mot de passe changé.');
      navigate('/');
    }
  }

  return (
    <AuthCard title="Nouveau mot de passe">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nouveau mot de passe" hint="8 caractères au moins"><Input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" className="w-full" loading={busy}>Enregistrer</Button>
      </form>
    </AuthCard>
  );
}

export function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    const next = safeNext(params.get('suite'));
    const code = params.get('code');
    const run = async () => {
      // Supabase échange souvent le code tout seul au chargement ; on ne le refait que si besoin
      const { data } = await supabase.auth.getSession();
      if (!data.session && code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          setError(errorMessage(error));
          return;
        }
      }
      navigate(next, { replace: true });
    };
    void run();
  }, [params, navigate]);

  if (error) return <AuthCard title="Connexion impossible"><ErrorBox>{error}</ErrorBox></AuthCard>;
  return <Spinner label="Connexion…" />;
}
