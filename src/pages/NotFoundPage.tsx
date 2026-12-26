import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-heading text-3xl font-bold">Page introuvable</h1>
      <p className="mt-2 text-primary-600">Cette adresse ne mène nulle part.</p>
      <Link to="/" className="mt-6 inline-flex rounded-xl bg-nzoo-dark px-5 py-3 text-sm font-semibold text-white">Retour à l'accueil</Link>
    </div>
  );
}
