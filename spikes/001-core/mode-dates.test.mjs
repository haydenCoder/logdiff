import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, modeDateRanges} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261128<TIME_ON:6>180000<BAND:3>15m<MODE:3>SSB<EOR>
`;

test('per-mode first and last dates with counts', () => {
  const parsed = parseAdif(adif);
  const r = modeDateRanges(parsed);
  assert.equal(r.ok, true, r.reason || '');
  const ssb = r.rows.find(x => x.mode === 'SSB');
  assert.equal(ssb.firstDate, '20261128');
  assert.equal(ssb.lastDate, '20261201');
  assert.equal(ssb.count, 2);
  const cw = r.rows.find(x => x.mode === 'CW');
  assert.equal(cw.firstDate, '20261205');
  assert.equal(cw.lastDate, '20261205');
  assert.equal(cw.count, 1);
});

test('blank mode is a real row, never dropped', () => {
  const sparse = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<EOR>
`;
  const parsed = parseAdif(sparse);
  const r = modeDateRanges(parsed);
  assert.equal(r.ok, true);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].mode, '');
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(modeDateRanges(null).ok, false);
  assert.equal(modeDateRanges({}).ok, false);
});
