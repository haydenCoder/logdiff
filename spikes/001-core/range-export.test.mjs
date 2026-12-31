import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeAdifRange, serializeAdif} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261128<TIME_ON:6>180000<BAND:3>15m<MODE:3>USB<EOR>
`;

test('range export keeps only records inside [start, end] indexes', () => {
  const parsed = parseAdif(adif);
  const r = serializeAdifRange(parsed, { startIndex: 2, endIndex: 3 });
  assert.equal(r.ok, true, r.reason || '');
  const reparsed = parseAdif(r.text);
  assert.equal(reparsed.recordCount, 2);
  // parseAdif renumbers records from 1; the KEYs identify the original records
  assert.deepEqual(reparsed.records.map(x => x.key), ['K3LR~20261205~090000', 'W2XYZ~20261128~180000']);
});

test('full range equals the plain export', () => {
  const parsed = parseAdif(adif);
  const full = serializeAdifRange(parsed, { startIndex: 1, endIndex: 3 });
  const plain = serializeAdif(parsed, {programId: 'logdiff'});
  assert.equal(full.text, plain.text);
});

test('invalid or reversed ranges rejected without coercion', () => {
  const parsed = parseAdif(adif);
  assert.equal(serializeAdifRange(parsed, { startIndex: 0, endIndex: 3 }).ok, false);
  assert.equal(serializeAdifRange(parsed, { startIndex: 3, endIndex: 2 }).ok, false);
  assert.equal(serializeAdifRange(parsed, { startIndex: 1, endIndex: 99 }).ok, false);
});
