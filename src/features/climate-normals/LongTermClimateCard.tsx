import { Facts, More, Tiles, Tips, Visual, VisualHead } from '../../components/visual/VisualKit';
import type { LongTermClimate, RecentClimateMonth } from '../../services/fieldCropSuitability.service';
import { MONTHS, deg, monthSentence, rankSentence, yearSoFar } from './climateCompare';
import './LongTermClimateCard.css';

const heat = (v: number) => (v < 5 ? 'cold' : v < 15 ? 'mild' : v < 24 ? 'warm' : 'hot');
const longDate = (iso: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00:00`));
const dayMonth = (md: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' }).format(new Date(`2025-${md}T12:00:00`));
const mm = (v: number) => `${v.toLocaleString('tr-TR')} mm`;

export default function LongTermClimateCard({ climate, recent, now = new Date() }: { climate: LongTermClimate; recent: RecentClimateMonth[]; now?: Date }) {
  const last = [...recent].reverse().find((m) => m.complete) ?? null;
  const current = recent.at(-1) && !recent.at(-1)!.complete ? recent.at(-1)! : null;
  const total = yearSoFar(recent, climate);
  const byMonth = new Map(recent.map((m) => [Number(m.month.slice(5)) - 1, m]));
  const scale = Math.max(1, ...climate.monthlyRainMm, ...recent.map((m) => m.rainMm));
  const month = now.getMonth();
  const facts = [
    climate.coldest && { label: 'En soğuk gün', value: `${deg(climate.coldest.value)} · ${longDate(climate.coldest.date)}` },
    climate.hottest && { label: 'En sıcak gün', value: `${deg(climate.hottest.value)} · ${longDate(climate.hottest.date)}` },
    climate.wettestYear && { label: 'En yağışlı yıl', value: `${climate.wettestYear.year} · ${mm(climate.wettestYear.mm)}` },
    climate.driestYear && { label: 'En kurak yıl', value: `${climate.driestYear.year} · ${mm(climate.driestYear.mm)}` },
    climate.lastFrost && { label: 'İlkbaharda son don', value: `genelde ${dayMonth(climate.lastFrost.median)}, en geç ${dayMonth(climate.lastFrost.latest)}` },
    climate.firstFrost && { label: 'Sonbaharda ilk don', value: `genelde ${dayMonth(climate.firstFrost.median)}, en erken ${dayMonth(climate.firstFrost.earliest)}` },
    climate.frostFreeDays !== null && { label: 'Donsuz süre', value: `yaklaşık ${climate.frostFreeDays} gün` },
  ].filter(Boolean) as Array<{ label: string; value: string }>;

  return (
    <Visual label="Bu yıl ve uzun yıllar iklim karşılaştırması">
      <VisualHead kicker="BU YIL VE UZUN YILLAR" title={total ? `Son ${total.months} ayda yağış ${total.text}` : `${MONTHS[month]} normalde ${deg(climate.monthlyC[month])}, ${mm(climate.monthlyRainMm[month])}`} />
      {total ? <Tiles items={[{ label: `Son ${total.months} ay yağış`, value: mm(total.mm) }, { label: 'Aynı ayların normali', value: mm(total.normal) }]} /> : null}
      <Tips items={[last && monthSentence(last, climate), last && rankSentence(last, climate), current && monthSentence(current, climate)]} />

      <table className="tp-normals">
        <thead><tr><th scope="col">Ay</th><th scope="col">Sıcaklık</th><th scope="col">Yağış <span className="tp-normals-key"><i className="is-normal" />Normal<i className="is-this" />Son 12 ay</span></th></tr></thead>
        <tbody>
          {MONTHS.map((name, i) => {
            const m = byMonth.get(i);
            return (
              <tr key={name} className={i === month ? 'is-now' : undefined}>
                <th scope="row">{name}</th>
                <td>
                  <span className={`is-${heat(climate.monthlyC[i])}`}>{deg(climate.monthlyC[i])}</span>
                  {m?.meanC != null ? <small>{deg(m.meanC)}</small> : null}
                </td>
                <td>
                  <div className="is-normal"><i aria-hidden="true"><b style={{ width: `${(climate.monthlyRainMm[i] / scale) * 100}%` }} /></i><em>{climate.monthlyRainMm[i]} mm</em></div>
                  {m ? <div className="is-this"><i aria-hidden="true"><b style={{ width: `${(m.rainMm / scale) * 100}%` }} /></i><em>{m.rainMm} mm{m.complete ? '' : '*'}</em></div> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {current ? <p>* Ay henüz bitmedi.</p> : null}

      {facts.length ? <><h4>{climate.recordPeriod} arası</h4><Facts items={facts} /></> : null}
      <More title="Kaynak">
        <p>NASA POWER günlük verisi. Normal, {climate.period} ortalamasıdır; bu yıl da aynı kaynaktan alınır.</p>
        <p>{climate.elevationAdjusted ? 'Sıcaklıklar tarlanın rakımına göre düzeltildi. ' : ''}Bölge ölçeğinde bir değerdir: istasyon ölçümünden farklı olabilir, çukur tarlada don daha geç sürebilir.</p>
      </More>
    </Visual>
  );
}
