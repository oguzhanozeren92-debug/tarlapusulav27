// Hastalık/zararlı uygunluğunun ekranda ve Pusula'da görünen hali. İlaç önermez; neye bakılacağını söyler.
import type { AnnualTopic } from '../field-results/annualResults';
import type { ResultItem } from '../field-results/resultTypes';
import type { CropRisk, RiskCrop, RiskId, RiskState } from './cropRisk';

type DayName = (iso: string) => string;
type Text = { name: string; idle: string; title: (when: string) => string; action: string };

const suits = (dative: string) => (when: string) => `Hava ${dative} çok uygun: ${when}.`;
const TEXT: Record<RiskId, Text> = {
  curl: { name: 'Yaprak kıvırcıklığı', idle: 'serin ve yağışlı havada', title: suits('yaprak kıvırcıklığına'), action: 'Yeni yapraklarda kabarma, kıvrılma ve kızarma var mı bak.' },
  monilia: { name: 'Monilya', idle: 'çiçekte, nemli havada', title: (when) => `Çiçek dönemindesin ve hava monilyaya uygun: ${when}.`, action: 'Çiçeklerde ve sürgün uçlarında kahverengileşme, kuruma var mı bak.' },
  capnodis: { name: 'Dip kurdu', idle: 'yaz sıcağında', title: () => 'Dip kurdu erginlerinin dönemi başladı.', action: 'Gövde dibinde ve dallarda iri siyah böcek ara; susuz kalan ağaçlara öncelik ver.' },
  downy: { name: 'Mildiyö', idle: 'ılık ve yağışlı havada', title: suits('bağ mildiyösüne'), action: 'Yaprak üstünde yağ lekesi, altında beyaz küf var mı bak.' },
  powdery: { name: 'Külleme', idle: 'ılık ve kuru havada', title: suits('bağ küllemesine'), action: 'Yaprak, sürgün ve salkımda gri-beyaz tozlanma ara.' },
  phomopsis: { name: 'Ölükol', idle: 'ilkbahar yağışında', title: suits('ölükola'), action: 'Sürgün diplerinde siyah lekeler ve çatlaklar var mı bak.' },
  botrytis: { name: 'Kurşuni küf', idle: 'nemli havada', title: suits('kurşuni küfe'), action: 'Sık salkımların içinde çürüme ve gri küf ara.' },
  leafspot: { name: 'Halkalı leke', idle: 'serin ve nemli havada', title: suits('halkalı lekeye'), action: 'Alt dallardaki yapraklarda yuvarlak koyu leke var mı bak.' },
  olivefly: { name: 'Zeytin sineği', idle: 'yaz ve sonbaharda', title: suits('zeytin sineğine'), action: 'Tuzakları kontrol et ve meyvede vuruk say.' },
  psylla: { name: 'Psillid', idle: 'ilkbahar ve yazda', title: () => 'Fıstık psillidinin dönemi başladı.', action: 'Haftada bir 100 bileşik yaprakta nimf say; Bakanlık eşiği 20–30 nimf.' },
  cherryfly: { name: 'Kiraz sineği', idle: 'mayıs–haziranda', title: () => 'Kiraz sineğinin dönemi başladı.', action: 'Sarı yapışkan tuzaklarına bak; ilk ergini gördüğün günü not al.' },
  twigborer: { name: 'Şeftali güvesi', idle: 'yeni döl çıkışında', title: (when) => `Şeftali güvesinde yeni larva çıkışı bekleniyor: ${when}.`, action: 'Feromon tuzağını say, sürgün uçlarında solma var mı bak.' },
};

const SOURCES: Record<RiskCrop, string> = {
  almond: 'Kıvırcıklık için Rossi ve ark. 2006, monilya için Luo ve ark. 2001.',
  grape: 'Bu dört hastalıkta modelin eşikleri için ayrı kaynak belirtilmemiş.',
  olive: 'Halkalı leke için Obanor 2006, zeytin sineği için Toskana Bölgesi 2020–2025 sahası.',
  pistachio: 'Psillid eşikleri için modelde ayrı kaynak belirtilmemiş; sayım yöntemi Bakanlık talimatından.',
  cherry: 'Monilya için Luo ve ark. 2001; kiraz sineği yalnız mevsim notudur.',
  apricot: 'Monilya için Luo ve ark. 2001, şeftali güvesi için Emilia-Romagna tahmin modelleri.',
};

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
function when(days: string[], today: string, dayName: DayName) {
  const next = days.filter((d) => d >= today).slice(0, 3).map(dayName);
  return next.length ? next.join(', ') : 'son 3 günde';
}
const alerting = (s: RiskState) => s.days.length > 0 && !s.constant;

export function cropRiskItems(risk: CropRisk, today: string, dayName: DayName): ResultItem[] {
  return risk.states.flatMap((s, i): ResultItem[] => {
    const text = TEXT[s.id];
    if (alerting(s)) return [{
      id: `result${s.id}-risk`, priority: (s.id === 'monilia' ? 89 : 88) - i * 0.1, tone: 'warning', title: text.title(when(s.days, today, dayName)), action: text.action,
    }];
    return s.start !== null && s.inSeason && daysBetween(s.start, today) <= 14
      ? [{ id: `result${s.id}-risk`, priority: 76, tone: 'info', title: text.title(''), action: text.action }] : [];
  });
}

export function cropRiskTopic(risk: CropRisk, today: string, dayName: DayName): AnnualTopic {
  const active = risk.states.filter(alerting);
  const ongoing = risk.states.filter((s) => s.constant || (s.start !== null && s.inSeason));
  const names = (list: RiskState[]) => list.map((s) => TEXT[s.id].name.toLocaleLowerCase('tr-TR')).join(' ve ');
  return {
    key: 'crop-risk', tone: 'red', kicker: 'HASTALIK VE ZARARLI', title: 'Hastalık ve zararlı riski var mı?',
    line: active.length ? `Dikkat: ${names(active.slice(0, 2))}`
      : ongoing.length ? `${TEXT[ongoing[0].id].name} dönemi, kontrol et`
        : risk.states.some((s) => s.inSeason) ? 'Hava şu an uygun değil' : 'Risk yok, ilkbaharda izlenecek',
    tiles: risk.states.map((s) => ({
      label: TEXT[s.id].name,
      value: s.constant ? 'Dönemi sürüyor' : s.days.length ? 'Hava uygun' : s.start !== null && s.inSeason ? 'Dönemi' : s.inSeason ? 'Şu an uygun değil' : 'Dönemi değil',
      sub: s.days.length && !s.constant ? when(s.days, today, dayName) : TEXT[s.id].idle,
    })),
    tips: active.length || ongoing.length ? [TEXT[(active[0] ?? ongoing[0]).id].action, 'Hava uygun olsa da hastalık olmayabilir; belirti görürsen fotoğrafını Pusula AI’ya sor'] : [],
    source: `Günlük sıcaklık, nem ve yağıştan hesaplanır. Yaprağın ıslak kaldığı süre tahmindir, ölçüm değildir. Eşikler OpenAgri / Agrobit iAgro PDM 3.0 modelinden (Apache-2.0). ${SOURCES[risk.crop]} Bölgemizde sahada doğrulanmadı; ilaç önerisi değildir.`,
  };
}
