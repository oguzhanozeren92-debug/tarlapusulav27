import { useState } from 'react';

/** Beklenen verim girişi; kapalıyken tek düğme. Kayıt geçersizse onSave hata metni döndürür. */
export default function YieldEditor({ label, initial, startOpen = false, kernel, onSave }: {
  label: string; initial: string; startOpen?: boolean;
  kernel?: { kind: 'ic' | 'kabuklu'; pct: string };
  onSave: (value: { amount: number; kind: 'ic' | 'kabuklu'; pct: number | null }) => string | null;
}) {
  const [open, setOpen] = useState(startOpen);
  const [amount, setAmount] = useState(initial);
  const [kind, setKind] = useState<'ic' | 'kabuklu'>(kernel?.kind ?? 'kabuklu');
  const [pct, setPct] = useState(kernel?.pct ?? '');
  const [error, setError] = useState('');
  const parse = (v: string) => (v.trim() ? Number(v.trim().replace(',', '.')) : NaN);

  if (!open) return <button type="button" onClick={() => setOpen(true)}>{initial ? 'Verimi değiştir' : 'Verimimi gir'}</button>;
  const save = () => {
    const message = onSave({ amount: parse(amount), kind, pct: kernel && kind === 'kabuklu' ? parse(pct) : null });
    setError(message ?? '');
    if (!message) setOpen(false);
  };
  return (
    <div className="tp-n-form">
      {kernel ? (
        <div className="tp-n-kind" role="group" aria-label="Verim türü">
          <button type="button" aria-pressed={kind === 'ic'} onClick={() => setKind('ic')}>İç badem</button>
          <button type="button" aria-pressed={kind === 'kabuklu'} onClick={() => setKind('kabuklu')}>Kabuklu</button>
        </div>
      ) : null}
      <label><span>{label}</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      {kernel && kind === 'kabuklu' ? <label><span>100 kg kabukludan kaç kg iç çıkıyor?</span><input inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} /></label> : null}
      {error ? <p role="alert" className="tp-n-error">{error}</p> : null}
      <button type="button" className="is-primary" onClick={save}>Hesapla</button>
    </div>
  );
}
