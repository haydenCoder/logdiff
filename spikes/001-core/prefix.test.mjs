import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, callsignPrefixClusters} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261202<TIME_ON:6>130000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('callsigns cluster by their first two characters (prefix number)', () => {
  const parsed = parseAdif(adif);
  const r = callsignPrefixClusters(parsed, { prefixLength: 2 });
  assert.equal(r.ok, true, r.reason || '');
  assert.equal(r.clusters.length, 2);
  const w1 = r.clusters.find(c => c.prefix === 'W1');
  assert.equal(w1.count, 2);
  assert.deepEqual(w1.calls, ['W1AW']);
  const k3 = r.clusters.find(c => c.prefix === 'K3');
  assert.equal(k3.count, 1);
});

test('clusters sorted by count descending then prefix', () => {
  const parsed = parseAdif(adif);
  const r = callsignPrefixClusters(parsed, { prefixLength: 1 });
  // W prefix: 2 contacts; K prefix: 1
  assert.deepEqual(r.clusters.map(c => c.prefix), ['W', 'K']);
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(callsignPrefixClusters(null, {}).ok, false);
  assert.equal(callsignPrefixClusters({}, {}).ok, false);
});
