import { useEffect, useState } from 'react';
import { Wheat } from 'lucide-react';
import type { Field } from '../../../types';
import {
  addStorageObservation,
  createStorageLot,
  loadStorageRiskSnapshot,
} from '../services/storageRisk.service';
import type {
  StorageRiskLevel,
  StorageRiskSnapshot,
} from '../types/storageRisk';

function today() {
  return new Date().toISOString().slice(0, 10);
}

function num(value: string) {
  if (!value.trim()) return null;
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function riskLabel(level: StorageRiskLevel) {
  if (level === 'high') return 'Yüksek';
  if (level === 'attention') return 'Dikkat';
  if (level === 'low') return 'Düşük';
  return 'Ölçüm gerekli';
}

export default function StorageRiskPanel({ fields, onImport }: { fields: Field[]; onImport?: () => void }) {
  const [snapshot, setSnapshot] = useState<StorageRiskSnapshot | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAddLot, setShowAddLot] = useState(false);
  const [showMeasurement, setShowMeasurement] = useState(false);

  const [crop, setCrop] = useState('');
  const [fieldId, setFieldId] = useState('');
  const [storedAt, setStoredAt] = useState(today());
  const [quantityKg, setQuantityKg] = useState('');
  const [moisture, setMoisture] = useState('');

  const [selectedLot, setSelectedLot] = useState('');
  const [temperature, setTemperature] = useState('');
  const [humidity, setHumidity] = useState('');
  const [obsMoisture, setObsMoisture] = useState('');

  const refresh = async () => {
    try {
      setSnapshot(await loadStorageRiskSnapshot(null));
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Depo riski alınamadı.',
      );
    }
  };

  useEffect(() => {
    void refresh();

    const handleUpdated = () => void refresh();
    window.addEventListener('tp:storage-risk-updated', handleUpdated);
    return () => {
      window.removeEventListener('tp:storage-risk-updated', handleUpdated);
    };
  }, []);

  const lots = snapshot?.lots ?? [];

  useEffect(() => {
    if (!selectedLot && lots[0]?.lot.id) {
      setSelectedLot(lots[0].lot.id);
    }
  }, [selectedLot, lots]);

  const handleCreateLot = async () => {
    if (!crop.trim()) return;

    setBusy(true);
    setMessage('');
    try {
      await createStorageLot({
        fieldId: fieldId || null,
        crop,
        storedAt,
        quantityKg: num(quantityKg),
        productMoisturePct: num(moisture),
      });
      setCrop('');
      setQuantityKg('');
      setMoisture('');
      setShowAddLot(false);
      await refresh();
      setMessage('Hasat ürünü depoya eklendi.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Kayıt yapılamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddObservation = async () => {
    if (!selectedLot) return;

    setBusy(true);
    setMessage('');
    try {
      await addStorageObservation({
        lotId: selectedLot,
        temperatureC: num(temperature),
        relativeHumidityPct: num(humidity),
        productMoisturePct: num(obsMoisture),
      });
      setTemperature('');
      setHumidity('');
      setObsMoisture('');
      setShowMeasurement(false);
      await refresh();
      setMessage('Depo ölçümü kaydedildi.');
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Ölçüm kaydedilemedi.',
      );
    } finally {
      setBusy(false);
    }
  };

  const high = snapshot?.highRiskLotCount ?? 0;
  const watch = snapshot?.attentionLotCount ?? 0;

  return (
    <section className="tp-hs" data-required-plan="premium" data-plan-feature="Depo / Mikotoksin Riski">
      <div className="tp-hs-head">
        <span><Wheat size={25} aria-hidden="true" /></span>
        <div>
          <h2>Hasat deposu</h2>
          <p>{!lots.length ? 'Hasadını ekle, nem ve küf riskini takip edelim.' : high ? `${high} parti kontrol istiyor` : watch ? `${watch} partide dikkat` : `${lots.length} parti depoda`}</p>
        </div>
      </div>

      {lots.map((item) => {
        const moistureNow = item.latestObservation?.productMoisturePct ?? item.lot.productMoisturePct;
        const measuring = showMeasurement && selectedLot === item.lot.id;
        return (
          <article className={`tp-hs-lot is-${item.riskLevel}`} key={item.lot.id}>
            <div><b>{item.lot.crop}</b><em>{riskLabel(item.riskLevel)}</em></div>
            <dl>
              <div><dt>Miktar</dt><dd>{item.lot.quantityKg != null ? `${new Intl.NumberFormat('tr-TR').format(item.lot.quantityKg)} kg` : '—'}</dd></div>
              <div><dt>Ürün nemi</dt><dd>{moistureNow != null ? `%${moistureNow.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}` : 'Ölçülmedi'}</dd></div>
              <div><dt>Depoda</dt><dd>{item.durationDays} gün</dd></div>
            </dl>
            <p>{item.action}</p>
            <button type="button" aria-expanded={measuring} onClick={() => { setSelectedLot(item.lot.id); setShowMeasurement(!measuring); }}>{measuring ? 'Vazgeç' : 'Ölçüm ekle'}</button>
            {measuring && (
              <div className="tp-hs-form">
                <label>
                  <span>Sıcaklık (°C)</span>
                  <input inputMode="decimal" value={temperature} onChange={(event) => setTemperature(event.target.value)} />
                </label>
                <label>
                  <span>Bağıl nem (%)</span>
                  <input inputMode="decimal" value={humidity} onChange={(event) => setHumidity(event.target.value)} />
                </label>
                <label>
                  <span>Ürün nemi (%)</span>
                  <input inputMode="decimal" value={obsMoisture} onChange={(event) => setObsMoisture(event.target.value)} />
                </label>
                <button type="button" disabled={busy || !selectedLot} onClick={() => void handleAddObservation()}>{busy ? 'Kaydediliyor…' : 'Ölçümü kaydet'}</button>
              </div>
            )}
          </article>
        );
      })}

      <div className="tp-hs-do">
        {onImport && <button type="button" className={lots.length ? undefined : 'is-main'} onClick={onImport}>Hasattan getir</button>}
        <button type="button" aria-expanded={showAddLot} onClick={() => setShowAddLot((value) => !value)}>{showAddLot ? 'Vazgeç' : 'Elle ekle'}</button>
      </div>

      {showAddLot && (
        <div className="tp-hs-form">
          <label className="wide">
            <span>Ürün</span>
            <input
              placeholder="Örn. buğday"
              value={crop}
              onChange={(event) => setCrop(event.target.value)}
            />
          </label>
          <label>
            <span>Tarla</span>
            <select className="tp-global-field-select" value={fieldId} onChange={(event) => setFieldId(event.target.value)}>
              <option value="">Tarla bağlantısı yok</option>
              {fields
                .filter((field) => !field.demo)
                .map((field) => (
                  <option key={String(field.id)} value={String(field.id)}>
                    {field.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            <span>Depoya giriş</span>
            <input type="date" value={storedAt} onChange={(event) => setStoredAt(event.target.value)} />
          </label>
          <label>
            <span>Miktar (kg)</span>
            <input inputMode="decimal" placeholder="Örn. 2450" value={quantityKg} onChange={(event) => setQuantityKg(event.target.value)} />
          </label>
          <label>
            <span>İlk ürün nemi (%)</span>
            <input inputMode="decimal" placeholder="Örn. 13,2" value={moisture} onChange={(event) => setMoisture(event.target.value)} />
          </label>
          <button type="button" disabled={busy || !crop.trim()} onClick={() => void handleCreateLot()}>{busy ? 'Kaydediliyor…' : 'Depoya ekle'}</button>
        </div>
      )}

      {message && <p className="tp-hs-note" role="status">{message}</p>}
      <p className="tp-hs-note">Bu takip küf ya da toksin teşhisi değildir. Şüphelendiğin üründe laboratuvar analizi yaptır.</p>
    </section>
  );
}
