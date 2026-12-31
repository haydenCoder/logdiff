import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeDuplicateKeysCsv, duplicatePairs} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('duplicate keys CSV: one row per duplicated key with its occurrence count', () => {
  const parsed = parseAdif(adif);
  // full mode: 3 same-key records produce 3 pairs -> occurrence count 3
  const r = duplicatePairs(parsed);
  const csv = serializeDuplicateKeysCsv(r);
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'qso_key,occurrences');
  assert.equal(lines.length, 2);
  assert.ok(csv.endsWith('\n'));
  assert.ok(lines.includes('W1AW~20261201~120000,3'));
});

test('a clean log (or distinctOnly mode) gives header only', () => {
  assert.equal(serializeDuplicateKeysCsv({ok: true, duplicateKeys: 0, pairs: [], scope: 'x'}).trimEnd().split('\n').length, 1);
});

test('invalid result rejected without coercion', () => {
  assert.throws(() => serializeDuplicateKeysCsv(null), TypeError);
});
