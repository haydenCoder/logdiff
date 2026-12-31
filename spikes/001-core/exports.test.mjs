import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, changedFieldsForMatchedKeys, serializeChangedFieldsJson,
        bandModeSummary, serializeSummaryJson} from './adif.mjs';

const adifA = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>599<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>130000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>579<EOR>
`;
const adifB = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>599<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>130000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>599<EOR>
`;

test('changed-fields JSON pins the schema and embeds the records', () => {
  const a = parseAdif(adifA);
  const b = parseAdif(adifB);
  const changed = changedFieldsForMatchedKeys(a, b);
  const r = serializeChangedFieldsJson(changed, {page: 'logdiff-app'});
  assert.equal(r.ok, true, r.reason || '');
  assert.equal(r.json.schema, 'logdiff.changed-fields.2');
  assert.equal(r.json.matchedKeys, 2);
  assert.equal(r.json.changedRecords.length, 1);
  assert.ok(r.json.limitations.some(l => /not contact verification/i.test(l)));
});

test('summary JSON pins its own schema', () => {
  const parsed = parseAdif(adifA);
  const summary = bandModeSummary(parsed);
  const r = serializeSummaryJson(summary, {page: 'logdiff-app'});
  assert.equal(r.ok, true, r.reason || '');
  assert.equal(r.json.schema, 'logdiff.band-mode-summary.2');
  assert.equal(r.json.totalRecords, 2);
  assert.equal(r.json.rows.length, 1);
});

test('rejects wrong result shapes without coercion', () => {
  assert.equal(serializeChangedFieldsJson({ok: false}, {}).ok, false);
  assert.equal(serializeSummaryJson(null, {}).ok, false);
});

test('both JSONs are stable under stringify round trips', () => {
  const a = parseAdif(adifA);
  const b = parseAdif(adifB);
  const cj = serializeChangedFieldsJson(changedFieldsForMatchedKeys(a, b), {}).json;
  assert.deepEqual(JSON.parse(JSON.stringify(cj)), cj);
  const sj = serializeSummaryJson(bandModeSummary(a), {}).json;
  assert.deepEqual(JSON.parse(JSON.stringify(sj)), sj);
});
