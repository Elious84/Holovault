import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csv } from './csv';
test('CSV français, caractères spéciaux et formules externes neutralisées', () => {
  assert.equal(csv([['a;"b', '=1+2', -3.5, null]]), '\uFEFF"a;""b";"\'=1+2";"-3,5";""');
});
