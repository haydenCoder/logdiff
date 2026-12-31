import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeDailyCsv, dailyHistogram} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>100000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>103000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('daily CSV: fixed header sorted by date', () => {
  const parsed = parseAdif(adif);
  const hist = dailyHistogram(parsed);
  const csv = serializeDailyCsv(hist.rows);
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'date,count');
  assert.equal(lines.length, 3);
  assert.ok(csv.endsWith('\n'));
  assert.ok(lines[1].startsWith('20261201,'));
});

test('empty rows give header only', () => {
  assert.equal(serializeDailyCsv([]).trimEnd().split('\n').length, 1);
});

test('non-array rejected without coercion', () => {
  assert.throws(() => serializeDailyCsv(null), TypeError);
});
