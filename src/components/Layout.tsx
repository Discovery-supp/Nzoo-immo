import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X, MessageCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';

function NavItem({ to, children, onClick }: { to: string; children: ReactNode; onClick?: () => void }) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        `px-3 py-2 text-[15px] font-medium transition ${isActive ? 'text-nzoo-dark underline underline-offset-4' : 'text-primary-600 hover:text-nzoo-dark'}`
      }
    >
      {children}
    </NavLink>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  const { user, profile, signOut } = useAuth();
  const { settings, whatsappLink } = useSettings();
  const wa = whatsappLink();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const close = () => setOpen(false);

  const links = (
    <>
      <NavItem to="/logements" onClick={close}>Logements</NavItem>
      <NavItem to="/garanties" onClick={close}>Nos garanties</NavItem>
      <NavItem to="/mes-voyages" onClick={close}>{user ? 'Mes séjours' : 'Ma réservation'}</NavItem>
      {profile && (profile.role === 'hote' || profile.role === 'admin') && (
        <NavItem to="/hote" onClick={close}>Espace hôte</NavItem>
      )}
      {profile?.role === 'admin' && <NavItem to="/admin" onClick={close}>Équipe</NavItem>}
      {user && profile?.role === 'voyageur' && <NavItem to="/compte" onClick={close}>Devenir hôte</NavItem>}
    </>
  );

  return (
    <div className="flex min-h-screen flex-col bg-night">
      <header className="sticky top-0 z-40 border-b border-nzoo-gray bg-night">
        <div className="mx-auto flex h-[84px] max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2" onClick={close}>
            <img src="/logo-nzoo-immo-header-blue.svg" alt="N'ZOO IMMOBILIER" className="h-auto w-[120px]" />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">{links}</nav>
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <>
                <Link to="/compte" className="text-sm font-medium text-primary-600 hover:text-nzoo-dark">
                  {profile?.full_name?.split(' ')[0] || 'Mon compte'}
                </Link>
                <button
                  onClick={async () => {
                    await signOut();
                    navigate('/');
                  }}
                  className="rounded-lg px-3 py-2 text-sm text-primary-500 hover:text-nzoo-dark"
                >
                  Se déconnecter
                </button>
              </>
            ) : (
              <>
                <Link to="/connexion" className="px-3 py-2 text-[15px] font-medium text-nzoo-dark hover:underline">Se connecter</Link>
                <Link to="/inscription" className="rounded-md bg-gold px-4 py-2 text-[15px] font-semibold text-night hover:bg-gold-dark">
                  Créer un compte
                </Link>
              </>
            )}
          </div>
          <button className="md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
        {open && (
          <div className="border-t border-nzoo-gray/60 bg-night px-4 py-3 md:hidden">
            <nav className="flex flex-col gap-1">{links}</nav>
            <div className="mt-3 flex flex-col gap-2 border-t border-nzoo-gray/60 pt-3">
              {user ? (
                <>
                  <NavItem to="/compte" onClick={close}>Mon compte</NavItem>
                  <button
                    onClick={async () => {
                      close();
                      await signOut();
                      navigate('/');
                    }}
                    className="px-3 py-2 text-left text-sm text-primary-500"
                  >
                    Se déconnecter
                  </button>
                </>
              ) : (
                <>
                  <NavItem to="/connexion" onClick={close}>Se connecter</NavItem>
                  <NavItem to="/inscription" onClick={close}>Créer un compte</NavItem>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="min-h-[100svh] flex-1">{children}</main>

      <footer className="mt-20 bg-gold text-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm text-white/85 sm:grid-cols-3">
          <div>
            <img src="/logo-nzoo-immo-header-white.svg" alt="N'ZOO IMMOBILIER" className="mb-4 h-auto w-[132px]" />
            <p>Logements à la nuit à Kinshasa, vérifiés sur place par notre équipe.</p>
          </div>
          <div className="space-y-2">
            <p className="flex items-center gap-2 font-heading font-semibold text-white">Notre promesse</p>
            <p>Courant, eau, sécurité et accès vérifiés avant la mise en ligne. Le prix affiché est le prix payé. Relogé si l'hôte annule.</p>
            <p><Link to="/garanties" className="underline">Toutes nos garanties</Link></p>
          </div>
          <div className="space-y-2">
            <p className="font-heading font-semibold text-white">Besoin d'aide ?</p>
            {wa ? (
              <a className="inline-flex items-center gap-2 font-medium text-white underline" href={wa} target="_blank" rel="noreferrer">
                <MessageCircle className="h-4 w-4" /> Écrivez-nous sur WhatsApp
              </a>
            ) : (
              <p>Notre équipe à Kinshasa vous répond.</p>
            )}
            <p>Réponse en {settings.support_reply_minutes} minutes environ, {settings.support_hours}.</p>
            <p>
              <Link to="/compte" className="underline">Proposer mon logement</Link>
            </p>
          </div>
        </div>
        <p className="border-t border-white/20 py-5 text-center text-xs text-white/70">
          © {new Date().getFullYear()} nzoo-immo · Kinshasa ·{' '}
          <Link to="/conditions" className="underline">Conditions</Link> ·{' '}
          <Link to="/confidentialite" className="underline">Confidentialité</Link> ·{' '}
          <Link to="/mentions-legales" className="underline">Mentions légales</Link> · Photos de démonstration :{' '}
          <a href="https://www.pexels.com" target="_blank" rel="noreferrer" className="underline">Pexels</a>
        </p>
      </footer>
    </div>
  );
}
