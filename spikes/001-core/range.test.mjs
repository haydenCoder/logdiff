import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, bandModeSummaryForRange} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>120000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>W1AW<QSO_DATE:8>20261202<TIME_ON:6>130000<BAND:3>20m<MODE:2>CW<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261205<TIME_ON:6>090000<BAND:3>40m<MODE:2>CW<EOR>
`;

test('range filter keeps only records inside the inclusive YYYYMMDD bounds', () => {
  const parsed = parseAdif(adif);
  const r = bandModeSummaryForRange(parsed, { startDate: '20261202', endDate: '20261205' });
  assert.equal(r.ok, true, r.reason || '');
  assert.equal(r.includedRecords, 2);
  assert.equal(r.excludedRecords, 1);
  assert.equal(r.rows.length, 2);
  assert.ok(r.rows.find(x => x.band === '20m' && x.mode === 'CW'));
  assert.ok(r.rows.find(x => x.band === '40m' && x.mode === 'CW'));
});

test('an open-ended bound (empty string) keeps that side unbounded', () => {
  const parsed = parseAdif(adif);
  const r = bandModeSummaryForRange(parsed, { startDate: '', endDate: '20261202' });
  assert.equal(r.ok, true);
  assert.equal(r.includedRecords, 2);
});

test('invalid bounds are rejected without coercion', () => {
  const parsed = parseAdif(adif);
  assert.equal(bandModeSummaryForRange(parsed, { startDate: '2026-12-02', endDate: '' }).ok, false);
  assert.equal(bandModeSummaryForRange(parsed, { startDate: '20261299', endDate: '' }).ok, false);
  assert.equal(bandModeSummaryForRange(parsed, { startDate: '20261205', endDate: '20261201' }).ok, false);
});

test('a range excluding everything yields zero rows and full exclusion counts', () => {
  const parsed = parseAdif(adif);
  const r = bandModeSummaryForRange(parsed, { startDate: '20270101', endDate: '20270102' });
  assert.equal(r.ok, true);
  assert.equal(r.includedRecords, 0);
  assert.equal(r.excludedRecords, 3);
  assert.equal(r.rows.length, 0);
});
