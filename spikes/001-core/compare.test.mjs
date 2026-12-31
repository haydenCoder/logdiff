import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, bandModeCrossCompare} from './adif.mjs';

const adifA = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261202<TIME_ON:6>130000<BAND:3>20m<MODE:2>CW<EOR>
`;
const adifB = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>K3LR<QSO_DATE:8>20261203<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261204<TIME_ON:6>140000<BAND:3>20m<MODE:3>SSB<EOR>
`;

test('cross compare lists pairs present in one file but not the other', () => {
  const a = parseAdif(adifA);
  const b = parseAdif(adifB);
  const r = bandModeCrossCompare(a, b);
  assert.equal(r.ok, true, r.reason || '');
  const keys = r.rows.map(x => x.scope + ':' + x.band + '/' + x.mode).sort();
  // A has 20m/CW, B doesn't; B has 40m/CW, A doesn't; 20m/SSB is in both
  assert.ok(keys.includes('onlyA:20m/CW'), keys.join(','));
  assert.ok(keys.includes('onlyB:40m/CW'), keys.join(','));
  assert.equal(r.rows.filter(x => x.scope === 'both').length, 1);
});

test('identical logs produce only shared rows', () => {
  const a = parseAdif(adifA);
  const r = bandModeCrossCompare(a, a);
  assert.equal(r.ok, true);
  assert.equal(r.rows.filter(x => x.scope !== 'both').length, 0);
});

test('invalid logs rejected without coercion', () => {
  assert.equal(bandModeCrossCompare({}, {}).ok, false);
  assert.equal(bandModeCrossCompare(null, null).ok, false);
});
