import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeAdifByMode} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261128<TIME_ON:6>180000<BAND:3>20m<MODE:3>SSB<EOR>
`;

test('mode export keeps only the entered mode, case-insensitive', () => {
  const parsed = parseAdif(adif);
  const r = serializeAdifByMode(parsed, 'ssb');
  assert.equal(r.ok, true, r.reason || '');
  const reparsed = parseAdif(r.text);
  assert.equal(reparsed.recordCount, 2);
  assert.ok(reparsed.records.every(x => x.mode === 'SSB'));
  assert.equal(r.excludedCount, 1);
});

test('no match yields an empty export, not an error', () => {
  const parsed = parseAdif(adif);
  const r = serializeAdifByMode(parsed, 'FT8');
  assert.equal(r.ok, true);
  assert.equal(r.recordCount, 0);
});

test('invalid mode or log rejected without coercion', () => {
  const parsed = parseAdif(adif);
  assert.equal(serializeAdifByMode(parsed, '').ok, false);
  assert.equal(serializeAdifByMode(null, 'CW').ok, false);
});
