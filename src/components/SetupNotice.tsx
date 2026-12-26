/** Affiché quand les variables Supabase manquent, au lieu d'un écran blanc. */
export default function SetupNotice() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20">
      <div className="rounded-2xl bg-surface p-8 shadow-medium">
        <h1 className="font-heading text-2xl font-bold">Configuration à terminer</h1>
        <p className="mt-3 text-sm text-primary-700">
          Le site n'est pas encore relié à sa base de données. Ajoutez <code>VITE_SUPABASE_URL</code> et{' '}
          <code>VITE_SUPABASE_ANON_KEY</code> dans les variables d'environnement (fichier <code>.env.local</code> en local, ou
          Vercel &gt; Settings &gt; Environment Variables), puis relancez la construction.
        </p>
      </div>
    </div>
  );
}
