import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeAdifByBand} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261128<TIME_ON:6>180000<BAND:3>20m<MODE:3>USB<EOR>
`;

test('band export keeps only the entered band, case-insensitive', () => {
  const parsed = parseAdif(adif);
  const r = serializeAdifByBand(parsed, '20M');
  assert.equal(r.ok, true, r.reason || '');
  const reparsed = parseAdif(r.text);
  assert.equal(reparsed.recordCount, 2);
  assert.ok(reparsed.records.every(x => x.band === '20m'));
  assert.equal(r.excludedCount, 1);
});

test('no match yields header-only ADIF, not an error', () => {
  const parsed = parseAdif(adif);
  const r = serializeAdifByBand(parsed, '2m');
  assert.equal(r.ok, true);
  // a header-only text has no records -> parseAdif rejects it; the export itself is empty
  assert.equal(r.recordCount, 0);
});

test('invalid band or log rejected without coercion', () => {
  const parsed = parseAdif(adif);
  assert.equal(serializeAdifByBand(parsed, '').ok, false);
  assert.equal(serializeAdifByBand(null, '20m').ok, false);
});
