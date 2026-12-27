import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNitrogenBrief } from './nitrogenBrief.ts';
import { buildTodayBrief, briefToInsight } from '../pusula/services/pusulaTodayBrief.ts';

const base = { crop: 'Badem', today: new Date('2027-04-10T09:00:00'), lat: 38.67, lon: 39.22, plantingYear: 2018, bearing: true, almondYield: null, walnutYield: null };

test('nisanda Elazığ bademi: miktar, varsayım ve dönem', () => {
  const n = buildNitrogenBrief(base);
  assert.match(n.title, /Badem azot zamanı: yıllık toplam ~16 kg\/da \(~35 kg üre\)/);
  assert.match(n.action, /bir kerede verme.*100 kg iç verim varsayıldı/);
  assert.match(n.when, /Yapraklanma azotu.*: Nisan/);
  for (const d of ['2026-12-27', '2027-03-20', '2027-07-05']) assert.equal(buildNitrogenBrief({ ...base, today: new Date(`${d}T09:00:00`) }), null);
});
test('ceviz, dikim yılı yok, başka ürün', () => {
  assert.match(buildNitrogenBrief({ ...base, crop: 'Ceviz', walnutYield: 700 }).title, /~24, serpmede ~30/);
  assert.match(buildNitrogenBrief({ ...base, plantingYear: null }).action, /Dikim yılını ekle/);
  assert.equal(buildNitrogenBrief({ ...base, crop: 'Zeytin' }), null);
});
test('Pusula özetinde kaybolmaz ve metinde görünür', () => {
  const decisions = [1, 2, 3, 4, 5].map((i) => ({ id: `d${i}`, priority: 90, severity: 'warning', title: `Uyarı ${i}`, detail: 'Ayrıntı.' }));
  const brief = buildTodayBrief({ today: base.today, crop: 'Badem', days: [], decisions, nitrogen: buildNitrogenBrief(base) });
  assert.equal(brief.items.filter((i) => i.source === 'decision').length, 4);
  assert.equal(brief.items.filter((i) => i.source === 'nitrogen').length, 1);
  const text = briefToInsight(brief);
  assert.match(`${text.gozlem} ${text.yonlendirme}`, /~16 kg\/da/);
});
