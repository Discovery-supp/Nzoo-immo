# nzoo-immo — logements à la nuit à Kinshasa

Location courte durée façon Airbnb, avec trois différences :

1. **Vérifié sur place** : chaque logement est visité par l'équipe avant d'être publié (courant SNEL et secours, eau, sécurité, accès en saison des pluies). Le voyageur voit cette « réalité sur place » avant de réserver.
2. **Prix final affiché** : nuits + ménage + frais de service, calculés par la base, jamais par le navigateur.
3. **Mobile money** : paiement par CinetPay, ouvert et vérifié côté serveur.

Cette branche (`courte-duree`) remplace l'ancienne appli de coworking, qui reste sur `master`.

## Pile

- React 18, Vite, TypeScript, Tailwind, React Router
- Supabase : Auth (e-mail + mot de passe, Google), base Postgres avec règles d'accès (RLS), stockage des photos, 2 fonctions serveur
- CinetPay pour le mobile money
- Hébergement : Cloudflare Pages (projet `nzoo-immo`, branche `courte-duree`) ; `vercel.json` reste prêt pour Vercel

## Parcours

| Qui | Ce qu'il fait |
| --- | --- |
| Voyageur | Cherche par commune, dates, nombre de personnes ; filtre « courant assuré » ; réserve ; paie par mobile money ; voit l'adresse et le contact de l'hôte une fois le paiement reçu |
| Hôte | Passe en mode hôte depuis son compte ; décrit le logement, la réalité sur place, l'adresse privée, les photos, les jours fermés ; demande la visite de vérification |
| Équipe (admin) | Valide ou refuse les logements après visite ; suit les réservations ; peut confirmer un paiement reçu hors ligne |

## Sécurité (ce qui a changé par rapport à l'ancienne version)

- Connexion par **Supabase Auth** : plus de mot de passe vérifié dans le navigateur, plus de compte admin par défaut.
- **Rôles** (`voyageur`, `hote`, `admin`) dans la table `profiles`. Un voyageur peut devenir hôte seul ; seul un admin peut nommer un admin.
- **Règles d'accès sur chaque table** : un visiteur ne voit que les logements publiés ; l'adresse exacte n'est visible qu'après paiement ; un hôte ne peut pas publier lui-même.
- **Réservation et prix** par fonctions SQL (`create_booking`, `quote_booking`). Deux réservations ne peuvent pas se chevaucher (contrainte en base).
- **Paiement** : la clé CinetPay ne quitte jamais le serveur. Une réservation n'est confirmée qu'après vérification de la transaction auprès de CinetPay.
- Aucune clé dans le code. Les anciennes clés CinetPay et Resend restent visibles dans l'historique de `master` : **il faut les changer** chez CinetPay et Resend.

## Mise en route

### 1. Base Supabase

Une base neuve est le plus simple. Avec la CLI Supabase :

```bash
supabase link --project-ref <ref-du-projet>
supabase db push            # applique supabase/migrations
supabase functions deploy create-payment
supabase functions deploy cinetpay-notify --no-verify-jwt
```

Ou bien copiez le contenu de `supabase/migrations/20261226000000_courte_duree.sql` dans Supabase > SQL Editor et exécutez-le.

Créez ensuite votre compte sur le site, puis donnez-vous le rôle admin dans SQL Editor :

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'votre@email');
```

Pour libérer automatiquement les dates non payées, activez l'extension `pg_cron` puis exécutez la ligne en commentaire à la fin de la migration.

### 2. Secrets des fonctions serveur

Dans Supabase > Edge Functions > Secrets :

| Nom | Valeur |
| --- | --- |
| `CINETPAY_API_KEY` | Nouvelle clé API CinetPay |
| `CINETPAY_SITE_ID` | Identifiant du site CinetPay |
| `CINETPAY_CURRENCY` | `USD` ou `CDF` (à confirmer avec CinetPay pour la RDC) |
| `USD_TO_CDF_RATE` | Taux utilisé si la devise est `CDF` |
| `SITE_URL` | Adresse du site, par exemple `https://nzoo-immo.vercel.app` |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont fournis automatiquement par Supabase.

Dans le compte CinetPay, l'adresse de notification est :
`https://<ref-du-projet>.supabase.co/functions/v1/cinetpay-notify`

### 3. Connexion

Dans Supabase > Authentication > URL Configuration : mettez l'adresse du site dans *Site URL* et ajoutez `https://<site>/auth/callback` dans *Redirect URLs*. Pour Google, activez le fournisseur dans Authentication > Providers.

### 4. Site

```bash
cp .env.example .env.local   # puis remplissez les valeurs
npm install
npm run dev
```

Le site d'essai tourne sur Cloudflare Pages : https://nzoo-immo.pages.dev. Chaque envoi sur la branche `courte-duree` le reconstruit (commande `npm run build`, dossier `dist`, `NODE_VERSION` 22). Les variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` et, si besoin, `VITE_SUPPORT_WHATSAPP` se règlent dans Cloudflare > Workers & Pages > nzoo-immo > Settings > Variables.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Site en local |
| `npm run typecheck` | Vérification des types |
| `npm run lint` | Relecture automatique du code |
| `npm run build` | Construction pour la mise en ligne |

## À faire ensuite

- Avis des voyageurs après le séjour
- E-mails ou WhatsApp de confirmation (réservation payée, rappel d'arrivée)
- Carte des logements
- Versement aux hôtes et suivi des commissions
- Remboursement des annulations
- Version anglaise pour la diaspora et les missions
