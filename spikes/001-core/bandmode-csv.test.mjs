import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeBandModeCsv, bandModeSummary} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('band/mode counts CSV from the summary rows', () => {
  const parsed = parseAdif(adif);
  const summary = bandModeSummary(parsed);
  const csv = serializeBandModeCsv(summary.rows);
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'band,mode,count');
  assert.equal(lines.length, 3);
  assert.ok(csv.endsWith('\n'));
  assert.ok(lines.includes('20m,SSB,1'));
  assert.ok(lines.includes('40m,CW,1'));
});

test('empty rows give header only', () => {
  assert.equal(serializeBandModeCsv([]).trimEnd().split('\n').length, 1);
});

test('non-array rejected without coercion', () => {
  assert.throws(() => serializeBandModeCsv(null), TypeError);
});
