import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeAdif} from './adif.mjs';

const dup = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('deduped re-export keeps one record per key', () => {
  const parsed = parseAdif(dup);
  const out = serializeAdif(parsed, {programId: 'logdiff', dedupe: true});
  assert.equal(out.ok, true, out.reason || '');
  const reparsed = parseAdif(out.text);
  assert.equal(reparsed.recordCount, 2, 'one W1AW copy plus K3LR');
  const keys = reparsed.records.map(r => r.key);
  assert.equal(new Set(keys).size, 2, 'all keys unique');
  assert.equal(out.duplicatesRemoved, 1);
});

test('without the dedupe flag duplicates are preserved (2.6.0 behavior unchanged)', () => {
  const parsed = parseAdif(dup);
  const out = serializeAdif(parsed, {programId: 'logdiff'});
  const reparsed = parseAdif(out.text);
  assert.equal(reparsed.recordCount, 3);
  assert.equal(out.duplicatesRemoved, 0);
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(serializeAdif(null, {dedupe: true}).ok, false);
});
