import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, bandDateRanges} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261128<TIME_ON:6>180000<BAND:3>20m<MODE:3>USB<EOR>
`;

test('per-band first and last dates with counts', () => {
  const parsed = parseAdif(adif);
  const r = bandDateRanges(parsed);
  assert.equal(r.ok, true, r.reason || '');
  const b20 = r.rows.find(x => x.band === '20m');
  assert.equal(b20.firstDate, '20261128');
  assert.equal(b20.lastDate, '20261201');
  assert.equal(b20.count, 2);
  const b40 = r.rows.find(x => x.band === '40m');
  assert.equal(b40.firstDate, '20261205');
  assert.equal(b40.lastDate, '20261205');
  assert.equal(b40.count, 1);
});

test('records without band count as the blank band row', () => {
  const sparse = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<EOR>
`;
  const parsed = parseAdif(sparse);
  const r = bandDateRanges(parsed);
  assert.equal(r.ok, true);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].band, '');
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(bandDateRanges(null).ok, false);
  assert.equal(bandDateRanges({}).ok, false);
});
