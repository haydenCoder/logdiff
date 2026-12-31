import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, serializeAdif} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>599<EOR>
`;

test('serializeAdif emits a bounded, parseable record with a fixed header', () => {
  const parsed = parseAdif(adif);
  const out = serializeAdif(parsed, {programId: 'logdiff'});
  assert.equal(out.ok, true, out.reason || '');
  // round trip: the output parses to the same record count and same field values
  const reparsed = parseAdif(out.text);
  assert.equal(reparsed.recordCount, 1);
  assert.equal(reparsed.records[0].fields.CALL, 'W1AW');
  assert.equal(reparsed.records[0].fields.QSO_DATE, '20261201');
  assert.equal(reparsed.records[0].fields.RST_SENT, '599');
  // deterministic: same input -> same bytes
  assert.equal(serializeAdif(parsed, {programId: 'logdiff'}).text, out.text);
});

test('field order is fixed and header text is a bounded synthetic note, not the original', () => {
  const parsed = parseAdif(adif);
  const out = serializeAdif(parsed, {programId: 'logdiff'});
  assert.ok(out.text.includes('synthetic re-export'));
  // record line order: CALL, QSO_DATE, TIME_ON, then remaining fields alphabetically
  const recordLine = out.text.split('<EOH>\n')[1].split('<EOR>')[0];
  const callIdx = recordLine.indexOf('<CALL:');
  const dateIdx = recordLine.indexOf('<QSO_DATE:');
  const timeIdx = recordLine.indexOf('<TIME_ON:');
  assert.ok(callIdx < dateIdx && dateIdx < timeIdx, 'fixed leading field order');
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(serializeAdif(null, {}).ok, false);
  assert.equal(serializeAdif({}, {}).ok, false);
});
