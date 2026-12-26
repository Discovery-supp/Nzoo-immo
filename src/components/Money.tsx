import { useSettings } from '../context/SettingsContext';
import { formatCdf, formatUsd } from '../lib/format';

/** Montant en dollars, avec l'équivalent en francs congolais quand l'équipe a réglé le taux. */
export function Money({ usd, className = '', cdfClassName = 'text-xs font-normal text-primary-500' }: { usd: number; className?: string; cdfClassName?: string }) {
  const { settings } = useSettings();
  const rate = settings.usd_to_cdf_rate;
  return (
    <span className={className}>
      {formatUsd(usd)}
      {rate ? <span className={cdfClassName}> ≈ {formatCdf(usd * rate)}</span> : null}
    </span>
  );
}
