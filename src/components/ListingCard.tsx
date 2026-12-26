import { Link } from 'react-router-dom';
import { Home, Star } from 'lucide-react';
import type { Listing, ReviewStats } from '../lib/types';
import { PROPERTY_TYPES } from '../lib/constants';
import { formatUsd, plural } from '../lib/format';
import { allInNightly, estimateTotal } from '../lib/pricing';
import { photoUrl } from '../lib/supabase';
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

  const details = [
    `${listing.max_guests} pers.`,
    reliablePower ? 'courant assuré' : null,
    listing.has_wifi && listing.wifi_mbps != null ? `Wi-Fi ${listing.wifi_mbps} Mb/s` : null,
    listing.verified_at ? 'vérifié sur place' : null,
  ].filter(Boolean).join(' · ');

  return (
    <Link to={`/logements/${listing.id}${query}`} className="group block">
      <div className="aspect-[4/3] overflow-hidden rounded-md bg-primary-50">
        {cover ? (
          <img src={photoUrl(cover.storage_path)} alt={listing.title} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-primary-300">
            <Home className="h-10 w-10" />
          </div>
        )}
      </div>
      <div className="mt-2.5 space-y-0.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-1 font-sans text-base font-semibold group-hover:underline">{listing.title}</h3>
          {stats && stats.review_count > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 text-sm">
              <Star className="h-3.5 w-3.5 fill-nzoo-dark text-nzoo-dark" /> {stats.avg_rating.toFixed(1)}
              <span className="text-primary-500">({stats.review_count})</span>
            </span>
          )}
        </div>
        <p className="text-[15px] text-primary-600">
          {PROPERTY_TYPES[listing.property_type]} à {listing.commune}
          {listing.quartier && listing.quartier !== listing.commune ? `, ${listing.quartier}` : ''}
        </p>
        <p className="text-sm text-primary-500">{details}</p>
        {stay ? (
          <p className="pt-1 text-[15px]">
            <Money usd={estimateTotal(listing, stay, settings.service_fee_rate)} className="font-semibold" />
            <span className="text-primary-600"> pour {plural(stay, 'nuit', 'nuits')}, tout compris</span>
          </p>
        ) : (
          <p className="pt-1 text-[15px]">
            <span className="font-semibold">{formatUsd(allInNightly(listing, settings.service_fee_rate))}</span>
            <span className="text-primary-600"> la nuit, ménage compris</span>
          </p>
        )}
      </div>
    </Link>
  );
}
