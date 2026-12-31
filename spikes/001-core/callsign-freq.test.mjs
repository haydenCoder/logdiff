import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, callsignFrequency} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261202<TIME_ON:6>130000<BAND:3>20m<MODE:2>CW<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261203<TIME_ON:6>140000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('callsign frequency counts and sorts by descending count then name', () => {
  const parsed = parseAdif(adif);
  const r = callsignFrequency(parsed);
  assert.equal(r.ok, true, r.reason || '');
  assert.deepEqual(r.rows, [
    { call: 'W1AW', count: 3 },
    { call: 'K3LR', count: 1 },
  ]);
  assert.equal(r.totalRecords, 4);
  assert.equal(r.distinctCalls, 2);
});

test('limit bounds the returned rows (top-N), preserving order', () => {
  const parsed = parseAdif(adif);
  const r = callsignFrequency(parsed, { limit: 1 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.rows, [{ call: 'W1AW', count: 3 }]);
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(callsignFrequency(null).ok, false);
  assert.equal(callsignFrequency({}).ok, false);
});
