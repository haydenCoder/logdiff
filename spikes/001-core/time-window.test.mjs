import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAdif, recordsInTimeWindow} from './adif.mjs';

const adif = `<ADIF_VER:5>3.1.4<PROGRAMID:7>logdiff<EOH>
<CALL:4>W1AW<QSO_DATE:8>20261201<TIME_ON:6>100000<BAND:3>20m<MODE:3>SSB<EOR>
<CALL:4>K3LR<QSO_DATE:8>20261201<TIME_ON:6>103000<BAND:3>40m<MODE:2>CW<EOR>
<CALL:5>W2XYZ<QSO_DATE:8>20261202<TIME_ON:6>103000<BAND:3>15m<MODE:3>USB<EOR>
`;

test('recordsInTimeWindow filters by date and HHMM range (inclusive)', () => {
  const parsed = parseAdif(adif);
  const r = recordsInTimeWindow(parsed, { utcDate: '20261201', startHHMM: '1000', endHHMM: '1030' });
  assert.equal(r.ok, true, r.reason || '');
  // both 20261201 records fall inside 10:00-10:30
  assert.equal(r.records.length, 2);
  assert.deepEqual(r.records.map(x => x.key), [
    'W1AW~20261201~100000', 'K3LR~20261201~103000'
  ]);
});

test('a window on another date selects only that date records', () => {
  const parsed = parseAdif(adif);
  const r = recordsInTimeWindow(parsed, { utcDate: '20261202', startHHMM: '0000', endHHMM: '2359' });
  assert.equal(r.ok, true);
  assert.equal(r.records.length, 1);
  assert.equal(r.records[0].key, 'W2XYZ~20261202~103000');
});

test('invalid date/time bounds rejected without coercion', () => {
  const parsed = parseAdif(adif);
  assert.equal(recordsInTimeWindow(parsed, { utcDate: 'bad', startHHMM: '0000', endHHMM: '2359' }).ok, false);
  assert.equal(recordsInTimeWindow(parsed, { utcDate: '20261201', startHHMM: '99', endHHMM: '2359' }).ok, false);
  assert.equal(recordsInTimeWindow(parsed, { utcDate: '20261201', startHHMM: '1030', endHHMM: '1000' }).ok, false);
});
