import { useEffect, useMemo, useState } from 'react';
import type { IrrigationDecisionResult } from '../../irrigation/types/irrigationDecision';
import { Gauge, More, Tiles, Tips, dayMonthYear } from '../../../components/visual/VisualKit';
import { useWaterScarcityPlanContext } from '../hooks/useWaterScarcityPlanContext';
import { saveFieldWaterBudget } from '../services/waterScarcityPlan.service';
import type { WaterSourceType } from '../types/waterScarcity';

const CSS = String.raw`
.tp-water-scarcity{margin-top:10px;padding:14px;border:1px solid #e2e6ea;border-radius:16px;background:#fff;color:#171a1f}
.tp-water-scarcity-head{position:relative;display:flex;align-items:center;justify-content:space-between;gap:12px;list-style:none;cursor:pointer;padding-right:24px}
.tp-water-scarcity-head::-webkit-details-marker{display:none}
.tp-water-scarcity-head:after{content:'›';position:absolute;right:2px;top:50%;transform:translateY(-50%);color:#171a1f;font-size:19px;font-weight:900;transition:transform .18s ease}
.tp-water-scarcity[open]>.tp-water-scarcity-head:after{transform:translateY(-50%) rotate(90deg)}
.tp-water-scarcity-head small{color:#5d6771;font-size:13px;font-weight:800}
.tp-water-scarcity-head h4{margin:2px 0 0;font-size:15px;line-height:1.3;color:#171a1f}
.tp-water-scarcity-badge{flex:0 0 auto;padding:5px 10px;border-radius:999px;background:#eef0f2;color:#2b333c;font-size:13px;font-weight:800}
.tp-water-scarcity-body{display:grid;gap:12px;margin-top:12px}
.tp-water-scarcity p{margin:0;color:#2b333c;font-size:13px;line-height:1.45}
.tp-water-scarcity-toggle{width:100%;min-height:42px;border:1px solid #171a1f;border-radius:10px;background:#171a1f;color:#fff;font-size:13px;font-weight:800;cursor:pointer}
.tp-water-scarcity-form{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tp-water-scarcity-form label{display:grid;gap:5px;color:#3b4550;font-size:13px;font-weight:700}
.tp-water-scarcity-form .wide{grid-column:1/-1}
.tp-water-scarcity-form input,.tp-water-scarcity-form select,.tp-water-scarcity-form textarea{width:100%;box-sizing:border-box;min-height:42px;border:1px solid #cfd5db;border-radius:10px;background:#fff;color:#171a1f;padding:9px 10px;font:inherit;font-size:16px}
.tp-water-scarcity-form textarea{min-height:58px;resize:vertical}
.tp-water-scarcity-save{grid-column:1/-1;min-height:42px;border:0;border-radius:10px;background:#171a1f;color:#fff;font-size:13px;font-weight:800;cursor:pointer}
.tp-water-scarcity-save:disabled{opacity:.5;cursor:not-allowed}
.tp-water-scarcity .tp-water-scarcity-error{color:#a3261b}
@media(max-width:560px){.tp-water-scarcity-form{grid-template-columns:1fr}}
`;

function isoDayOffset(days: number) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function numberLabel(value: number | null | undefined, suffix = '') {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${Math.round(value).toLocaleString('tr-TR')}${suffix}`;
}

function stateLabel(value: string) {
  if (value === 'scarcity_plan') return 'Kıtlık planı';
  if (value === 'protect_water') return 'Suyu koru';
  if (value === 'controlled_reduce') return 'Kontrollü azalt';
  if (value === 'normal') return 'Normal';
  if (value === 'not_applicable') return 'Uygulanmıyor';
  return 'Su miktarı gerekli';
}

export default function WaterScarcityPlanPanel({
  fieldId,
  decision,
}: {
  fieldId: string;
  decision: IrrigationDecisionResult;
}) {
  const plan = useWaterScarcityPlanContext({ fieldId, irrigationDecision: decision });
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [form, setForm] = useState({
    periodStart: isoDayOffset(0),
    periodEnd: isoDayOffset(30),
    availableWaterM3: '',
    sourceLabel: '',
    sourceType: 'other' as WaterSourceType,
    maxDailyWaterM3: '',
    notes: '',
  });

  const profile = plan.snapshot?.budget.profile ?? null;

  useEffect(() => {
    if (!profile) return;
    setForm({
      periodStart: profile.periodStart,
      periodEnd: profile.periodEnd,
      availableWaterM3: String(profile.availableWaterM3),
      sourceLabel: profile.sourceLabel ?? '',
      sourceType: profile.sourceType,
      maxDailyWaterM3: profile.maxDailyWaterM3 == null ? '' : String(profile.maxDailyWaterM3),
      notes: profile.notes ?? '',
    });
  }, [profile?.id, profile?.updatedAt]);

  const coverage = plan.snapshot?.irrigation.physicalCoverageRatio;
  const coverageLabel = useMemo(
    () => coverage == null ? '—' : `%${Math.round(Math.max(0, coverage) * 100)}`,
    [coverage],
  );

  async function save() {
    const available = Number(form.availableWaterM3);
    const daily = form.maxDailyWaterM3.trim() ? Number(form.maxDailyWaterM3) : null;
    if (!Number.isFinite(available) || available < 0) {
      setSaveError('Kullanılabilir suyu m³ olarak gir.');
      return;
    }
    if (daily != null && (!Number.isFinite(daily) || daily < 0)) {
      setSaveError('Günlük azami su negatif olamaz.');
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      await saveFieldWaterBudget(fieldId, {
        periodStart: form.periodStart,
        periodEnd: form.periodEnd,
        availableWaterM3: available,
        sourceLabel: form.sourceLabel,
        sourceType: form.sourceType,
        maxDailyWaterM3: daily,
        notes: form.notes,
      });
      setEditing(false);
      plan.refresh();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Su bütçesi kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  const snapshot = plan.snapshot;

  return (
    <>
      <style>{CSS}</style>
      <details className="tp-water-scarcity">
        <summary className="tp-water-scarcity-head">
          <div>
            <small>Su kıtlığı planı</small>
            <h4>{snapshot?.headline ?? (plan.loading ? 'Su planı hazırlanıyor' : 'Su bütçesini tanımla')}</h4>
          </div>
          <span className="tp-water-scarcity-badge">
            {plan.loading ? 'Hesaplanıyor' : stateLabel(snapshot?.state ?? 'needs_data')}
          </span>
        </summary>
        <div className="tp-water-scarcity-body">

        {plan.error ? <p className="tp-water-scarcity-error">{plan.error}</p> : null}
        {snapshot ? (
          <>
            {coverage != null ? <Gauge label="Suyun ihtiyacı karşılama oranı" value={coverageLabel} percent={coverage * 100} tone={coverage < 1 ? 'watch' : undefined} /> : null}
            <Tiles items={[
              { label: 'Kalan su', value: numberLabel(snapshot.budget.remainingWaterM3, ' m³'), sub: profile ? `${dayMonthYear(profile.periodStart)} – ${dayMonthYear(profile.periodEnd)}` : 'su miktarı girilmedi', big: true },
              { label: 'Planlanan ihtiyaç', value: numberLabel(snapshot.irrigation.grossNeedM3, ' m³') },
              { label: 'Bitki dönemi', value: snapshot.phenology.stageLabel ?? '—', sub: `su hassasiyeti: ${snapshot.phenology.sensitivity}` },
            ]} />
            <Tips items={[snapshot.action]} />
          </>
        ) : null}

        <button type="button" className="tp-water-scarcity-toggle" onClick={() => setEditing((value) => !value)}>
          {editing ? 'Su bütçesi formunu kapat' : profile ? 'Su bütçesini güncelle' : 'Kullanılabilir suyu gir'}
        </button>

        {editing ? (
          <div className="tp-water-scarcity-form">
            <label>
              Başlangıç
              <input type="date" value={form.periodStart} onChange={(e) => setForm((v) => ({ ...v, periodStart: e.target.value }))} />
            </label>
            <label>
              Bitiş
              <input type="date" value={form.periodEnd} onChange={(e) => setForm((v) => ({ ...v, periodEnd: e.target.value }))} />
            </label>
            <label>
              Kullanılabilir su (m³)
              <input inputMode="decimal" value={form.availableWaterM3} onChange={(e) => setForm((v) => ({ ...v, availableWaterM3: e.target.value }))} placeholder="Örn. 2500" />
            </label>
            <label>
              Günlük azami (m³) · opsiyonel
              <input inputMode="decimal" value={form.maxDailyWaterM3} onChange={(e) => setForm((v) => ({ ...v, maxDailyWaterM3: e.target.value }))} placeholder="Örn. 400" />
            </label>
            <label>
              Kaynak türü
              <select value={form.sourceType} onChange={(e) => setForm((v) => ({ ...v, sourceType: e.target.value as WaterSourceType }))}>
                <option value="well">Kuyu</option>
                <option value="canal">Kanal / şebeke</option>
                <option value="reservoir">Gölet / rezervuar</option>
                <option value="tank">Depo / tank</option>
                <option value="allocation">Tahsis / kota</option>
                <option value="other">Diğer</option>
              </select>
            </label>
            <label>
              Kaynak adı · opsiyonel
              <input value={form.sourceLabel} onChange={(e) => setForm((v) => ({ ...v, sourceLabel: e.target.value }))} placeholder="Örn. 2 no'lu kuyu" />
            </label>
            <label className="wide">
              Not · opsiyonel
              <textarea value={form.notes} onChange={(e) => setForm((v) => ({ ...v, notes: e.target.value }))} placeholder="Kota, pompa çalışma sınırı vb." />
            </label>
            {saveError ? <p className="tp-water-scarcity-error wide">{saveError}</p> : null}
            <button type="button" className="tp-water-scarcity-save" disabled={saving} onClick={save}>
              {saving ? 'Kaydediliyor…' : 'Su miktarını kaydet'}
            </button>
          </div>
        ) : null}

        <More title="Neye göre?">
          {snapshot ? <p>{snapshot.summary}</p> : null}
          {(snapshot?.evidence ?? []).slice(0, 5).map((item) => <p key={item}>{item}</p>)}
          <p>Kullanılabilir su senin girdiğin miktardır; Pusula bunu tahmin etmez. Karşılama oranı, eksik sulama önerisi değildir.</p>
        </More>
        </div>
      </details>
    </>
  );
}
