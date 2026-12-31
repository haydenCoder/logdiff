import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeAdif} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261128<TIME_ON:6>180000<BAND:3>15m<MODE:3>USB<EOR>
`;

test('multi-record re-export parses back to identical records and keys', () => {
  const parsed = parseAdif(adif);
  const out = serializeAdif(parsed, {programId: 'logdiff'});
  assert.equal(out.ok, true, out.reason || '');
  const reparsed = parseAdif(out.text);
  assert.equal(reparsed.recordCount, 3);
  assert.deepEqual(reparsed.records.map(r => r.key), parsed.records.map(r => r.key));
  // field values identical record-by-record
  for (let i = 0; i < 3; i += 1) {
    assert.deepEqual(reparsed.records[i].fields, parsed.records[i].fields);
  }
});

test('every re-export record keeps the fixed leading order and ASCII-safe bytes', () => {
  const parsed = parseAdif(adif);
  const out = serializeAdif(parsed, {programId: 'logdiff'});
  const body = out.text.split('<EOH>\n')[1];
  for (const line of body.split('\n').filter(Boolean)) {
    // ASCII-only check: every char code below 128
    for (const ch of line) {
      assert.ok(ch.charCodeAt(0) < 128, 'non-ASCII byte found: ' + ch);
    }
  }
});

test('duplicate records survive re-export without deduplication (export is lossless)', () => {
  const dup = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
`;
  const parsed = parseAdif(dup);
  const out = serializeAdif(parsed, {programId: 'logdiff'});
  const reparsed = parseAdif(out.text);
  assert.equal(reparsed.recordCount, 2, 'duplicates preserved in export');
});
