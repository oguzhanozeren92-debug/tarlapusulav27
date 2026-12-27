// Badem riskinin ekranda ve Pusula'da görünen hali. İlaç önermez; yalnız neye bakılacağını söyler.
import type { AnnualTopic } from '../field-results/annualResults';
import type { ResultItem } from '../field-results/resultTypes';
import type { AlmondRisk } from './almondRisk';

type DayName = (iso: string) => string;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/** "Bugün, Yarın, Salı" ya da geçmişse "son 3 günde". */
function when(days: string[], today: string, dayName: DayName) {
  const next = days.filter((d) => d >= today).slice(0, 3).map(dayName);
  return next.length ? next.join(', ') : 'son 3 günde';
}
const capnodisNew = (r: AlmondRisk, today: string) => r.capnodisStart !== null && daysBetween(r.capnodisStart, today) <= 14;
const capnodisSeason = (r: AlmondRisk, today: string) => r.capnodisStart !== null && today.slice(5) <= '08-31';

export function almondRiskItems(r: AlmondRisk, today: string, dayName: DayName): ResultItem[] {
  const out: ResultItem[] = [];
  if (r.monilia.days.length) out.push({
    id: 'resultmonilia-risk', priority: 89, tone: 'warning',
    title: `Bademin çiçek döneminde ve hava monilyaya uygun: ${when(r.monilia.days, today, dayName)}.`,
    action: 'Çiçeklerde ve sürgün uçlarında kahverengileşme, kuruma var mı bak.',
  });
  if (r.curl.days.length) out.push({
    id: 'resultcurl-risk', priority: 88, tone: 'warning',
    title: `Hava yaprak kıvırcıklığına çok uygun: ${when(r.curl.days, today, dayName)}.`,
    action: 'Yeni yapraklarda kabarma, kıvrılma ve kızarma var mı bak.',
  });
  if (capnodisNew(r, today)) out.push({
    id: 'resultcapnodis-risk', priority: 76, tone: 'info',
    title: 'Dip kurdu erginlerinin dönemi başladı.',
    action: 'Gövde dibinde ve dallarda iri siyah böcek ara; susuz kalan ağaçlara öncelik ver.',
  });
  return out;
}

export function almondRiskTopic(r: AlmondRisk, today: string, dayName: DayName): AnnualTopic {
  const curl = r.curl.days.length ? 'Hava çok uygun' : r.curl.inSeason ? 'Şu an uygun değil' : 'Dönemi değil';
  const monilia = r.monilia.days.length ? 'Hava uygun' : r.monilia.inBloom ? 'Şu an uygun değil' : 'Dönemi değil';
  const capnodis = capnodisSeason(r, today) ? 'Ergin dönemi' : 'Dönemi değil';
  const active = [r.monilia.days.length ? 'monilya' : '', r.curl.days.length ? 'yaprak kıvırcıklığı' : ''].filter(Boolean);
  const calm = r.curl.inSeason || r.monilia.inBloom;
  return {
    key: 'almond-risk', tone: 'red', kicker: 'HASTALIK VE ZARARLI', title: 'Hava hastalığa uygun mu?',
    line: active.length ? `Dikkat: ${active.join(' ve ')}`
      : capnodisSeason(r, today) ? 'Dip kurdu dönemi, ağaç diplerine bak' : calm ? 'Hava şu an uygun değil' : 'Risk yok, ilkbaharda izlenecek',
    tiles: [
      { label: 'Yaprak kıvırcıklığı', value: curl, sub: r.curl.days.length ? when(r.curl.days, today, dayName) : 'serin ve yağışlı havada' },
      { label: 'Monilya', value: monilia, sub: r.monilia.days.length ? when(r.monilia.days, today, dayName) : 'çiçekte, nemli havada' },
      { label: 'Dip kurdu', value: capnodis, sub: 'yaz sıcağında' },
    ],
    tips: active.length ? ['Önce ağaca bak: hava uygun olsa da hastalık olmayabilir', 'Belirti görürsen fotoğraf çekip Pusula AI’ya sor'] : [],
    source: 'Günlük sıcaklık, nem ve yağıştan hesaplanır. Yaprağın ıslak kaldığı süre tahmindir, ölçüm değildir. Eşikler OpenAgri / Agrobit iAgro PDM 3.0 modelinden (Apache-2.0); kıvırcıklık için Rossi ve ark. 2006, monilya için Luo ve ark. 2001. Bölgemizde sahada doğrulanmadı; ilaç önerisi değildir.',
  };
}
