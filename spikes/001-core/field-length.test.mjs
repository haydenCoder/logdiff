import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, fieldLengthSummary} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('fieldLengthSummary reports per-field min/max/mean lengths', () => {
  const parsed = parseAdif(adif);
  const r = fieldLengthSummary(parsed);
  assert.equal(r.ok, true, r.reason || '');
  const call = r.rows.find(x => x.field === 'CALL');
  assert.equal(call.min, 4);
  assert.equal(call.max, 4);
  assert.equal(call.mean, 4);
  const band = r.rows.find(x => x.field === 'BAND');
  assert.equal(band.count, 2);
  assert.equal(band.max, 3);
  // records 1 has MODE (3) and record 2 has MODE (2) -> min 2 max 3
  const mode = r.rows.find(x => x.field === 'MODE');
  assert.equal(mode.min, 2);
  assert.equal(mode.max, 3);
});

test('rows are sorted alphabetically by field name', () => {
  const parsed = parseAdif(adif);
  const r = fieldLengthSummary(parsed);
  const names = r.rows.map(x => x.field);
  assert.deepEqual(names, [...names].sort());
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(fieldLengthSummary(null).ok, false);
  assert.equal(fieldLengthSummary({}).ok, false);
});
