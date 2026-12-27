import { Link } from 'react-router-dom';
import { Award, Home, Star } from 'lucide-react';
import type { Listing, ReviewStats } from '../lib/types';
import { PROPERTY_TYPES } from '../lib/constants';
import { formatUsd, plural } from '../lib/format';
import { allInNightly, estimateTotal } from '../lib/pricing';
import { photoSrcSet, photoUrl } from '../lib/supabase';
import { useSettings } from '../context/SettingsContext';
import { Money } from './Money';

export default function ListingCard({
  listing,
  query = '',
  stats,
  nights,
}: {
  listing: Listing;
  query?: string;
  stats?: ReviewStats;
  nights?: number;
}) {
  const { settings } = useSettings();
  const cover = listing.listing_photos?.[0];
  const reliablePower = listing.snel_hours_per_day === 24 || listing.has_generator || listing.has_solar;
  const stay = nights && nights >= listing.min_nights ? nights : 0;

  const isDemo = listing.title.startsWith('(Démo)');
  const displayTitle = isDemo ? listing.title.replace(/^\(Démo\)\s*/, '') : listing.title;
  const details = [
    `${listing.max_guests} pers.`,
    reliablePower ? 'courant assuré' : null,
    listing.has_wifi && listing.wifi_mbps != null ? `Wi-Fi ${listing.wifi_mbps} Mb/s` : null,
  ].filter(Boolean).join(' · ');

  return (
    <Link to={`/logements/${listing.id}${query}`} className="group flex flex-col overflow-hidden rounded-xl bg-surface shadow-soft transition-shadow hover:shadow-medium">
      <div className="aspect-[4/3] overflow-hidden bg-primary-50">
        {cover ? (
          <img
            src={photoUrl(cover.storage_path, 640)}
            srcSet={photoSrcSet(cover.storage_path, [400, 640, 800]) || undefined}
            sizes="(min-width: 1024px) 300px, (min-width: 640px) 45vw, 92vw"
            alt={listing.title}
            loading="lazy"
            decoding="async"
            width={640}
            height={480}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-primary-300">
            <Home className="h-10 w-10" />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {listing.host_level === 'excellent' && (
              <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                <Award className="h-3 w-3" /> Hôte excellent
              </span>
            )}
            <h3 className="line-clamp-2 text-[18px] leading-snug">{displayTitle}</h3>
          </div>
          {stats && stats.review_count > 0 && (
            <span className="mt-1 inline-flex shrink-0 items-center gap-1 text-sm">
              <Star className="h-3.5 w-3.5 fill-gold-light text-gold-light" /> {stats.avg_rating.toFixed(1)}
              <span className="text-primary-500">({stats.review_count})</span>
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-primary-500">
          {isDemo && <span className="mr-1.5 rounded bg-primary-50 px-1.5 py-0.5 text-xs font-medium text-primary-600">Démo</span>}
          {PROPERTY_TYPES[listing.property_type]} à {listing.commune}
          {listing.quartier && listing.quartier !== listing.commune ? `, ${listing.quartier}` : ''} · {details}
        </p>
        {listing.description && <p className="mt-2 line-clamp-2 text-[15px] text-primary-600">{listing.description}</p>}
        <div className="mt-auto pt-4">
          {stay ? (
            <p>
              <Money usd={estimateTotal(listing, stay, settings.service_fee_rate)} className="text-2xl font-semibold" />
              <span className="text-sm text-primary-500"> pour {plural(stay, 'nuit', 'nuits')}, tout compris</span>
            </p>
          ) : (
            <p>
              <span className="text-2xl font-semibold">{formatUsd(allInNightly(listing, settings.service_fee_rate))}</span>
              <span className="text-sm text-primary-500"> par nuit, ménage compris</span>
            </p>
          )}
          <span className="mt-3 inline-flex rounded-md bg-gold px-5 py-2.5 text-sm font-semibold text-white group-hover:bg-gold-dark">
            Voir les détails
          </span>
        </div>
      </div>
    </Link>
  );
}
