import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializePrefixClustersJson, callsignPrefixClusters} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('prefix clusters JSON pins the schema', () => {
  const parsed = parseAdif(adif);
  const clusters = callsignPrefixClusters(parsed, {prefixLength: 2});
  const r = serializePrefixClustersJson(clusters.clusters, {prefixLength: 2});
  assert.equal(r.ok, true, r.reason || '');
  assert.equal(r.json.schema, 'logdiff.prefix-clusters.1');
  assert.equal(r.json.prefixLength, 2);
  assert.equal(r.json.clusters.length, 2);
  assert.ok(r.json.limitations.some(l => /not contact verification/i.test(l)));
});

test('the JSON survives a stringify round trip', () => {
  const parsed = parseAdif(adif);
  const j = serializePrefixClustersJson(
    callsignPrefixClusters(parsed, {prefixLength: 2}).clusters, {prefixLength: 2}).json;
  assert.deepEqual(JSON.parse(JSON.stringify(j)), j);
});
