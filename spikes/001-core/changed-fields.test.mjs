import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, changedFieldsForMatchedKeys, serializeChangedFieldsCsv} from './adif.mjs';

const adifA = `Logdiff change-detail test fixture A; synthetic, not an on-air record.
<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>599<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>130000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>579<EOR>
`;
const adifB = `Logdiff change-detail test fixture B; synthetic, not an on-air record.
<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>599<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>130000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>599<EOR>
`;

test('same key with a changed field is reported per changed field only', () => {
  const a = parseAdif(adifA);
  const b = parseAdif(adifB);
  const r = changedFieldsForMatchedKeys(a, b);
  assert.equal(r.ok, true);
  // The 120000 record is identical; the 130000 record differs in RST_SENT only.
  assert.equal(r.matchedKeys, 2);
  assert.equal(r.changedRecords.length, 1);
  const rec = r.changedRecords[0];
  assert.equal(rec.key, 'W1AW~20261201~130000');
  assert.equal(rec.fields.length, 1);
  assert.equal(rec.fields[0].field, 'rst_sent');
  assert.equal(rec.fields[0].inA, '579');
  assert.equal(rec.fields[0].inB, '599');
});

test('identical logs produce zero changed records', () => {
  const a = parseAdif(adifA);
  const r = changedFieldsForMatchedKeys(a, a);
  assert.equal(r.ok, true);
  assert.equal(r.changedRecords.length, 0);
});

test('records present in only one file are out of scope, never reported as changed', () => {
  const adifC = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261202<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;
  const a = parseAdif(adifA);
  const b = parseAdif(adifC);
  const r = changedFieldsForMatchedKeys(a, b);
  assert.equal(r.ok, true);
  assert.equal(r.matchedKeys, 1);
  // The W1AW 120000 record exists in both, but B's copy omits RST_SENT:
  // a missing field is a changed field (599 vs empty), never silently ignored.
  assert.equal(r.changedRecords.length, 1);
  assert.equal(r.changedRecords[0].fields[0].field, 'rst_sent');
  assert.equal(r.changedRecords[0].fields[0].inA, '599');
  assert.equal(r.changedRecords[0].fields[0].inB, '');
});

test('CSV export: header + one row per changed field, deterministic order', () => {
  const a = parseAdif(adifA);
  const b = parseAdif(adifB);
  const r = changedFieldsForMatchedKeys(a, b);
  const csv = serializeChangedFieldsCsv(r);
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'qso_key,field,in_file_a,in_file_b');
  assert.equal(lines.length, 2);
  assert.ok(csv.endsWith('\n'));
  assert.ok(lines[1].startsWith('W1AW~20261201~130000,rst_sent,579,599'));
});

test('invalid parsed logs rejected without coercion', () => {
  assert.equal(changedFieldsForMatchedKeys({}, {}).ok, false);
  assert.equal(changedFieldsForMatchedKeys(null, null).ok, false);
});
