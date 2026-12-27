import { useState } from 'react';
import { isValidPistachioYield, type RegionalNitrogen } from './regionalNitrogen';
import './AlmondNitrogenResult.css';

export default function RegionalNitrogenResult({ result, pistachioYield, onYieldChange, onEditProfile }: {
  result: RegionalNitrogen; pistachioYield: number | null; onYieldChange: (value: number) => void; onEditProfile: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(pistachioYield ? String(pistachioYield) : '');
  const [error, setError] = useState('');
  const save = () => {
    const value = Number(amount.trim().replace(',', '.'));
    if (!isValidPistachioYield(value)) { setError('Dekara kuru kabuklu verimi kontrol et (en fazla 700 kg).'); return; }
    setError(''); onYieldChange(value); setEditing(false);
  };
  return (
    <div className="tp-almond-n">
      <p>{result.intro}</p>
      {result.rows.length ? <dl>{result.rows.map((r, i) => <div key={`${r.label}-${i}`}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl> : null}
      {result.note ? <p>{result.note}</p> : null}
      {result.ask === 'year' ? <button type="button" onClick={onEditProfile}>Dikim yılını ekle</button> : null}
      {result.ask === 'pistachio-yield' ? (editing || pistachioYield === null ? (
        <div className="tp-almond-n-form">
          <label><span>Sulu bahçede beklenen kuru kabuklu verim (kg/da)</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          {error ? <p role="alert" className="tp-almond-n-error">{error}</p> : null}
          <button type="button" onClick={save}>Hesapla</button>
        </div>
      ) : <button type="button" onClick={() => setEditing(true)}>Verimi değiştir</button>) : null}
      {result.source ? <p className="tp-spray-source">{result.source}</p> : null}
    </div>
  );
}
