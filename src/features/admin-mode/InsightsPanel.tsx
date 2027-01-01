import { useState } from 'react';
import type { AdminInsights } from './adminControl.service';

type Dim = 'city' | 'district' | 'crop';
const DIMS: Array<[Dim, string]> = [['city', 'İl'], ['district', 'İlçe'], ['crop', 'Ürün']];
const nf = (value: number) => Math.round(Number(value) || 0).toLocaleString('tr-TR');
const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function Bars({ rows, max }: { rows: Array<{ label: string; value: number; note?: string }>; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((row) => row.value));
  if (!rows.length) return <p className="tp-admin-empty-inline">Henüz veri yok.</p>;
  return (
    <ul className="tp-insight-bars">
      {rows.map((row) => (
        <li key={row.label}>
          <div><span>{row.label}</span><b>{nf(row.value)}{row.note ? <small> · {row.note}</small> : null}</b></div>
          <i><em style={{ width: `${Math.min(100, (row.value / Math.max(1, top)) * 100)}%` }} /></i>
        </li>
      ))}
    </ul>
  );
}

export function InsightsView({ data }: { data: AdminInsights }) {
  const [dim, setDim] = useState<Dim>('city');
  const { funnel } = data;
  return (
    <div className="tp-insights">
      <section>
        <h4>Kullanıcılar nerede, ne ekiyor?</h4>
        <div className="tp-admin-choice-block"><div>{DIMS.map(([key, label]) => <button key={key} type="button" className={dim === key ? 'active' : ''} onClick={() => setDim(key)}>{label}</button>)}</div></div>
        <Bars rows={data.places.filter((row) => row.dim === dim).map((row) => ({ label: row.label, value: row.users, note: `${nf(row.decare)} da` }))} />
        <p className="tp-admin-help">Kişi sayısı · toplam dekar. 3 kişiden az olanlar “Diğer”de toplanır.</p>
      </section>
      <section>
        <h4>Kaydolanlar ne yapıyor?</h4>
        <Bars max={funnel.signed_up} rows={[
          { label: 'Kaydoldu', value: funnel.signed_up },
          { label: 'Tarla ekledi', value: funnel.has_field, note: `%${percent(funnel.has_field, funnel.signed_up)}` },
          { label: 'Ertesi hafta geri geldi', value: funnel.week2, note: `%${percent(funnel.week2, funnel.signed_up)}` },
        ]} />
        <p className="tp-admin-help">Son 90 günde kaydolup üzerinden en az 14 gün geçenler.</p>
      </section>
      <section>
        <h4>14+ gündür girmeyenler</h4>
        <p className="tp-insight-big"><strong>{nf(data.inactive_14d)}</strong> / {nf(data.total)} kişi · %{percent(data.inactive_14d, data.total)}</p>
      </section>
      <section>
        <h4>Hangi özellik kullanılıyor?</h4>
        <Bars rows={data.features.map((row) => ({ label: row.label, value: row.users }))} />
        <p className="tp-admin-help">Son 30 günde en az bir kez kullanan kişi sayısı. Görevlere uygulamanın kendiliğinden verdiği görevler de dahildir.</p>
      </section>
      <section>
        <h4>Duyurular okundu mu?</h4>
        {data.broadcasts.length ? (
          <ul className="tp-insight-broadcasts">
            {data.broadcasts.map((row) => (
              <li key={row.sent_at}>
                <strong>{row.title}</strong>
                <span>{new Date(row.sent_at).toLocaleDateString('tr-TR')} · {nf(row.recipients)} kişiye gitti · {nf(row.pushed)} kişinin telefonuna ulaştı · <b>{nf(row.read)} kişi okudu</b></span>
              </li>
            ))}
          </ul>
        ) : <p className="tp-admin-empty-inline">Henüz toplu duyuru yok.</p>}
        <p className="tp-admin-help">En az 5 kişiye giden son 5 duyuru.</p>
      </section>
      <section>
        <h4>Telefon ve sürüm</h4>
        <Bars rows={[...data.devices].sort((a, b) => b.label.localeCompare(a.label, 'tr', { numeric: true })).map((row) => ({ label: row.label, value: row.users }))} />
        <p className="tp-admin-help">Yalnız telefon bildirimine izin vermiş olanlar; her kişi son kullandığı cihazla sayılır.</p>
      </section>
    </div>
  );
}

export default function InsightsPanel({ data, error }: { data: AdminInsights | null; error: string }) {
  if (data) return <InsightsView data={data} />;
  if (error) return <p className="tp-admin-empty-inline">{error}</p>;
  return <p className="tp-admin-loading-line">İsimsiz özet yükleniyor…</p>;
}
