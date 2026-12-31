import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, mergePreview} from './adif.mjs';

const adifA = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
`;
const adifB = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('merge preview keeps the first occurrence and reports the counts', () => {
  const a = parseAdif(adifA);
  const b = parseAdif(adifB);
  const r = mergePreview(a, b);
  assert.equal(r.ok, true, r.reason || '');
  assert.equal(r.totalRecords, 2);
  assert.equal(r.takenFromA, 1);
  assert.equal(r.takenFromB, 1);
  assert.equal(r.duplicatesSkipped, 1);
  // the merged key list has both keys exactly once
  const keys = r.mergedKeys;
  assert.equal(keys.length, 2);
  assert.ok(keys.includes('W1AW~20261201~120000'));
  assert.ok(keys.includes('K3LR~20261205~090000'));
});

test('invalid logs rejected without coercion', () => {
  assert.equal(mergePreview(null, null).ok, false);
  assert.equal(mergePreview({}, {}).ok, false);
});
