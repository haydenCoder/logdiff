import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, logDateRange} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261128<TIME_ON:6>180000<BAND:3>15m<MODE:3>USB<EOR>
`;

test('logDateRange returns the machine-derived min and max QSO_DATE', () => {
  const parsed = parseAdif(adif);
  const r = logDateRange(parsed);
  assert.equal(r.ok, true, r.reason || '');
  assert.equal(r.minDate, '20261128');
  assert.equal(r.maxDate, '20261205');
  assert.equal(r.recordCount, 3);
  assert.equal(r.spanDays, 7); // 2026-11-28 to 2026-12-05
});

test('a single-record log has zero span', () => {
  const parsed = parseAdif(adif);
  const r = logDateRange(parsed, { filterDate: '20261201' });
  assert.equal(r.ok, true);
  assert.equal(r.minDate, '20261201');
  assert.equal(r.maxDate, '20261201');
  assert.equal(r.spanDays, 0);
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(logDateRange(null).ok, false);
  assert.equal(logDateRange({}).ok, false);
});
