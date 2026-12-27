// "Kullandım", "Stok ekle" ve "Tarla seç" için alttan açılan pencere.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, X } from 'lucide-react';
import { afterAdd, afterUse, depotAmount, parseAmount, type DepotProduct } from '../services/depotView';
import { depotImage, type DepotField, type DepotSheetMode } from './DepotHome';

export type DepotSheetResult =
  | { mode: 'use'; amount: number; remainingAmount: number; fieldId: string | null; date: string }
  | { mode: 'add'; remainingAmount: number; totalAmount: number; amount: number }
  | { mode: 'fields'; fieldIds: string[] };

const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const TITLE: Record<DepotSheetMode, string> = { use: 'Ne kadar kullandın?', add: 'Ne kadar ekliyorsun?', fields: 'Hangi tarlalar için?' };

export default function DepotSheet({ mode, product, fields, busy, error, onClose, onSave }: {
  mode: DepotSheetMode; product: DepotProduct; fields: DepotField[]; busy: boolean; error: string; onClose: () => void; onSave: (r: DepotSheetResult) => void;
}) {
  const linked = fields.filter((f) => product.fieldIds.includes(f.id));
  const [text, setText] = useState('');
  const [fieldId, setFieldId] = useState<string | null>(linked.length === 1 ? linked[0].id : null);
  const [picked, setPicked] = useState<string[]>(linked.map((f) => f.id));
  const [date, setDate] = useState(localDay);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', key);
    return () => { document.body.style.overflow = before; window.removeEventListener('keydown', key); };
  }, [onClose]);

  const amount = parseAmount(text);
  const used = mode === 'use' ? afterUse(product, amount) : null;
  const added = mode === 'add' ? afterAdd(product, amount) : null;
  const next = mode === 'use' ? used : added?.remainingAmount ?? null;
  const total = added?.totalAmount ?? product.totalAmount;
  const tooMuch = mode === 'use' && amount !== null && used === null;
  const base = mode === 'use' ? product.remainingAmount : product.totalAmount;
  const quick: Array<[string, number]> = mode === 'use' ? [['Çeyreği', .25], ['Yarısı', .5], ['Hepsi', 1]] : [['Yarım', .5], ['1 ambalaj', 1], ['2 ambalaj', 2]];
  const ready = mode === 'fields' || (next !== null && (mode !== 'use' || !fieldId || Boolean(date)));
  const ordered = [...linked, ...fields.filter((f) => !product.fieldIds.includes(f.id))];

  const save = () => {
    if (mode === 'fields') onSave({ mode, fieldIds: picked });
    else if (mode === 'use' && amount !== null && used !== null) onSave({ mode, amount, remainingAmount: used, fieldId, date });
    else if (mode === 'add' && amount !== null && added) onSave({ mode, amount, ...added });
  };

  return createPortal(
    <div className="tp-dps-layer" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <section className="tp-dps" role="dialog" aria-modal="true" aria-label={TITLE[mode]}>
        <header>
          <img src={depotImage(product.category)} alt="" />
          <div><small>{product.productName}</small><h2>{TITLE[mode]}</h2></div>
          <button type="button" onClick={onClose} aria-label="Kapat"><X size={20} aria-hidden="true" /></button>
        </header>

        <div className="tp-dps-body">
          {mode !== 'fields' ? (
            <>
              <div className="tp-dps-quick">
                {quick.map(([label, k]) => {
                  const value = Math.round(base * k * 1000) / 1000;
                  return <button type="button" key={label} disabled={!(value > 0)} className={amount === value ? 'is-on' : undefined} onClick={() => setText(String(value).replace('.', ','))}><b>{label}</b><small>{depotAmount(value)} {product.unit}</small></button>;
                })}
              </div>
              <label className="tp-dps-amount"><span>Ya da miktarı yaz</span><div><input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="0" aria-invalid={tooMuch} /><i>{product.unit}</i></div></label>
              {tooMuch ? <p className="tp-dps-error" role="alert">Depoda {depotAmount(product.remainingAmount)} {product.unit} var, daha fazlası düşülemez.</p> : (
                <div className={`tp-dps-result${next === null ? ' is-wait' : ''}`}>
                  <div><small>Şu an</small><b>{depotAmount(product.remainingAmount)} {product.unit}</b></div>
                  <ArrowRight size={20} aria-hidden="true" />
                  <div><small>Kalacak</small><b>{next === null ? '—' : `${depotAmount(next)} ${product.unit}`}</b></div>
                  <span aria-hidden="true"><i style={{ width: `${total > 0 ? Math.min(100, ((next ?? product.remainingAmount) / total) * 100) : 0}%` }} /></span>
                </div>
              )}
            </>
          ) : null}

          {mode !== 'add' && ordered.length ? (
            <div className="tp-dps-fields">
              {mode === 'use' ? <h3>Hangi tarlada?</h3> : null}
              <div>
                {ordered.map((f) => {
                  const on = mode === 'use' ? fieldId === f.id : picked.includes(f.id);
                  return (
                    <button type="button" key={f.id} aria-pressed={on} className={on ? 'is-on' : undefined}
                      onClick={() => (mode === 'use' ? setFieldId(on ? null : f.id) : setPicked(on ? picked.filter((x) => x !== f.id) : [...picked, f.id]))}>
                      <span>{on ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : null}</span><div><b>{f.name}</b>{f.crop ? <small>{f.crop}</small> : null}</div>
                    </button>
                  );
                })}
              </div>
              {mode === 'use' ? (fieldId
                ? <label className="tp-dps-date"><span>Tarla Defteri’ne {product.category === 'ilac' ? 'ilaçlama' : 'gübreleme'} olarak yazılacak</span><input type="date" value={date} max={localDay()} onChange={(e) => setDate(e.target.value)} aria-label="İşlem tarihi" /></label>
                : <p>Tarla seçersen Tarla Defteri’ne de yazılır.</p>) : null}
            </div>
          ) : null}
          {error ? <p className="tp-dps-error" role="alert">{error}</p> : null}
        </div>

        <footer><button type="button" disabled={!ready || busy} onClick={save}>{busy ? 'Kaydediliyor…' : mode === 'use' ? 'Stoktan düş' : mode === 'add' ? 'Stoğa ekle' : 'Kaydet'}</button></footer>
      </section>
    </div>,
    document.body,
  );
}
