import type { ReactNode } from 'react';
import { Zap, Droplets, Wifi, Shield, CloudRain, BadgeCheck, Sun, Fuel } from 'lucide-react';
import type { Listing } from '../lib/types';
import { RAINY_ACCESS, SECURITY_FEATURES, WATER_SOURCES } from '../lib/constants';
import { formatDateTime } from '../lib/format';

function Row({ icon, title, value, good }: { icon: ReactNode; title: string; value: string; good?: boolean }) {
  return (
    <div className="flex gap-3">
      <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${good ? 'bg-emerald-50 text-emerald-700' : 'bg-primary-50 text-nzoo-dark'}`}>
        {icon}
      </div>
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-sm text-primary-600">{value}</p>
      </div>
    </div>
  );
}

/** La « réalité sur place » : ce que l'équipe a constaté pendant sa visite. */
export default function RealityCard({ listing }: { listing: Listing }) {
  const hours = listing.snel_hours_per_day;
  const backups = [listing.has_generator && 'groupe électrogène', listing.has_solar && 'panneaux solaires'].filter(Boolean);
  const power =
    hours === null
      ? 'Non renseigné'
      : `SNEL environ ${hours} h par jour${backups.length ? `, plus ${backups.join(' et ')}` : ', sans secours'}`;
  const powerGood = hours === 24 || backups.length > 0;

  const water = listing.water_source
    ? `${WATER_SOURCES[listing.water_source]}${listing.has_water_tank ? ', avec réservoir' : ''}`
    : 'Non renseigné';

  const security = listing.security_features.length
    ? listing.security_features.map((s) => SECURITY_FEATURES[s] ?? s).join(', ')
    : 'Non renseigné';

  return (
    <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-soft">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-bold">La réalité sur place</h2>
        {listing.verified_at ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
            <BadgeCheck className="h-4 w-4" /> Vérifié le {formatDateTime(listing.verified_at).split(' ')[0]}
          </span>
        ) : (
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">Visite de vérification à venir</span>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Row
          icon={backups.length ? (listing.has_solar ? <Sun className="h-4 w-4" /> : <Fuel className="h-4 w-4" />) : <Zap className="h-4 w-4" />}
          title="Courant"
          value={power}
          good={powerGood}
        />
        <Row icon={<Droplets className="h-4 w-4" />} title="Eau" value={water} good={listing.has_water_tank || listing.water_source === 'forage'} />
        <Row icon={<Shield className="h-4 w-4" />} title="Sécurité" value={security} good={listing.security_features.includes('gardien')} />
        <Row
          icon={<CloudRain className="h-4 w-4" />}
          title="Accès en saison des pluies"
          value={listing.rainy_season_access ? RAINY_ACCESS[listing.rainy_season_access] : 'Non renseigné'}
          good={listing.rainy_season_access === 'facile'}
        />
        <Row icon={<Wifi className="h-4 w-4" />} title="Internet" value={listing.has_wifi ? 'Wi-Fi sur place' : 'Pas de Wi-Fi'} good={listing.has_wifi} />
      </div>
    </section>
  );
}
