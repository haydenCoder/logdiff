import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeHourlyJson, hourlyHistogram} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>100000<BAND:3>20m<MODE:3>SSB<EOR>
`;

test('hourly JSON pins the schema', () => {
  const parsed = parseAdif(adif);
  const hist = hourlyHistogram(parsed);
  const r = serializeHourlyJson(hist.rows);
  assert.equal(r.ok, true, r.reason || '');
  assert.equal(r.json.schema, 'logdiff.hourly.1');
  assert.equal(r.json.rows.length, 1);
  assert.ok(r.json.limitations.some(l => /not contact verification/i.test(l)));
});

test('the JSON survives a stringify round trip', () => {
  const j = serializeHourlyJson([]).json;
  assert.deepEqual(JSON.parse(JSON.stringify(j)), j);
});
