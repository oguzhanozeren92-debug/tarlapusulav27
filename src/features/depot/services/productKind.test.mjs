import { test } from 'node:test';
import assert from 'node:assert/strict';
import { productKind } from './productKind.ts';
const k = (activeIngredients, productName = 'X') => productKind({ category: 'ilac', productName, activeIngredients });
test('etken maddeden ilaç türü (Türkçe ve İngilizce yazım)', () => {
  const cases = {
    herbisit: ['Glyphosate 480 g/l', 'Glifosat', '2,4-D Amin', '2.4 D', 'Tribenuron-methyl', 'Nikosulfuron', 'Pendimethalin', 'S-Metolachlor', 'Mesosulfuron + İodosulfuron', 'Quizalofop-P-ethyl', 'Kletodim'],
    fungisit: ['Tebuconazole', 'Tebukonazol 250', 'Azoxystrobin', 'Mancozeb %80', 'Mankozeb', 'Bakır oksiklorür', 'BAKIR HİDROKSİT', 'Kükürt', 'Sulfur 80', 'Metalaksil', 'Fosetyl-Al', 'Copper oxychloride', 'Boscalid + Pyraclostrobin', 'Captan', 'Fluopyram'],
    insektisit: ['Deltamethrin', 'Lambda-cyhalothrin', 'Lambda sihalotrin', 'Asetamiprid', 'Acetamiprid 200', 'Klorpirifos', 'Chlorpyrifos-ethyl', 'Spinosad', 'Sulfoxaflor', 'Emamektin benzoat', 'Chlorantraniliprole', 'Tiyametoksam', 'Bacillus thuringiensis'],
    akarisit: ['Hexythiazox', 'Etoksazol', 'Bifenazate', 'Spirodiclofen'],
    ilac: ['', null, 'Bilinmeyen madde', 'Tebuconazole + Imidacloprid'],
  };
  for (const [kind, list] of Object.entries(cases)) for (const v of list) assert.equal(k(v), kind, String(v));
});
test('adında yazıyorsa addan; gübre hep gübre', () => {
  assert.equal(k(null, 'Yabancı ot ilacı'), 'herbisit');
  assert.equal(k(null, 'Böcek ilacı 1 L'), 'insektisit');
  assert.equal(k(null, 'Fungusit değil'), 'ilac');
  assert.equal(productKind({ category: 'gubre', productName: 'Kükürt', activeIngredients: 'Kükürt' }), 'gubre');
});
