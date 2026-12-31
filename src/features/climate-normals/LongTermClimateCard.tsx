import { More, Tiles, Visual, VisualHead } from '../../components/visual/VisualKit';
import type { LongTermClimate } from '../../services/fieldCropSuitability.service';
import './LongTermClimateCard.css';

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const deg = (v: number) => `${v.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C`;
const heat = (v: number) => (v < 5 ? 'cold' : v < 15 ? 'mild' : v < 24 ? 'warm' : 'hot');

export default function LongTermClimateCard({ climate, now = new Date() }: { climate: LongTermClimate; now?: Date }) {
  const month = now.getMonth();
  const wettest = Math.max(1, ...climate.monthlyRainMm);
  const rain = climate.monthlyRainMm.reduce((a, b) => a + b, 0);
  const mean = climate.monthlyC.reduce((a, t, i) => a + t * DAYS[i], 0) / 365.25;
  return (
    <Visual label="Uzun yıllar sıcaklık ve yağış ortalaması">
      <VisualHead kicker={`UZUN YILLAR ORTALAMASI · ${climate.period}`} title={`${MONTHS[month]} normalde ${deg(climate.monthlyC[month])}, ${climate.monthlyRainMm[month]} mm yağış`} />
      <Tiles items={[
        { label: 'Yıllık ortalama sıcaklık', value: deg(mean) },
        { label: 'Yıllık toplam yağış', value: `${rain.toLocaleString('tr-TR')} mm` },
      ]} />
      <table className="tp-normals">
        <thead><tr><th scope="col">Ay</th><th scope="col">Sıcaklık</th><th scope="col">Yağış</th></tr></thead>
        <tbody>
          {MONTHS.map((name, i) => (
            <tr key={name} className={i === month ? 'is-now' : undefined} aria-current={i === month ? 'date' : undefined}>
              <th scope="row">{name}</th>
              <td><span className={`is-${heat(climate.monthlyC[i])}`}>{deg(climate.monthlyC[i])}</span></td>
              <td><div><i aria-hidden="true"><b style={{ width: `${(climate.monthlyRainMm[i] / wettest) * 100}%` }} /></i><em>{climate.monthlyRainMm[i]} mm</em></div></td>
            </tr>
          ))}
        </tbody>
      </table>
      <More title="Kaynak">
        <p>NASA POWER, {climate.period} yıllarının aylık ortalaması. {climate.elevationAdjusted ? 'Sıcaklık tarlanın rakımına göre düzeltildi. ' : ''}Bölge ölçeğinde bir değerdir; meteoroloji istasyonu ölçümünden farklı olabilir.</p>
      </More>
    </Visual>
  );
}
