import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, bandModeSummary, serializeSummaryCsv} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>130000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>140000<BAND:3>20m<MODE:2>CW<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261202<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('summary groups parsed records by band and mode with deterministic counts', () => {
  const parsed = parseAdif(adif);
  const r = bandModeSummary(parsed);
  assert.equal(r.ok, true, r.reason || '');
  const b20ssb = r.rows.find(x => x.band === '20m' && x.mode === 'SSB');
  assert.equal(b20ssb.count, 2);
  const b20cw = r.rows.find(x => x.band === '20m' && x.mode === 'CW');
  assert.equal(b20cw.count, 1);
  const b40cw = r.rows.find(x => x.band === '40m' && x.mode === 'CW');
  assert.equal(b40cw.count, 1);
  assert.equal(r.totalRecords, 4);
});

test('CSV export: fixed header, sorted deterministic rows', () => {
  const parsed = parseAdif(adif);
  const r = bandModeSummary(parsed);
  const csv = serializeSummaryCsv(r);
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'band,mode,count');
  assert.equal(lines.length, 4);
  assert.ok(csv.endsWith('\n'));
  // sorted by band then mode
  assert.deepEqual(lines.slice(1).map(l => l.split(',').slice(0, 2).join('|')),
    ['20m|CW', '20m|SSB', '40m|CW']);
});

test('records without band or mode fall into explicit (blank) rows, never dropped', () => {
  const sparse = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<EOR>
`;
  const parsed = parseAdif(sparse);
  const r = bandModeSummary(parsed);
  assert.equal(r.ok, true);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].band, '');
  assert.equal(r.rows[0].mode, '');
  assert.equal(r.rows[0].count, 1);
});

test('invalid parsed log rejected without coercion', () => {
  assert.equal(bandModeSummary({}).ok, false);
  assert.equal(bandModeSummary(null).ok, false);
});
