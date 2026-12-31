import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, countBetweenDates} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261202<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261205<TIME_ON:6>180000<BAND:3>15m<MODE:3>USB<EOR>
`;

test('countBetweenDates is exclusive of both bounds by definition', () => {
  const parsed = parseAdif(adif);
  const r = countBetweenDates(parsed, { startDate: '20261201', endDate: '20261205' });
  assert.equal(r.ok, true, r.reason || '');
  // only 20261202 is strictly between
  assert.equal(r.count, 1);
  assert.equal(r.startDate, '20261201');
  assert.equal(r.endDate, '20261205');
});

test('adjacent dates give zero', () => {
  const parsed = parseAdif(adif);
  const r = countBetweenDates(parsed, { startDate: '20261201', endDate: '20261202' });
  assert.equal(r.ok, true);
  assert.equal(r.count, 0);
});

test('invalid or reversed bounds rejected without coercion', () => {
  const parsed = parseAdif(adif);
  assert.equal(countBetweenDates(parsed, { startDate: 'bad', endDate: '' }).ok, false);
  assert.equal(countBetweenDates(parsed, { startDate: '20261205', endDate: '20261201' }).ok, false);
  assert.equal(countBetweenDates(null, { startDate: '', endDate: '' }).ok, false);
});
