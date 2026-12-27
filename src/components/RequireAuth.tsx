import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { Role } from '../lib/types';
import { Spinner } from './ui';
import HostMfaGate from './HostMfaGate';

/**
 * Protège une page côté interface. La vraie protection est dans la base :
 * même sans cette page, les règles d'accès refusent les données.
 */
export default function RequireAuth({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  if (loading || (user && !profile && roles)) return <Spinner />;
  if (!user) return <Navigate to={`/connexion?suite=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (roles && profile && !roles.includes(profile.role)) return <Navigate to="/compte" replace />;
  // Les hôtes entrent un code de connexion pour l'espace hôte (protège leurs versements)
  if (roles && profile?.role === 'hote') return <HostMfaGate>{children}</HostMfaGate>;
  return <>{children}</>;
}
