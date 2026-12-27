import { useState } from 'react';
import { isValidWalnutYield, type WalnutNitrogen } from './walnutNitrogen';
import './AlmondNitrogenResult.css';

const kg = (v: number) => Math.round(v).toLocaleString('tr-TR');
const total = (v: number) => kg(v >= 100 ? Math.round(v / 10) * 10 : v);
const SOURCE = 'Kaynak: Kaliforniya (CDFA/UC Davis) ceviz gübreleme rehberi.';

export default function WalnutNitrogenResult({ result, area, yieldKgDa, onYieldChange, onEditProfile }: {
  result: WalnutNitrogen; area: number | null; yieldKgDa: number | null;
  onYieldChange: (value: number) => void; onEditProfile: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(yieldKgDa ? String(yieldKgDa) : '');
  const [error, setError] = useState('');

  if (result.status === 'no-age') {
    return <div className="tp-almond-n"><p>Cevizin azot miktarını hesaplamak için dikim yılı gerekli.</p><button type="button" onClick={onEditProfile}>Dikim yılını ekle</button></div>;
  }
  if (result.status === 'young') {
    return (
      <div className="tp-almond-n">
        <p>{result.season} sezonunda bahçe {result.age} yaşında. Genç cevizde azot ağaç başına hesaplanır.</p>
        <dl>
          <div><dt>Saf azot</dt><dd>{result.minG}–{result.maxG} g/ağaç</dd></div>
          <div><dt>Üre (%46) olarak</dt><dd>{Math.round(result.minG / 4.6) * 10}–{Math.round(result.maxG / 4.6) * 10} g/ağaç</dd></div>
        </dl>
        <p>Bu, yılın toplamıdır. İlkbahar ortası ve yaz başında bölerek ver, gövde dibine ve dikim çukuruna koyma. Verimli toprakta ilk yıl azaltılabilir ya da hiç verilmeyebilir.</p>
        <p className="tp-spray-source">{SOURCE}</p>
      </div>
    );
  }

  const save = () => {
    const value = Number(amount.trim().replace(',', '.'));
    if (!isValidWalnutYield(value)) { setError('Dekara kabuklu ceviz verimini kontrol et (en fazla 1.200 kg).'); return; }
    setError('');
    onYieldChange(value);
    setEditing(false);
  };

  return (
    <div className="tp-almond-n">
      {result.status === 'needs-yield' ? (
        <p>{result.season} sezonunda bahçe {result.age} yaşında. Cevizde azot verime göre hesaplanır; beklediğin verimi gir.</p>
      ) : (
        <>
          <p>{result.season} sezonunda ağaçlar {result.age} yaşında. Yıllık azot, dekara {kg(result.yieldKgDa)} kg kabuklu ceviz {result.yieldSource === 'default' ? 'varsayılarak' : 'verimine göre'} hesaplandı.</p>
          <dl>
            <div><dt>Damlamayla saf azot</dt><dd>~{kg(result.drip.nKgDa)} kg/da</dd></div>
            <div><dt>üre / amonyum sülfat</dt><dd>~{kg(result.drip.ureaKgDa)} / ~{kg(result.drip.amsulKgDa)} kg/da</dd></div>
            <div><dt>Serperek saf azot</dt><dd>~{kg(result.broadcast.nKgDa)} kg/da</dd></div>
            <div><dt>üre / amonyum sülfat</dt><dd>~{kg(result.broadcast.ureaKgDa)} / ~{kg(result.broadcast.amsulKgDa)} kg/da</dd></div>
            {area ? <div><dt>Tüm tarlaya üre</dt><dd>damla ~{total(result.drip.ureaKgDa * area)} · serpme ~{total(result.broadcast.ureaKgDa * area)} kg</dd></div> : null}
          </dl>
          <p>Bu, yılın toplamıdır; bir kerede verme. Üre ya da amonyum sülfattan birini seç. Ahır gübresi, kompost, başka azotlu gübre veya nitratlı kuyu suyu kullanıyorsan miktarı azalt.</p>
        </>
      )}
      {editing || result.status === 'needs-yield' ? (
        <div className="tp-almond-n-form">
          <label><span>Beklenen kabuklu verim (kg/da)</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          {error ? <p role="alert" className="tp-almond-n-error">{error}</p> : null}
          <button type="button" onClick={save}>Hesapla</button>
        </div>
      ) : <button type="button" onClick={() => setEditing(true)}>{result.yieldSource === 'user' ? 'Verimi değiştir' : 'Verimimi gir'}</button>}
      <p className="tp-spray-source">{SOURCE}</p>
    </div>
  );
}
