import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, dailyHistogram} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261201<TIME_ON:6>130000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>15m<MODE:3>USB<EOR>
`;

test('dailyHistogram counts contacts per UTC date, sorted by date', () => {
  const parsed = parseAdif(adif);
  const r = dailyHistogram(parsed);
  assert.equal(r.ok, true, r.reason || '');
  assert.deepEqual(r.rows, [
    { date: '20261201', count: 2 },
    { date: '20261205', count: 1 },
  ]);
  assert.equal(r.totalRecords, 3);
  assert.equal(r.activeDays, 2);
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(dailyHistogram(null).ok, false);
  assert.equal(dailyHistogram({}).ok, false);
});
