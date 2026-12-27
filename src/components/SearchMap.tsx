import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Listing } from '../lib/types';
import { approxPosition } from '../lib/geo';
import { allInNightly } from '../lib/pricing';
import { formatUsd } from '../lib/format';
import { photoUrl } from '../lib/supabase';
import { useSettings } from '../context/SettingsContext';

function priceIcon(label: string, active: boolean) {
  return L.divIcon({
    className: '',
    html: `<span class="nzoo-pin${active ? ' nzoo-pin-active' : ''}">${label}</span>`,
    iconSize: undefined,
    iconAnchor: [28, 16],
  });
}

function fit(map: L.Map, points: [number, number][]) {
  if (!points.length) return;
  if (points.length === 1) map.setView(points[0], 14);
  else map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 14 });
}

/** Cadre les pastilles, et recadre quand la carte change de taille (mobile : elle est cachée au départ) */
function FitBounds({ points, watch }: { points: [number, number][]; watch: unknown }) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => {
      map.invalidateSize();
      fit(map, points);
    }, 60);
    return () => clearTimeout(t);
  }, [map, points, watch]);
  return null;
}

export default function SearchMap({
  listings,
  activeId,
  onActive,
  query,
  watch,
}: {
  listings: Listing[];
  activeId: string | null;
  onActive: (id: string | null) => void;
  query: string;
  /** Change quand la carte devient visible (mobile), pour recalculer sa taille */
  watch?: unknown;
}) {
  const { settings } = useSettings();
  const items = useMemo(
    () => listings.map((l) => ({ l, pos: approxPosition(l), price: allInNightly(l, settings.service_fee_rate) })),
    [listings, settings.service_fee_rate],
  );
  const points = useMemo(() => items.map((i) => i.pos), [items]);

  return (
    <MapContainer center={[-4.33, 15.31]} zoom={12} scrollWheelZoom className="h-full w-full" attributionControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds points={points} watch={watch} />
      {items.map(({ l, pos, price }) => {
        const label = formatUsd(price).replace(',00', '').replace(/\s?\$US/, ' $');
        const cover = l.listing_photos?.[0];
        const title = l.title.replace(/^\(Démo\)\s*/, '');
        return (
          <Marker
            key={l.id}
            position={pos}
            icon={priceIcon(label, activeId === l.id)}
            zIndexOffset={activeId === l.id ? 1000 : 0}
            eventHandlers={{ mouseover: () => onActive(l.id), mouseout: () => onActive(null) }}
          >
            <Popup minWidth={220} maxWidth={240}>
              <Link to={`/logements/${l.id}${query}`} className="block text-nzoo-dark no-underline">
                {cover && <img src={photoUrl(cover.storage_path, 480)} alt="" className="mb-2 h-28 w-full rounded-md object-cover" />}
                <span className="block font-heading text-sm font-semibold leading-snug">{title}</span>
                <span className="block text-xs text-primary-600">{l.commune}{l.quartier ? `, ${l.quartier}` : ''} · position approximative</span>
                <span className="mt-1 block text-sm"><b>{formatUsd(price)}</b> par nuit, ménage compris</span>
              </Link>
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
