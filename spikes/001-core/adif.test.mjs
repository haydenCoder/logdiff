import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  parseAdif, diffAdif, serializeDiffCsv, serializeDiffJson,
  MAX_ADIF_BYTES, MAX_RECORDS, MAX_FIELD_LENGTH, SECTION_ORDER
} from './adif.mjs';

// Deterministic synthetic fixtures built here; nothing is an on-air log.
function recordText(r) {
  let text = `<CALL:${r.call.length}>${r.call} <QSO_DATE:8>${r.date} <TIME_ON:${r.time.length}>${r.time}`;
  if (r.band) text += ` <BAND:${r.band.length}>${r.band}`;
  if (r.mode) text += ` <MODE:${r.mode.length}>${r.mode}`;
  if (r.comment) text += ` <COMMENT:${r.comment.length}>${r.comment}`;
  return text;
}
function adifText(records, {header = 'Logdiff synthetic demo log', eol = '\r\n', eoh = true} = {}) {
  const parts = [];
  if (eoh) parts.push(header + eol + '<EOH>' + eol);
  for (const r of records) parts.push(recordText(r) + '<EOR>' + eol);
  return parts.join('');
}
const q = (call, date, time, band, mode, extra = {}) => ({call, date, time, band, mode, ...extra});

const LOG_A = [
  q('W1AW', '20241102', '183000', '20m', 'FT8'),
  q('K3LR', '20241102', '190500', '15m', 'SSB'),
  q('VE3XYZ', '20241102', '191500', '40m', 'CW'),
  q('K1TTT', '20241102', '194500', '20m', 'SSB'),
  q('K1TTT', '20241102', '194500', '20m', 'SSB'),
  q('N2FLD', '20241102', '201500', '30m', 'CW'),
  q('W9SRB', '20241102', '203000', '80m', 'SSB'),
  q('OH2BH', '20241102', '204500', '17m', 'FT8')
];
const LOG_B = [
  q('K3LR', '20241102', '190500', '15m', 'USB'),
  q('VE3XYZ', '20241102', '191500', '40m', 'CW'),
  q('JA1XYZ', '20241102', '210000', '40m', 'CW'),
  q('DL1ABC', '20241102', '200100', '20m', 'FT8'),
  q('DL1ABC', '20241102', '200100', '20m', 'FT8'),
  q('OH2BH', '20241102', '204500', '17m', 'FT8'),
  q('OK1RNA', '20241102', '211500', '30m', 'CW')
];
function demoPair() {
  const parsedA = parseAdif(adifText(LOG_A, {header: 'Synthetic demo log A'}));
  const parsedB = parseAdif(adifText(LOG_B, {header: 'Synthetic demo log B'}));
  return {parsedA, parsedB, diff: diffAdif(parsedA, parsedB, {nameA: 'demo-log-a.adi', nameB: 'demo-log-b.adi'})};
}

test('bounded parse reads field-length headers, header text and record counts', () => {
  const parsed = parseAdif(adifText(LOG_A, {header: 'Synthetic demo log A'}));
  assert.equal(parsed.model, 'bounded adif log');
  assert.equal(parsed.headerText, 'Synthetic demo log A');
  assert.equal(parsed.recordCount, 8);
  const first = parsed.records[0];
  assert.equal(first.call, 'W1AW');
  assert.equal(first.qsoDate, '20241102');
  assert.equal(first.timeOn, '183000');
  assert.equal(first.band, '20m');
  assert.equal(first.mode, 'FT8');
  assert.equal(first.fields.CALL, 'W1AW');
  assert.equal(first.key, 'W1AW~20241102~183000');
  assert.equal(parsed.records[7].index, 8);
});

test('CRLF and LF line endings produce identical parses', () => {
  const crlf = parseAdif(adifText(LOG_A, {eol: '\r\n'}));
  const lf = parseAdif(adifText(LOG_A, {eol: '\n'}));
  assert.equal(crlf.recordCount, lf.recordCount);
  assert.deepEqual(crlf.records.map(r => r.key), lf.records.map(r => r.key));
  assert.deepEqual(crlf.records.map(r => r.mode), lf.records.map(r => r.mode));
});

test('keys normalize callsign case and four-digit times deterministically', () => {
  const parsed = parseAdif(adifText([
    q('w1aw', '20241102', '1830', '20m', 'FT8'),
    q('W1AW', '20241102', '183000', '20m', 'FT8')
  ]));
  assert.equal(parsed.records[0].timeOn, '183000');
  assert.equal(parsed.records[0].key, parsed.records[1].key);
  assert.equal(parsed.records[0].call, 'W1AW');
});

test('incomplete or malformed keys are rejected with the record number', () => {
  assert.throws(() => parseAdif('<EOH>\n<QSO_DATE:8>20241102 <TIME_ON:6>183000 <BAND:3>20m <MODE:3>FT8<EOR>\n'), /Record 1.*CALL/);
  assert.throws(() => parseAdif(adifText([q('W1AW', '2024112', '183000', '20m', 'FT8')])), /Record 1.*QSO_DATE.*eight digits/);
  assert.throws(() => parseAdif(adifText([q('W1AW', '20241102', '183', '20m', 'FT8')])), /Record 1.*TIME_ON/);
  assert.throws(() => parseAdif(adifText([q('W1AW', '20241102', '243000', '20m', 'FT8')])), /Record 1.*valid UTC clock time/);
  assert.throws(() => parseAdif(adifText([q('W1AW', '20241301', '183000', '20m', 'FT8')])), /Record 1.*not a real calendar date/);
  assert.throws(() => parseAdif(adifText([q('W1AW', '18991102', '183000', '20m', 'FT8')])), /Record 1.*bounded keying range/);
});

test('non-ASCII, oversize and over-limit inputs are rejected', () => {
  assert.throws(() => parseAdif(adifText(LOG_A) + 'snowman ' + String.fromCodePoint(0x2603)), /printable ASCII/);
  assert.throws(() => parseAdif('x'.repeat(MAX_ADIF_BYTES + 1)), /bounded 2097152 byte/);
  const many = Array.from({length: MAX_RECORDS + 1}, () => q('W1AW', '20241102', '183000', '20m', 'FT8'));
  assert.throws(() => parseAdif(adifText(many)), /bounded limit of 2000 QSO records/);
  const bigField = '<COMMENT:4097>' + 'y'.repeat(4097) + '<EOR>';
  assert.throws(() => parseAdif('<EOH>' + bigField), new RegExp(`beyond the bounded ${MAX_FIELD_LENGTH}-character`));
});

test('malformed ADIF structure is rejected explicitly', () => {
  assert.throws(() => parseAdif(adifText(LOG_A, {eoh: false})), /missing the <eoh> header terminator/);
  assert.throws(() => parseAdif('<EOH>\n' + recordText(LOG_A[0]).replace('<CALL:4>', '<CALL!4>') + '<EOR>\n'), /not a supported ADIF field tag/);
  assert.throws(() => parseAdif('<EOH>\n<CALL:9>W1AW<EOR>\n'), /declares 9 characters but only 4 remain/);
  assert.throws(() => parseAdif(adifText(LOG_A) + 'trailing text'), /content after the final <eor>/);
  assert.throws(() => parseAdif('<EOH>\nhello without fields<EOR>\n'), /must start with a <tag> marker/);
  assert.throws(() => parseAdif('<EOH>\n<CALL:9>W1AW<QSO_DATE:8>20241102<EOR>\n'), /declared length does not match/);
  assert.throws(() => parseAdif('<EOH>\n'), /no QSO records/);
  assert.throws(() => parseAdif('<EOH>\n<EOR>\n<EOR>\n'), /no QSO records/);
  assert.throws(() => parseAdif('<EOH>\n<CALL:4>W1AW <BAND:12m>20m<EOR>\n'), /field length "12m" must be a nonnegative integer/);
});

test('differ separates only-in, duplicates and matched counts on the demo pair', () => {
  const {parsedA, parsedB, diff} = demoPair();
  assert.equal(diff.model, 'bounded adif set difference');
  assert.equal(diff.schema, 'logdiff.difference.1');
  assert.deepEqual(diff.sections.onlyInA.map(r => r.callsign), ['N2FLD', 'W1AW', 'W9SRB']);
  assert.deepEqual(diff.sections.onlyInB.map(r => r.callsign), ['JA1XYZ', 'OK1RNA']);
  assert.deepEqual(diff.sections.duplicatesInA.map(r => r.callsign), ['K1TTT', 'K1TTT']);
  assert.deepEqual(diff.sections.duplicatesInB.map(r => r.callsign), ['DL1ABC', 'DL1ABC']);
  assert.equal(diff.matchedKeyCount, 3);
  assert.equal(diff.fileA.recordCount, 8);
  assert.equal(diff.fileB.recordCount, 7);
  assert.equal(diff.fileA.distinctKeyCount, 7);
  assert.equal(diff.fileB.distinctKeyCount, 6);
  assert.equal(diff.fileA.duplicateKeyCount, 1);
  assert.equal(diff.fileA.duplicateRecordCount, 2);
  // Every accepted record lands in exactly one listed section or one matched key.
  assert.equal(diff.sections.onlyInA.length + diff.sections.duplicatesInA.length + diff.matchedKeyCount, parsedA.recordCount);
  assert.equal(diff.sections.onlyInB.length + diff.sections.duplicatesInB.length + diff.matchedKeyCount, parsedB.recordCount);
});

test('differ is symmetric under file swap', () => {
  const {parsedA, parsedB, diff} = demoPair();
  const swapped = diffAdif(parsedB, parsedA, {nameA: 'demo-log-b.adi', nameB: 'demo-log-a.adi'});
  assert.deepEqual(swapped.sections.onlyInA.map(r => r.key), diff.sections.onlyInB.map(r => r.key));
  assert.deepEqual(swapped.sections.onlyInB.map(r => r.key), diff.sections.onlyInA.map(r => r.key));
  assert.deepEqual(swapped.sections.duplicatesInA.map(r => r.key), diff.sections.duplicatesInB.map(r => r.key));
  assert.deepEqual(swapped.sections.duplicatesInB.map(r => r.key), diff.sections.duplicatesInA.map(r => r.key));
  assert.equal(swapped.matchedKeyCount, diff.matchedKeyCount);
});

test('duplicate occurrences are listed with occurrence numbers in source order', () => {
  const {diff} = demoPair();
  const dupes = diff.sections.duplicatesInA;
  assert.deepEqual(dupes.map(r => r.occurrence), [1, 2]);
  assert.deepEqual(dupes.map(r => r.recordNumber), [4, 5]);
  assert.deepEqual(dupes.map(r => r.occurrenceCount), [2, 2]);
  assert.equal(dupes[0].sectionLabel, 'DUPLICATES IN A');
  const dupesB = diff.sections.duplicatesInB;
  assert.deepEqual(dupesB.map(r => r.recordNumber), [4, 5]);
});

test('ordering is deterministic: sorted by key, then source record number', () => {
  const shuffled = parseAdif(adifText([LOG_A[7], LOG_A[5], LOG_A[0], LOG_A[6], LOG_A[1], LOG_A[2], LOG_A[4], LOG_A[3]]));
  const other = parseAdif(adifText(LOG_B));
  const diff = diffAdif(shuffled, other);
  const keys = diff.sections.onlyInA.map(r => r.key);
  assert.deepEqual(keys, [...keys].sort());
  const reference = diffAdif(parseAdif(adifText(LOG_A)), other);
  assert.deepEqual(diff.sections.onlyInA.map(r => r.callsign), reference.sections.onlyInA.map(r => r.callsign));
  const dupKeys = diff.sections.duplicatesInA.map(r => r.occurrence);
  assert.deepEqual(dupKeys, [1, 2]);
});

test('repeated field tags keep the first occurrence and are counted', () => {
  const text = '<EOH>\n<CALL:4>W1AW <QSO_DATE:8>20241102 <TIME_ON:6>183000 <COMMENT:5>first <COMMENT:6>second<EOR>\n';
  const parsed = parseAdif(text);
  assert.equal(parsed.records[0].fields.COMMENT, 'first');
  assert.deepEqual(parsed.records[0].repeatedFieldTags, ['COMMENT']);
});

test('serializeDiffCsv emits the fixed header, section names and LF-only rows', () => {
  const {diff} = demoPair();
  const csv = serializeDiffCsv(diff);
  const lines = csv.split('\n');
  assert.equal(lines[0], 'section,callsign,qso_date_utc,time_on_utc,band,mode,record_number,occurrence,occurrence_count,dedup_key');
  assert.equal(lines[lines.length - 1], '', 'the export ends with exactly one trailing newline');
  const rows = lines.slice(1, -1);
  assert.equal(rows.length, 9);
  assert.ok(rows[0].startsWith('only_in_a,N2FLD,20241102,201500,30m,CW,6,1,1,'));
  assert.ok(rows[3].startsWith('only_in_b,JA1XYZ,20241102,210000,40m,CW,'));
  assert.ok(rows[5].startsWith('duplicates_in_a,K1TTT,20241102,194500,20m,SSB,4,1,2,'));
  assert.ok(rows[7].startsWith('duplicates_in_b,DL1ABC,20241102,200100,20m,FT8,4,1,2,'));
  assert.ok(!csv.includes('\r'));
  const sectionsInOrder = rows.map(row => row.split(',')[0]);
  assert.deepEqual([...new Set(sectionsInOrder)], ['only_in_a', 'only_in_b', 'duplicates_in_a', 'duplicates_in_b']);
});

test('serializeDiffJson pins schema, ordering and honest limitation strings', () => {
  const {diff} = demoPair();
  const json = JSON.parse(serializeDiffJson(diff, {page: 'logdiff-app'}));
  assert.equal(json.schema, 'logdiff.difference.1');
  assert.equal(json.page, 'logdiff-app');
  assert.equal(json.requiresMeasurementValidation, true);
  assert.equal(json.notOnAirEvidence, true);
  assert.deepEqual(json.sectionOrder, SECTION_ORDER);
  assert.match(json.ordering, /ONLY IN A, ONLY IN B, DUPLICATES IN A, DUPLICATES IN B/);
  assert.ok(json.limitations.some(line => /not an on-air log/.test(line)));
  assert.ok(json.limitations.some(line => /synthetic/.test(line)));
  assert.ok(json.limitations.some(line => /no file content is uploaded/.test(line)));
  assert.equal(json.sections.onlyInA.length, 3);
});

test('export guards reject wrong models and unsafe CSV values', () => {
  assert.throws(() => serializeDiffCsv(null), /bounded computed ADIF set difference/);
  assert.throws(() => serializeDiffJson({model: 'something else'}), /bounded computed ADIF set difference/);
  const {diff} = demoPair();
  const tampered = JSON.parse(JSON.stringify(diff));
  tampered.sections.onlyInA[0].callsign = 'W1,AW';
  tampered.model = 'bounded adif set difference';
  tampered.sections = tampered.sections;
  assert.throws(() => serializeDiffCsv(tampered), /comma-free, quote-free/);
  assert.throws(() => diffAdif({model: 'nope'}, {model: 'bounded adif log'}), /parsed ADIF log is required for file A/);
  assert.throws(() => diffAdif(parseAdif(adifText(LOG_A)), null), /parsed ADIF log is required for file B/);
});

test('empty optional export fields stay blank while band and mode text stays bounded', () => {
  const parsed = parseAdif('<EOH>\n<CALL:4>W1AW <QSO_DATE:8>20241102 <TIME_ON:6>183000 <BAND:0> <MODE:3>FT8<EOR>\n');
  assert.equal(parsed.records[0].band, null);
  assert.equal(parsed.records[0].mode, 'FT8');
  assert.throws(() => parseAdif('<EOH>\n<CALL:4>W1AW <QSO_DATE:8>20241102 <TIME_ON:6>183000 <BAND:4>2,0m<EOR>\n'), /BAND value/);
  assert.throws(() => parseAdif('<EOH>\n<CALL:4>W1AW <QSO_DATE:8>20241102 <TIME_ON:6>183000 <MODE:26>' + 'x'.repeat(26) + '<EOR>\n'), /MODE value/);
});

test('the bundled sample demo pair parses and differs to the documented counts', () => {
  const textA = readFileSync(new URL('../../samples/demo-log-a.adi', import.meta.url), 'utf8');
  const textB = readFileSync(new URL('../../samples/demo-log-b.adi', import.meta.url), 'utf8');
  const parsedA = parseAdif(textA);
  const parsedB = parseAdif(textB);
  for (const parsed of [parsedA, parsedB]) {
    for (const record of parsed.records) {
      assert.match(record.fields.COMMENT ?? '', /SYNTHETIC/, 'every demo record must be labelled synthetic in its comment field');
    }
  }
  assert.match(parsedA.headerText, /SYNTHETIC/);
  const diff = diffAdif(parsedA, parsedB);
  assert.equal(diff.sections.onlyInA.length, 3);
  assert.equal(diff.sections.onlyInB.length, 2);
  assert.equal(diff.sections.duplicatesInA.length, 2);
  assert.equal(diff.sections.duplicatesInB.length, 2);
  assert.equal(diff.matchedKeyCount, 3);
});
