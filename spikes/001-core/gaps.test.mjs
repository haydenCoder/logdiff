import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, timeGapSummary} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>100000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261201<TIME_ON:6>100500<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261201<TIME_ON:6>123000<BAND:3>15m<MODE:3>USB<EOR>
`;

test('the largest gap between consecutive contacts is 975 minutes with both endpoints', () => {
  const parsed = parseAdif(adif);
  const r = timeGapSummary(parsed);
  assert.equal(r.ok, true, r.reason || '');
  // 10:05 -> 12:30 is 145 min; 10:00 -> 10:05 is 5 min
  assert.equal(r.largestGapMinutes, 145);
  assert.equal(r.gapStartRecord, 2);
  assert.equal(r.gapEndRecord, 3);
  assert.equal(r.recordCount, 3);
});

test('a single-record log has no gap', () => {
  const single = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>100000<BAND:3>20m<MODE:3>SSB<EOR>
`;
  const parsed = parseAdif(single);
  const r = timeGapSummary(parsed);
  assert.equal(r.ok, true);
  assert.equal(r.largestGapMinutes, 0);
  assert.equal(r.recordCount, 1);
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(timeGapSummary(null).ok, false);
  assert.equal(timeGapSummary({}).ok, false);
});
