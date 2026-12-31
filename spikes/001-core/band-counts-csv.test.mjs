import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeBandCountsCsv, bandDateRanges} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('band counts CSV from the date-range rows: fixed header, sorted', () => {
  const parsed = parseAdif(adif);
  const ranges = bandDateRanges(parsed);
  const csv = serializeBandCountsCsv(ranges.rows);
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'band,count,first_date,last_date');
  assert.equal(lines.length, 3);
  assert.ok(csv.endsWith('\n'));
  assert.ok(lines.includes('20m,1,20261201,20261201'));
  assert.ok(lines.includes('40m,1,20261205,20261205'));
});

test('empty rows give header only', () => {
  const csv = serializeBandCountsCsv([]);
  assert.equal(csv.trimEnd().split('\n').length, 1);
});

test('non-array rejected without coercion', () => {
  assert.throws(() => serializeBandCountsCsv(null), TypeError);
});
