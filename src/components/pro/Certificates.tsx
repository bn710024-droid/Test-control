import { useRef, useState } from 'react';
import { messageOf } from '../../lib/api';
import { EMPTY_CERTIFICATE } from '../../lib/proForm';
import { useToast } from '../../contexts/ToastContext';
import { Field, GhostButton, Switch } from '../ui';
import { readPhoto } from '../PhotoPost';
import { sendFile } from './ProParts';
import { PRO_LIMITS, certificateLive, type ProCertificate } from '../../../shared/pro.js';

/** Certificats d'un produit : image du document, numéro, titulaire, date de fin. Le client appuie pour l'afficher. */
export function CertificatesEditor({ list, onChange, err }: { list: ProCertificate[]; onChange: (v: ProCertificate[]) => void; err: (path: string) => string | undefined }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState(0);
  const [busy, setBusy] = useState<number | null>(null);
  const patch = (i: number, p: Partial<ProCertificate>) => onChange(list.map((c, k) => (k === i ? { ...c, ...p } : c)));

  const addImage = async (file?: File) => {
    if (!file) return;
    setBusy(target);
    try {
      // Grand format : le client doit pouvoir lire le document.
      const shot = await readPhoto(file, 2400);
      patch(target, { image: await sendFile('photo', shot.blob as Blob, shot.blob?.type || 'image/webp') });
    } catch (e) {
      toast(messageOf(e), { tone: 'error' });
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="mt-3">
      {list.length === 0 && <p className="text-[13.5px] leading-5 text-fg-dim">Aucun certificat : rien ne s’affiche chez le client.</p>}
      {list.map((c, i) => (
        <div key={i} data-certificat={i} className="mt-2.5 rounded-[20px] border border-line-strong bg-black/15 p-3.5">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                setTarget(i);
                input.current?.click();
              }}
              disabled={busy !== null}
              aria-label={c.image ? `Remplacer l’image du certificat ${c.name}` : `Ajouter l’image du certificat ${c.name}`}
              className="press grid h-[92px] w-[68px] shrink-0 place-items-center overflow-hidden rounded-[8px] border border-dashed border-leaf/60 text-center text-[12px] font-bold leading-4 text-leaf"
            >
              {busy === i ? <span className="spinner" style={{ width: 18, height: 18 }} /> : c.image ? <img src={c.image} alt="" className="h-full w-full bg-white object-contain" /> : '+ Image'}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold">{c.name || 'Nouveau certificat'}</p>
              <p className="mt-0.5 text-[13px] leading-[18px] text-fg-dim">
                {!c.shown ? 'Caché : le client ne le voit pas.' : !certificateLive(c) && c.until ? 'Expiré : le client ne le voit plus.' : c.image ? 'Le client appuie pour l’afficher en grand.' : 'Sans image : le client voit le nom, sans document à ouvrir.'}
              </p>
            </div>
            <Switch checked={c.shown} onChange={(v) => patch(i, { shown: v })} label={`Montrer le certificat ${c.name}`} />
          </div>
          <Field label="Nom" value={c.name} maxLength={PRO_LIMITS.certName} placeholder="GlobalG.A.P" onValue={(v) => patch(i, { name: v })} error={err(`pro.certificates.${i}.name`)} />
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Numéro" optional compact value={c.number} maxLength={PRO_LIMITS.certNumber} onValue={(v) => patch(i, { number: v })} />
            <Field label="Valable jusqu’au" optional compact type="date" value={c.until ?? ''} onValue={(v) => patch(i, { until: v || null })} />
          </div>
          <Field label="Au nom de" optional value={c.holder} maxLength={PRO_LIMITS.certHolder} placeholder="Société ou producteur inscrit sur le document" onValue={(v) => patch(i, { holder: v })} />
          <button type="button" onClick={() => onChange(list.filter((_, k) => k !== i))} className="press mt-1 min-h-11 px-1 text-[13.5px] font-bold text-danger">
            Retirer ce certificat
          </button>
        </div>
      ))}
      <GhostButton compact tone="leaf" label="Ajouter un certificat" className="mt-3" disabled={list.length >= PRO_LIMITS.certificates} onClick={() => onChange([...list, { ...EMPTY_CERTIFICATE }])} />
      <input ref={input} type="file" accept="image/png,image/webp,image/jpeg" className="sr-only" tabIndex={-1} aria-label="Choisir l’image du certificat" onChange={(e) => addImage(e.target.files?.[0])} />
    </div>
  );
}
