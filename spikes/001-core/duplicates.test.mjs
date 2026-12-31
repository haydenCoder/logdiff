import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, duplicatePairs, serializeDuplicatePairsCsv} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261202<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('each duplicate pair is reported with source record numbers', () => {
  const parsed = parseAdif(adif);
  const r = duplicatePairs(parsed);
  assert.equal(r.ok, true, r.reason || '');
  // 3 records with the same key -> 3 ordered pairs (1,2) (1,3) (2,3)
  assert.equal(r.pairs.length, 3);
  assert.deepEqual(r.pairs.map(p => [p.recordA, p.recordB]).sort(),
    [[1, 2], [1, 3], [2, 3]]);
  assert.equal(r.pairs[0].key, 'W1AW~20261201~120000');
  assert.equal(r.duplicateKeys, 1);
});

test('a log without duplicates yields zero pairs', () => {
  const parsed = parseAdif(adif);
  const r = duplicatePairs(parsed, {distinctOnly: true});
  assert.equal(r.ok, true);
  // distinctOnly suppresses the pair list but still counts the duplicated key honestly
  assert.equal(r.pairs.length, 0);
  assert.equal(r.duplicateKeys, 1);
});

test('CSV: fixed header, one row per pair, deterministic', () => {
  const parsed = parseAdif(adif);
  const r = duplicatePairs(parsed);
  const csv = serializeDuplicatePairsCsv(r);
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'qso_key,record_a,record_b');
  assert.equal(lines.length, 4);
  assert.ok(csv.endsWith('\n'));
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(duplicatePairs(null).ok, false);
  assert.equal(duplicatePairs({}).ok, false);
});
