import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { plural } from '../lib/format';
import { Switch } from './ui';

/** « Prévenir les clients » : une notification sur le téléphone de ceux qui les ont acceptées. */
export function NotifyToggle({ checked, onChange, when }: { checked: boolean; onChange: (v: boolean) => void; /** Quand elle partira. */ when: string }) {
  const [state, setState] = useState<{ key: string | null; devices?: number } | null>(null);
  useEffect(() => {
    let alive = true;
    api<{ key: string | null; devices?: number }>('/api/publications?push=equipe')
      .then((r) => alive && setState(r))
      .catch(() => alive && setState({ key: null }));
    return () => {
      alive = false;
    };
  }, []);
  const off = state !== null && !state.key;
  return (
    <div className="mt-4 flex items-center gap-3 rounded-2xl bg-black/25 p-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold leading-5">Prévenir les clients</p>
        <p className="mt-0.5 text-[13px] leading-[18px] text-fg-dim">
          {off
            ? 'Pas encore disponible : les clés de notification ne sont pas réglées chez l’hébergeur.'
            : checked
              ? `Notification ${when}${state?.devices !== undefined ? `, à ${plural(state.devices, 'téléphone', 'téléphones')}` : ''}. Elle ne pourra pas être rappelée.`
              : 'À garder pour les vraies bonnes affaires : trop de notifications, et les clients les coupent.'}
        </p>
      </div>
      <Switch checked={checked && !off} disabled={off} onChange={onChange} label="Prévenir les clients" />
    </div>
  );
}
