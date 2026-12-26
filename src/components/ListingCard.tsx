import { Link } from 'react-router-dom';
import { BadgeCheck, Zap, Users, Home } from 'lucide-react';
import type { Listing } from '../lib/types';
import { PROPERTY_TYPES } from '../lib/constants';
import { formatUsd } from '../lib/format';
import { photoUrl } from '../lib/supabase';

export default function ListingCard({ listing, query = '' }: { listing: Listing; query?: string }) {
  const cover = listing.listing_photos?.[0];
  const reliablePower = listing.snel_hours_per_day === 24 || listing.has_generator || listing.has_solar;

  return (
    <Link
      to={`/logements/${listing.id}${query}`}
      className="group block overflow-hidden rounded-2xl bg-white shadow-soft transition hover:-translate-y-0.5 hover:shadow-medium"
    >
      <div className="relative aspect-[4/3] bg-primary-50">
        {cover ? (
          <img src={photoUrl(cover.storage_path)} alt={listing.title} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-primary-300">
            <Home className="h-10 w-10" />
          </div>
        )}
        {listing.verified_at && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-emerald-800 shadow">
            <BadgeCheck className="h-3.5 w-3.5" /> Vérifié sur place
          </span>
        )}
      </div>
      <div className="space-y-1.5 p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-primary-500">
          {PROPERTY_TYPES[listing.property_type]} · {listing.commune}
          {listing.quartier ? `, ${listing.quartier}` : ''}
        </p>
        <h3 className="line-clamp-1 font-heading font-semibold group-hover:underline">{listing.title}</h3>
        <div className="flex flex-wrap gap-3 text-xs text-primary-600">
          <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {listing.max_guests} pers.</span>
          {reliablePower && (
            <span className="inline-flex items-center gap-1 text-emerald-700"><Zap className="h-3.5 w-3.5" /> Courant assuré</span>
          )}
        </div>
        <p className="pt-1 text-sm">
          <span className="text-base font-bold">{formatUsd(listing.price_per_night_usd)}</span>
          <span className="text-primary-500"> / nuit</span>
        </p>
      </div>
    </Link>
  );
}
