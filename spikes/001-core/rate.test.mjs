import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, hourlyHistogram} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>100000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261201<TIME_ON:6>103000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261201<TIME_ON:6>225900<BAND:3>15m<MODE:3>USB<EOR>
`;

test('hourlyHistogram counts contacts per UTC hour (00-23)', () => {
  const parsed = parseAdif(adif);
  const r = hourlyHistogram(parsed);
  assert.equal(r.ok, true, r.reason || '');
  assert.equal(r.rows.length, 2);  // hours 10 and 22
  const h10 = r.rows.find(x => x.hour === 10);
  assert.equal(h10.count, 2);
  const h22 = r.rows.find(x => x.hour === 22);
  assert.equal(h22.count, 1);
  assert.equal(r.totalRecords, 3);
});

test('rows sorted by hour ascending', () => {
  const parsed = parseAdif(adif);
  const r = hourlyHistogram(parsed);
  assert.deepEqual(r.rows.map(x => x.hour), [10, 22]);
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(hourlyHistogram(null).ok, false);
  assert.equal(hourlyHistogram({}).ok, false);
});
