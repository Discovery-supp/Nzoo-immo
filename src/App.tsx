import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import RequireAuth from './components/RequireAuth';
import SetupNotice from './components/SetupNotice';
import { Spinner } from './components/ui';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { SettingsProvider } from './context/SettingsContext';
import { isConfigured } from './lib/supabase';
import HomePage from './pages/HomePage';

const SearchPage = lazy(() => import('./pages/SearchPage'));
const ListingPage = lazy(() => import('./pages/ListingPage'));
const BookingPage = lazy(() => import('./pages/BookingPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const TripsPage = lazy(() => import('./pages/TripsPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const HostDashboard = lazy(() => import('./pages/host/HostDashboard'));
const ListingEditor = lazy(() => import('./pages/host/ListingEditor'));
const AdminPage = lazy(() => import('./pages/admin/AdminPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const ReceiptPage = lazy(() => import('./pages/ReceiptPage'));
const GuaranteesPage = lazy(() => import('./pages/GuaranteesPage'));
const TermsPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.TermsPage })));
const PrivacyPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPage })));
const LegalNoticePage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.LegalNoticePage })));
const LoginPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.SignupPage })));
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.ResetPasswordPage })));
const AuthCallbackPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.AuthCallbackPage })));

export default function App() {
  if (!isConfigured) return <SetupNotice />;

  return (
    <>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
          <SettingsProvider>
          <ToastProvider>
            <Layout>
              <Suspense fallback={<Spinner />}>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/logements" element={<SearchPage />} />
                  <Route path="/logements/:id" element={<ListingPage />} />
                  <Route path="/logements/:id/reserver" element={<CheckoutPage />} />
                  <Route path="/garanties" element={<GuaranteesPage />} />
                  <Route path="/conditions" element={<TermsPage />} />
                  <Route path="/confidentialite" element={<PrivacyPage />} />
                  <Route path="/mentions-legales" element={<LegalNoticePage />} />
                  <Route path="/connexion" element={<LoginPage />} />
                  <Route path="/inscription" element={<SignupPage />} />
                  <Route path="/mot-de-passe-oublie" element={<ForgotPasswordPage />} />
                  <Route path="/nouveau-mot-de-passe" element={<RequireAuth><ResetPasswordPage /></RequireAuth>} />
                  <Route path="/auth/callback" element={<AuthCallbackPage />} />
                  <Route path="/compte" element={<AccountPage />} />
                  <Route path="/mes-voyages" element={<RequireAuth><TripsPage /></RequireAuth>} />
                  <Route path="/reservations/:id" element={<RequireAuth><BookingPage /></RequireAuth>} />
                  <Route path="/reservations/:id/recu" element={<RequireAuth><ReceiptPage /></RequireAuth>} />
                  <Route path="/hote" element={<RequireAuth roles={['hote', 'admin']}><HostDashboard /></RequireAuth>} />
                  <Route path="/hote/logements/:id" element={<RequireAuth roles={['hote', 'admin']}><ListingEditor /></RequireAuth>} />
                  <Route path="/admin" element={<RequireAuth roles={['admin']}><AdminPage /></RequireAuth>} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </Layout>
          </ToastProvider>
          </SettingsProvider>
        </AuthProvider>
      </BrowserRouter>
    </>
  );
}
