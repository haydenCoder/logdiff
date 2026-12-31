import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeCrossCompareCsv, bandModeCrossCompare} from './adif.mjs';

const adifA = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
`;
const adifB = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>K3LR<QSO_DATE:8>20261203<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('cross-compare CSV from the compare rows', () => {
  const a = parseAdif(adifA);
  const b = parseAdif(adifB);
  const cross = bandModeCrossCompare(a, b);
  const csv = serializeCrossCompareCsv(cross.rows);
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'scope,band,mode');
  assert.equal(lines.length, 3);
  assert.ok(csv.endsWith('\n'));
  assert.ok(lines.includes('onlyA,20m,SSB'));
  assert.ok(lines.includes('onlyB,40m,CW'));
});

test('empty rows give header only', () => {
  assert.equal(serializeCrossCompareCsv([]).trimEnd().split('\n').length, 1);
});

test('non-array rejected without coercion', () => {
  assert.throws(() => serializeCrossCompareCsv(null), TypeError);
});
