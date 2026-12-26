import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getSettings } from '../lib/api';
import { SUPPORT_WHATSAPP } from '../lib/constants';
import type { AppSettings } from '../lib/types';

const DEFAULTS: AppSettings = {
  service_fee_rate: 0,
  host_fee_rate: 0.1,
  payment_hold_minutes: 30,
  usd_to_cdf_rate: null,
  support_whatsapp: '',
  support_hours: '7 h à 22 h, 7 jours sur 7',
  support_reply_minutes: 30,
  issue_window_hours: 2,
  payout_delay_hours: 24,
  airport_pickup_price_usd: null,
};

interface SettingsState {
  settings: AppSettings;
  /** Numéro WhatsApp de l'équipe, chiffres seulement, ou chaîne vide */
  whatsapp: string;
  /** Lien WhatsApp prêt à l'emploi, avec un message prérempli */
  whatsappLink: (text?: string) => string;
  reload: () => Promise<void>;
}

const SettingsContext = createContext<SettingsState | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULTS);

  const reload = useCallback(async () => {
    try {
      const s = await getSettings();
      if (s) setSettings({ ...DEFAULTS, ...s });
    } catch {
      /* on garde les valeurs par défaut */
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo<SettingsState>(() => {
    const whatsapp = (settings.support_whatsapp || SUPPORT_WHATSAPP).replace(/\D/g, '');
    return {
      settings,
      whatsapp,
      whatsappLink: (text?: string) =>
        whatsapp ? `https://wa.me/${whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}` : '',
      reload,
    };
  }, [settings, reload]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSettings(): SettingsState {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings doit être utilisé dans SettingsProvider');
  return ctx;
}
