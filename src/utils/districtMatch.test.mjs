import test from 'node:test';
import assert from 'node:assert/strict';
import { matchDistrictByName } from './locationUtils.ts';

const elazig = [{ name: 'Ağin' }, { name: 'Elaziğ' }, { name: 'Sivrice' }];

test('Merkez ilçesi, il adıyla kayıtlı ilçeye eşlenir', () => {
  assert.equal(matchDistrictByName(elazig, 'Elazığ', 'Merkez')?.name, 'Elaziğ');
});
test('ı/i farkı ve parantezli ad eşlemeyi bozmaz', () => {
  assert.equal(matchDistrictByName(elazig, 'Elazığ', 'Ağın')?.name, 'Ağin');
  assert.equal(matchDistrictByName([{ name: 'Kemalpaşa' }], 'Artvin', 'Kemalpaşa (Artvin)')?.name, 'Kemalpaşa');
});
test('bilinmeyen ilçe null döner', () => {
  assert.equal(matchDistrictByName(elazig, 'Elazığ', 'Yokilçe'), null);
});
