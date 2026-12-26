import { Link } from 'react-router-dom';
import { BadgeCheck, Zap, Users, Home, Star, Wifi } from 'lucide-react';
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

  return (
    <Link
      to={`/logements/${listing.id}${query}`}
      className="group block rounded-3xl bg-surface p-3 transition hover:-translate-y-0.5 hover:shadow-medium"
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-primary-50">
        {cover ? (
          <img src={photoUrl(cover.storage_path)} alt={listing.title} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex h-full items-center justify-center text-primary-300">
            <Home className="h-10 w-10" />
          </div>
        )}
        {listing.verified_at && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-surface/95 px-3 py-1 text-xs font-semibold text-kin-green shadow">
            <BadgeCheck className="h-3.5 w-3.5" /> Vérifié sur place
          </span>
        )}
      </div>
      <div className="space-y-1.5 px-2 pb-2 pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-gold">
            {PROPERTY_TYPES[listing.property_type]} · {listing.commune}
            {listing.quartier ? `, ${listing.quartier}` : ''}
          </p>
          {stats && stats.review_count > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold">
              <Star className="h-3.5 w-3.5 fill-nzoo-sun text-nzoo-sun" /> <span>{stats.avg_rating.toFixed(1)}</span> <span className="font-normal text-primary-500">({stats.review_count})</span>
            </span>
          )}
        </div>
        <h3 className="line-clamp-1 font-heading text-xl font-bold group-hover:text-gold">{listing.title}</h3>
        <div className="flex flex-wrap gap-3 text-xs text-primary-600">
          <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {listing.max_guests} pers.</span>
          {reliablePower && (
            <span className="inline-flex items-center gap-1 text-emerald-700"><Zap className="h-3.5 w-3.5" /> Courant assuré</span>
          )}
          {listing.has_wifi && listing.wifi_mbps != null && (
            <span className="inline-flex items-center gap-1"><Wifi className="h-3.5 w-3.5" /> {listing.wifi_mbps} Mb/s</span>
          )}
        </div>
        {stay ? (
          <p className="pt-1 text-sm">
            <Money usd={estimateTotal(listing, stay, settings.service_fee_rate)} className="text-base font-bold" />
            <span className="block text-xs text-primary-500">tout compris pour {plural(stay, 'nuit', 'nuits')}</span>
          </p>
        ) : (
          <p className="pt-1 text-sm">
            <span className="text-base font-bold">{formatUsd(allInNightly(listing, settings.service_fee_rate))}</span>
            <span className="text-primary-500"> / nuit, ménage compris</span>
          </p>
        )}
      </div>
    </Link>
  );
}
