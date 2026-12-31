import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, changedFieldsForMatchedKeys, changeFrequency} from './adif.mjs';

const adifA = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>579<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>130000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>599<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>140000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>589<EOR>
`;
const adifB = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>599<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>130000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>589<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>140000<BAND:3>20m<MODE:3>SSB<RST_SENT:3>599<EOR>
`;

test('frequency counts changed fields across matched keys, sorted by count then name', () => {
  const a = parseAdif(adifA);
  const b = parseAdif(adifB);
  const changed = changedFieldsForMatchedKeys(a, b);
  const r = changeFrequency(changed);
  assert.equal(r.ok, true, r.reason || '');
  // all 3 matched keys changed rst_sent
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].field, 'rst_sent');
  assert.equal(r.rows[0].count, 3);
});

test('mixed fields sort by descending count then alphabetical name', () => {
  const changed = {
    ok: true,
    matchedKeys: 3,
    changedRecords: [
      { key: 'a', fields: [{ field: 'band', inA: 'x', inB: 'y' }, { field: 'rst_sent', inA: '1', inB: '2' }] },
      { key: 'b', fields: [{ field: 'band', inA: 'x', inB: 'y' }] },
      { key: 'c', fields: [{ field: 'mode', inA: 'x', inB: 'y' }] },
    ],
    scope: 'test'
  };
  const r = changeFrequency(changed);
  assert.deepEqual(r.rows.map(x => x.field), ['band', 'mode', 'rst_sent']);
  assert.deepEqual(r.rows.map(x => x.count), [2, 1, 1]);
});

test('invalid result rejected without coercion', () => {
  assert.equal(changeFrequency(null).ok, false);
  assert.equal(changeFrequency({ok: false}).ok, false);
});
