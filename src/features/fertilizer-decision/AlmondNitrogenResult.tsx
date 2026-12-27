import { useState } from 'react';
import { toKernelYield, type AlmondNitrogen, type AlmondYieldInput } from './almondNitrogen';
import './AlmondNitrogenResult.css';

const parse = (v: string) => (v.trim() ? Number(v.trim().replace(',', '.')) : null);
const kg = (v: number) => Math.round(v).toLocaleString('tr-TR');
const total = (v: number) => kg(v >= 100 ? Math.round(v / 10) * 10 : v);

export default function AlmondNitrogenResult({ result, area, yieldInput, onYieldChange, onEditProfile }: {
  result: AlmondNitrogen; area: number | null; yieldInput: AlmondYieldInput | null;
  onYieldChange: (value: AlmondYieldInput) => void; onEditProfile: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(yieldInput ? String(yieldInput.kgDa) : '');
  const [kind, setKind] = useState<AlmondYieldInput['kind']>(yieldInput?.kind ?? 'ic');
  const [pct, setPct] = useState(yieldInput?.kernelPct ? String(yieldInput.kernelPct) : '');
  const [error, setError] = useState('');

  if (result.status === 'no-age') {
    return <div className="tp-almond-n"><p>Bademin azot miktarını hesaplamak için dikim yılı gerekli.</p><button type="button" onClick={onEditProfile}>Dikim yılını ekle</button></div>;
  }
  if (result.status === 'too-young') {
    return <div className="tp-almond-n"><p>{result.season} sezonunda bahçe {result.age} yaşında. 3 yaşından küçük fidanda dekara hesap yapılmaz; fazla azot kökü yakabilir. Az miktarda ve bölerek, uzman önerisiyle ver.</p></div>;
  }

  const save = () => {
    const value: AlmondYieldInput = { kgDa: parse(amount) ?? NaN, kind, kernelPct: kind === 'kabuklu' ? parse(pct) : null };
    if (toKernelYield(value) === null) {
      setError(kind === 'kabuklu' ? 'Verimi ve iç oranını (%10–80) kontrol et.' : 'Dekara iç badem verimini kontrol et (en fazla 600 kg).');
      return;
    }
    setError('');
    onYieldChange(value);
    setEditing(false);
  };

  const basis = result.yieldSource === 'user' ? `dekara ${kg(result.kernelYield)} kg iç badem verimine göre`
    : result.yieldSource === 'default' ? 'dekara 100 kg iç badem varsayılarak'
      : 'verim eklenmeden, yalnız ağacın büyümesi için';

  return (
    <div className="tp-almond-n">
      <p>{result.season} sezonunda ağaçlar {result.age} yaşında. Yıllık azot, {basis} hesaplandı.</p>
      <dl>
        <div><dt>Saf azot</dt><dd>~{kg(result.applyKgDa)} kg/da</dd></div>
        <div><dt>Üre (%46) olarak</dt><dd>~{kg(result.ureaKgDa)} kg/da{area ? ` · tarlaya ~${total(result.ureaKgDa * area)} kg` : ''}</dd></div>
        <div><dt>ya da amonyum sülfat (%21)</dt><dd>~{kg(result.amsulKgDa)} kg/da{area ? ` · tarlaya ~${total(result.amsulKgDa * area)} kg` : ''}</dd></div>
      </dl>
      <p>Bu, yılın toplamıdır; bir kerede verme. İkisinden birini seç. Ahır gübresi, kompost ya da başka azotlu gübre veriyorsan miktarı azalt.</p>
      {editing ? (
        <div className="tp-almond-n-form">
          <div className="tp-almond-n-kind" role="group" aria-label="Verim türü">
            <button type="button" aria-pressed={kind === 'ic'} onClick={() => setKind('ic')}>İç badem</button>
            <button type="button" aria-pressed={kind === 'kabuklu'} onClick={() => setKind('kabuklu')}>Kabuklu</button>
          </div>
          <label><span>Beklenen verim (kg/da)</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          {kind === 'kabuklu' ? <label><span>İç oranı (%): 100 kg kabukludan kaç kg iç çıkıyor?</span><input inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} /></label> : null}
          {error ? <p role="alert" className="tp-almond-n-error">{error}</p> : null}
          <button type="button" onClick={save}>Hesapla</button>
        </div>
      ) : <button type="button" onClick={() => setEditing(true)}>{result.yieldSource === 'user' ? 'Verimi değiştir' : 'Verimimi gir'}</button>}
      <p className="tp-spray-source">Kaynak: Kaliforniya Üniversitesi badem azot bütçesi. Verilen azotun %70’inin ağaca ulaştığı varsayıldı.</p>
    </div>
  );
}
