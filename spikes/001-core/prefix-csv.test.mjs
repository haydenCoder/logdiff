import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializePrefixClustersCsv, callsignPrefixClusters} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261202<TIME_ON:6>130000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('prefix clusters CSV: fixed header, sorted by count then prefix', () => {
  const parsed = parseAdif(adif);
  const clusters = callsignPrefixClusters(parsed, {prefixLength: 2});
  const csv = serializePrefixClustersCsv(clusters.clusters);
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'prefix,count,calls');
  assert.equal(lines.length, 3);
  assert.ok(csv.endsWith('\n'));
  assert.ok(lines[1].startsWith('W1,2,'), 'sorted by descending count');
});

test('empty clusters give header only', () => {
  const csv = serializePrefixClustersCsv([]);
  assert.equal(csv.trimEnd().split('\n').length, 1);
});

test('non-array rejected without coercion', () => {
  assert.throws(() => serializePrefixClustersCsv(null), TypeError);
});
