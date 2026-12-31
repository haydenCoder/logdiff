// Bounded ADIF (.adi) log parsing and QSO set differencing for amateur-radio
// log files. Deterministic text processing on user-supplied files; nothing
// here receives, transmits or validates any radio signal.
//
// Profile: printable ASCII only, one <eoh> header terminator, <eor>-separated
// records, field-length headers like <CALL:5>W1AW, at most 2000 records and
// 2 MiB per file. One invalid record rejects the whole file with its record
// number, like the bounded S1P and batch parsers in the other prototypes.
export const MAX_ADIF_BYTES = 2 * 1024 * 1024;
export const MAX_RECORDS = 2000;
export const MAX_FIELD_LENGTH = 4096;
export const MIN_KEY_YEAR = 1900;
export const MAX_KEY_YEAR = 2099;
export const SECTION_ORDER = ['onlyInA', 'onlyInB', 'duplicatesInA', 'duplicatesInB'];
export const SECTION_LABELS = {
  onlyInA: 'ONLY IN A',
  onlyInB: 'ONLY IN B',
  duplicatesInA: 'DUPLICATES IN A',
  duplicatesInB: 'DUPLICATES IN B'
};
export const SECTION_CSV_NAMES = {
  onlyInA: 'only_in_a',
  onlyInB: 'only_in_b',
  duplicatesInA: 'duplicates_in_a',
  duplicatesInB: 'duplicates_in_b'
};

export const DIFF_LIMITATIONS = [
  'Differences are keyed by callsign plus UTC QSO_DATE and TIME_ON only; records sharing a key are treated as the same QSO even when their band, mode or other fields differ, and field-level edits between matched records are not reported.',
  'Every record must carry CALL, QSO_DATE and TIME_ON to be keyed; a record without a complete key is rejected with its record number instead of being guessed.',
  'Parsing and differencing run locally on the supplied files; no file content is uploaded by this prototype.',
  'The bundled demo logs are synthetic, software-generated files labelled as demo data; they are not on-air contacts, contest results or reception records.',
  'This tool is not an on-air log, not a checker for contest or award credits, and not evidence that any radio transmission or reception occurred.'
];

function assertAscii(text) {
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code > 126 || (code < 32 && code !== 9 && code !== 10 && code !== 13)) {
      throw new TypeError('ADIF input must use permitted printable ASCII characters.');
    }
  }
}

function parseFields(chunk, label) {
  const fields = {};
  const repeatedFieldTags = [];
  let at = 0;
  while (at < chunk.length) {
    while (at < chunk.length && /\s/.test(chunk[at])) at += 1;
    if (at >= chunk.length) break;
    if (chunk[at] !== '<') {
      throw new TypeError(`${label}: ADIF record fields must start with a <tag> marker.`);
    }
    const close = chunk.indexOf('>', at + 1);
    if (close === -1) {
      throw new TypeError(`${label}: the field tag starting at character ${at + 1} is missing its closing >.`);
    }
    const tagBody = chunk.slice(at + 1, close);
    const colon = tagBody.indexOf(':');
    const tag = colon === -1 ? tagBody : tagBody.slice(0, colon);
    const lengthText = colon === -1 ? null : tagBody.slice(colon + 1);
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(tag)) {
      throw new TypeError(`${label}: "${tag || '<empty>'}" is not a supported ADIF field tag name.`);
    }
    let length = null;
    if (lengthText !== null) {
      if (!/^\d+$/.test(lengthText)) {
        throw new TypeError(`${label}: the ${tag} field length "${lengthText}" must be a nonnegative integer.`);
      }
      length = Number(lengthText);
      if (length > MAX_FIELD_LENGTH) {
        throw new RangeError(`${label}: the ${tag} field declares ${length} characters, beyond the bounded ${MAX_FIELD_LENGTH}-character field limit.`);
      }
    }
    let value = '';
    if (length !== null) {
      const start = close + 1;
      const end = start + length;
      if (end > chunk.length) {
        throw new TypeError(`${label}: the ${tag} field declares ${length} characters but only ${chunk.length - start} remain in the record.`);
      }
      value = chunk.slice(start, end);
      if (value.includes('<')) {
        throw new TypeError(`${label}: the ${tag} value contains a field marker; the declared length does not match the record layout.`);
      }
      at = end;
    } else {
      at = close + 1;
    }
    const upper = tag.toUpperCase();
    if (Object.hasOwn(fields, upper)) repeatedFieldTags.push(upper);
    else fields[upper] = value;
  }
  return {fields, repeatedFieldTags};
}

function requiredCallsign(value, label) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError(`${label}: a nonempty CALL field is required to key every QSO.`);
  }
  const call = value.trim().toUpperCase();
  if (!/^[A-Z0-9/\-.]+$/.test(call)) {
    throw new TypeError(`${label}: the CALL value "${call}" uses characters outside the bounded callsign set (letters, digits, /, - and .).`);
  }
  return call;
}

function requiredQsoDate(value, label) {
  if (typeof value !== 'string' || !/^\d{8}$/.test(value)) {
    throw new TypeError(`${label}: QSO_DATE must be exactly eight digits in YYYYMMDD form for UTC keying.`);
  }
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(4, 6));
  const day = Number(value.slice(6, 8));
  if (year < MIN_KEY_YEAR || year > MAX_KEY_YEAR) {
    throw new RangeError(`${label}: QSO_DATE year ${year} is outside the bounded keying range of ${MIN_KEY_YEAR}-${MAX_KEY_YEAR}.`);
  }
  const stamp = new Date(Date.UTC(year, month - 1, day));
  if (stamp.getUTCMonth() !== month - 1 || stamp.getUTCDate() !== day) {
    throw new TypeError(`${label}: QSO_DATE ${value} is not a real calendar date.`);
  }
  return value;
}

function requiredTimeOn(value, label) {
  if (typeof value !== 'string' || !/^\d{4}$/.test(value) && !/^\d{6}$/.test(value)) {
    throw new TypeError(`${label}: TIME_ON must be four digits (HHMM) or six digits (HHMMSS) of UTC time.`);
  }
  const six = value.length === 4 ? `${value}00` : value;
  const hours = Number(six.slice(0, 2));
  const minutes = Number(six.slice(2, 4));
  const seconds = Number(six.slice(4, 6));
  if (hours > 23 || minutes > 59 || seconds > 59) {
    throw new RangeError(`${label}: TIME_ON ${value} is not a valid UTC clock time.`);
  }
  return six;
}

function optionalExportText(value, name, label) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.trim();
  if (text.length > 24 || !/^[A-Za-z0-9/\-.]+$/.test(text)) {
    throw new TypeError(`${label}: the ${name} value "${text}" uses characters outside the bounded export set (letters, digits, /, - and .) or exceeds 24 characters.`);
  }
  return text;
}

function buildRecord(chunk, index) {
  const label = `Record ${index}`;
  const {fields, repeatedFieldTags} = parseFields(chunk, label);
  const call = requiredCallsign(fields.CALL, label);
  const qsoDate = requiredQsoDate(fields.QSO_DATE, label);
  const timeOn = requiredTimeOn(fields.TIME_ON, label);
  const band = optionalExportText(fields.BAND, 'BAND', label);
  const mode = optionalExportText(fields.MODE, 'MODE', label);
  return {
    index,
    fields,
    repeatedFieldTags,
    call,
    qsoDate,
    timeOn,
    band,
    mode,
    key: `${call}~${qsoDate}~${timeOn}`
  };
}

export function parseAdif(text, {maxBytes = MAX_ADIF_BYTES, maxRecords = MAX_RECORDS} = {}) {
  if (typeof text !== 'string') throw new TypeError('ADIF input must be text.');
  if (!Number.isInteger(maxBytes) || maxBytes < 1) throw new RangeError('maxBytes must be a positive integer.');
  if (!Number.isInteger(maxRecords) || maxRecords < 1) throw new RangeError('maxRecords must be a positive integer.');
  const byteLength = new TextEncoder().encode(text).length;
  if (byteLength > maxBytes) {
    throw new RangeError(`ADIF input is ${byteLength} bytes and exceeds the bounded ${maxBytes} byte file limit.`);
  }
  assertAscii(text);
  const eohMatch = text.match(/<EOH(?::\d+)?>/i);
  if (!eohMatch) {
    throw new TypeError('ADIF input is missing the <eoh> header terminator required by this bounded profile.');
  }
  const headerText = text.slice(0, eohMatch.index).trim();
  const body = text.slice(eohMatch.index + eohMatch[0].length);
  const chunks = body.split(/<EOR(?::\d+)?>/i);
  const trailing = chunks[chunks.length - 1].trim();
  if (trailing) {
    throw new TypeError('ADIF input has content after the final <eor> record terminator.');
  }
  const records = [];
  for (const chunk of chunks.slice(0, -1)) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    if (records.length >= maxRecords) {
      throw new RangeError(`ADIF input exceeds the bounded limit of ${maxRecords} QSO records per file.`);
    }
    records.push(buildRecord(trimmed, records.length + 1));
  }
  if (!records.length) {
    throw new TypeError('ADIF input contains no QSO records between <eoh> and <eor> markers.');
  }
  return {
    model: 'bounded adif log',
    headerText,
    recordCount: records.length,
    records,
    byteLength,
    maxBytes,
    maxRecords,
    limitations: [
      `Bounded ASCII ADIF profile: printable ASCII only, one <eoh> terminator, at most ${maxRecords} records and ${maxBytes} bytes; repeated field tags keep the first occurrence.`,
      'Records are processed locally; no file content is uploaded and no radio activity is implied by any parsed record.'
    ]
  };
}

function groupByKey(parsed) {
  const groups = new Map();
  for (const record of parsed.records) {
    if (!groups.has(record.key)) groups.set(record.key, []);
    groups.get(record.key).push(record);
  }
  return groups;
}

function summarizeSide(name, groups) {
  let duplicateKeyCount = 0;
  let duplicateRecordCount = 0;
  for (const records of groups.values()) {
    if (records.length > 1) {
      duplicateKeyCount += 1;
      duplicateRecordCount += records.length;
    }
  }
  return {
    name,
    recordCount: Array.from(groups.values()).reduce((sum, records) => sum + records.length, 0),
    distinctKeyCount: groups.size,
    duplicateKeyCount,
    duplicateRecordCount
  };
}

function buildSectionRows(section, groups, otherGroups) {
  const rows = [];
  const sortedKeys = Array.from(groups.keys()).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const key of sortedKeys) {
    const records = groups.get(key);
    const duplicated = records.length > 1;
    const matched = otherGroups.has(key);
    if (duplicated) {
      // Duplicated keys are listed in full, with every occurrence, so the
      // duplicate sections account for each repeated record exactly once.
      if (section !== 'duplicatesInA' && section !== 'duplicatesInB') continue;
    } else if (!matched) {
      if (section !== 'onlyInA' && section !== 'onlyInB') continue;
    } else {
      continue;
    }
    for (const [position, record] of records.entries()) {
      rows.push({
        section,
        sectionLabel: SECTION_LABELS[section],
        callsign: record.call,
        qsoDate: record.qsoDate,
        timeOn: record.timeOn,
        band: record.band,
        mode: record.mode,
        recordNumber: record.index,
        occurrence: position + 1,
        occurrenceCount: records.length,
        key
      });
    }
  }
  return rows;
}

export function diffAdif(parsedA, parsedB, {nameA = 'file A', nameB = 'file B'} = {}) {
  if (parsedA?.model !== 'bounded adif log' || !Array.isArray(parsedA.records)) {
    throw new TypeError('A bounded parsed ADIF log is required for file A.');
  }
  if (parsedB?.model !== 'bounded adif log' || !Array.isArray(parsedB.records)) {
    throw new TypeError('A bounded parsed ADIF log is required for file B.');
  }
  const groupsA = groupByKey(parsedA);
  const groupsB = groupByKey(parsedB);
  let matchedKeyCount = 0;
  for (const key of groupsA.keys()) if (groupsB.has(key)) matchedKeyCount += 1;
  const sections = {
    onlyInA: buildSectionRows('onlyInA', groupsA, groupsB),
    onlyInB: buildSectionRows('onlyInB', groupsB, groupsA),
    duplicatesInA: buildSectionRows('duplicatesInA', groupsA, groupsB),
    duplicatesInB: buildSectionRows('duplicatesInB', groupsB, groupsA)
  };
  return {
    model: 'bounded adif set difference',
    schema: 'logdiff.difference.1',
    fileA: summarizeSide(nameA, groupsA),
    fileB: summarizeSide(nameB, groupsB),
    matchedKeyCount,
    sections,
    sectionOrder: [...SECTION_ORDER],
    sectionLabels: {...SECTION_LABELS},
    ordering: 'Sections render in the fixed order ONLY IN A, ONLY IN B, DUPLICATES IN A, DUPLICATES IN B; rows within a section sort by callsign, UTC date and UTC time key, then by source record number.',
    limitations: [...DIFF_LIMITATIONS],
    requiresMeasurementValidation: true
  };
}

function assertCsvSafe(value, column) {
  if (/[",\r\n]/.test(value)) {
    throw new RangeError(`CSV export column ${column} must stay comma-free, quote-free plain text for deterministic output.`);
  }
  return value;
}

export function serializeDiffCsv(diff) {
  if (diff?.model !== 'bounded adif set difference' || !diff.sections) {
    throw new TypeError('A bounded computed ADIF set difference is required for CSV export.');
  }
  const header = 'section,callsign,qso_date_utc,time_on_utc,band,mode,record_number,occurrence,occurrence_count,dedup_key';
  const lines = [header];
  for (const section of SECTION_ORDER) {
    for (const row of diff.sections[section]) {
      const cells = [
        SECTION_CSV_NAMES[section],
        assertCsvSafe(row.callsign, 'callsign'),
        assertCsvSafe(row.qsoDate, 'qso_date_utc'),
        assertCsvSafe(row.timeOn, 'time_on_utc'),
        assertCsvSafe(row.band ?? '', 'band'),
        assertCsvSafe(row.mode ?? '', 'mode'),
        String(row.recordNumber),
        String(row.occurrence),
        String(row.occurrenceCount),
        assertCsvSafe(row.key, 'dedup_key')
      ];
      lines.push(cells.join(','));
    }
  }
  return lines.join('\n') + '\n';
}

export function serializeDiffJson(diff, meta = {}) {
  if (diff?.model !== 'bounded adif set difference' || !diff.sections) {
    throw new TypeError('A bounded computed ADIF set difference is required for JSON export.');
  }
  return JSON.stringify({
    schema: diff.schema,
    model: diff.model,
    fileA: diff.fileA,
    fileB: diff.fileB,
    matchedKeyCount: diff.matchedKeyCount,
    sections: diff.sections,
    sectionOrder: diff.sectionOrder,
    ordering: diff.ordering,
    limitations: diff.limitations,
    requiresMeasurementValidation: true,
    notOnAirEvidence: true,
    ...meta
  }, null, 2) + '\n';
}


export function changedFieldsForMatchedKeys(parsedA, parsedB) {
  if (parsedA?.model !== 'bounded adif log' || !Array.isArray(parsedA.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required for file A' };
  }
  if (parsedB?.model !== 'bounded adif log' || !Array.isArray(parsedB.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required for file B' };
  }
  const groupsA = groupByKey(parsedA);
  const groupsB = groupByKey(parsedB);
  const changedRecords = [];
  let matchedKeys = 0;
  const sortedKeys = Array.from(groupsA.keys()).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const key of sortedKeys) {
    if (!groupsB.has(key)) continue;
    matchedKeys += 1;
    const recA = groupsA.get(key)[0];
    const recB = groupsB.get(key)[0];
    const fields = [];
    const tags = Array.from(new Set([...Object.keys(recA.fields), ...Object.keys(recB.fields)])).sort();
    for (const tag of tags) {
      const inA = recA.fields[tag] !== undefined ? recA.fields[tag] : '';
      const inB = recB.fields[tag] !== undefined ? recB.fields[tag] : '';
      if (inA !== inB) {
        fields.push({ field: tag.toLowerCase(), inA, inB });
      }
    }
    if (fields.length) changedRecords.push({ key, fields });
  }
  return { ok: true, matchedKeys, changedRecords, scope: 'matched keys only; single-occurrence keys compare their first records; keys present in one file are out of scope' };
}

export function serializeChangedFieldsCsv(result) {
  if (!result?.ok) throw new TypeError('a changed-fields result is required.');
  const header = 'qso_key,field,in_file_a,in_file_b';
  const lines = [header];
  for (const rec of result.changedRecords) {
    for (const f of rec.fields) {
      for (const value of [rec.key, f.field, f.inA, f.inB]) assertCsvSafe(value, 'changed fields');
      lines.push([rec.key, f.field, f.inA, f.inB].join(','));
    }
  }
  return lines.join('\n') + '\n';
}


export function bandModeSummary(parsed) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  const groups = new Map();
  for (const record of parsed.records) {
    const band = record.band || '';
    const mode = record.mode || '';
    const key = band + '\u0000' + mode;
    if (!groups.has(key)) groups.set(key, { band, mode, count: 0 });
    groups.get(key).count += 1;
  }
  const rows = Array.from(groups.values()).sort((a, b) =>
    a.band.localeCompare(b.band) || a.mode.localeCompare(b.mode));
  return { ok: true, rows, totalRecords: parsed.records.length,
           scope: 'entered parsed records only; a missing band or mode is a blank row, never dropped' };
}

export function serializeSummaryCsv(result) {
  if (!result?.ok) throw new TypeError('a band/mode summary result is required.');
  const header = 'band,mode,count';
  const lines = [header];
  for (const row of result.rows) {
    for (const value of [row.band, row.mode, String(row.count)]) assertCsvSafe(value, 'summary');
    lines.push([row.band, row.mode, row.count].join(','));
  }
  return lines.join('\n') + '\n';
}


export function serializeChangedFieldsJson(result, meta = {}) {
  if (!result?.ok) return { ok: false, reason: 'a changed-fields result is required.' };
  return {
    ok: true,
    json: {
      schema: 'logdiff.changed-fields.2',
      page: typeof meta.page === 'string' ? meta.page : 'logdiff-app',
      matchedKeys: result.matchedKeys,
      changedRecords: result.changedRecords,
      scope: result.scope,
      limitations: [
        'Field-level comparison of the two accepted parsed logs.',
        'Not contact verification, on-air evidence or award credit.',
        'A field present in one file and absent in the other is a change (value versus empty).'
      ]
    }
  };
}

export function serializeSummaryJson(result, meta = {}) {
  if (!result?.ok) return { ok: false, reason: 'a band/mode summary result is required.' };
  return {
    ok: true,
    json: {
      schema: 'logdiff.band-mode-summary.2',
      page: typeof meta.page === 'string' ? meta.page : 'logdiff-app',
      totalRecords: result.totalRecords,
      rows: result.rows,
      scope: result.scope,
      limitations: [
        'Deterministic band/mode histogram of the accepted parsed log.',
        'Not contact verification, on-air evidence or award credit.',
        'A missing band or mode is a blank row, never dropped.'
      ]
    }
  };
}


export function bandModeSummaryForRange(parsed, {startDate = '', endDate = ''} = {}) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  const validate = (v, name) => {
    if (v === '') return null;
    if (typeof v !== 'string' || !/^\d{8}$/.test(v)) return name + ' must be YYYYMMDD or empty.';
    const y = Number(v.slice(0, 4)), m = Number(v.slice(4, 6)), d = Number(v.slice(6, 8));
    if (y < 1900 || y > 2099 || m < 1 || m > 12 || d < 1 || d > 31) return name + ' is not a real calendar date.';
    return null;
  };
  const errS = validate(startDate, 'startDate');
  if (errS) return { ok: false, reason: errS };
  const errE = validate(endDate, 'endDate');
  if (errE) return { ok: false, reason: errE };
  if (startDate && endDate && startDate > endDate) {
    return { ok: false, reason: 'startDate must not be after endDate.' };
  }
  const included = [];
  let excluded = 0;
  for (const record of parsed.records) {
    const date = record.qsoDate;
    if ((startDate && date < startDate) || (endDate && date > endDate)) {
      excluded += 1;
      continue;
    }
    included.push(record);
  }
  const groups = new Map();
  for (const record of included) {
    const band = record.band || '';
    const mode = record.mode || '';
    const key = band + '\u0000' + mode;
    if (!groups.has(key)) groups.set(key, { band, mode, count: 0 });
    groups.get(key).count += 1;
  }
  const rows = Array.from(groups.values()).sort((a, b) =>
    a.band.localeCompare(b.band) || a.mode.localeCompare(b.mode));
  return { ok: true, rows, includedRecords: included.length, excludedRecords: excluded,
           startDate, endDate,
           scope: 'inclusive QSO_DATE bounds on the entered parsed records; missing band/mode is a blank row' };
}


export function duplicatePairs(parsed, {distinctOnly = false} = {}) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  const groups = new Map();
  for (const record of parsed.records) {
    if (!groups.has(record.key)) groups.set(record.key, []);
    groups.get(record.key).push(record.index);
  }
  const pairs = [];
  let duplicateKeys = 0;
  const sortedKeys = Array.from(groups.keys()).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const key of sortedKeys) {
    const indexes = groups.get(key);
    if (indexes.length < 2) continue;
    duplicateKeys += 1;
    if (distinctOnly) continue;
    for (let i = 0; i < indexes.length; i += 1) {
      for (let j = i + 1; j < indexes.length; j += 1) {
        pairs.push({ key, recordA: indexes[i], recordB: indexes[j] });
      }
    }
  }
  return { ok: true, pairs, duplicateKeys,
           scope: 'duplicate detection by exact callsign/date/time key on the entered parsed records' };
}

export function serializeDuplicatePairsCsv(result) {
  if (!result?.ok) throw new TypeError('a duplicate-pairs result is required.');
  const header = 'qso_key,record_a,record_b';
  const lines = [header];
  for (const p of result.pairs) {
    for (const v of [p.key, String(p.recordA), String(p.recordB)]) assertCsvSafe(v, 'duplicates');
    lines.push([p.key, p.recordA, p.recordB].join(','));
  }
  return lines.join('\n') + '\n';
}


export function bandModeCrossCompare(parsedA, parsedB) {
  if (parsedA?.model !== 'bounded adif log' || !Array.isArray(parsedA.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required for file A.' };
  }
  if (parsedB?.model !== 'bounded adif log' || !Array.isArray(parsedB.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required for file B.' };
  }
  const pairsOf = parsed => {
    const set = new Map();
    for (const record of parsed.records) {
      const key = (record.band || '') + '\u0000' + (record.mode || '');
      set.set(key, { band: record.band || '', mode: record.mode || '' });
    }
    return set;
  };
  const setA = pairsOf(parsedA);
  const setB = pairsOf(parsedB);
  const rows = [];
  for (const [key, pair] of setA) {
    rows.push({ scope: setB.has(key) ? 'both' : 'onlyA', ...pair });
  }
  for (const [key, pair] of setB) {
    if (!setA.has(key)) rows.push({ scope: 'onlyB', ...pair });
  }
  rows.sort((a, b) => a.scope.localeCompare(b.scope) || a.band.localeCompare(b.band) || a.mode.localeCompare(b.mode));
  return { ok: true, rows,
           scope: 'band/mode pairs across the two accepted parsed logs; missing band/mode compares as a blank pair' };
}


export function changeFrequency(changedResult) {
  if (!changedResult?.ok) return { ok: false, reason: 'a changed-fields result is required.' };
  const counts = new Map();
  for (const rec of changedResult.changedRecords) {
    for (const f of rec.fields) {
      counts.set(f.field, (counts.get(f.field) || 0) + 1);
    }
  }
  const rows = Array.from(counts.entries())
    .map(([field, count]) => ({ field, count }))
    .sort((a, b) => b.count - a.count || a.field.localeCompare(b.field));
  return { ok: true, rows,
           scope: 'changed-field frequency across the matched keys of the accepted logs' };
}


export function callsignFrequency(parsed, {limit = 0} = {}) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  const counts = new Map();
  for (const record of parsed.records) {
    counts.set(record.call, (counts.get(record.call) || 0) + 1);
  }
  let rows = Array.from(counts.entries())
    .map(([call, count]) => ({ call, count }))
    .sort((a, b) => b.count - a.count || a.call.localeCompare(b.call));
  if (Number.isInteger(limit) && limit > 0) rows = rows.slice(0, limit);
  return { ok: true, rows, totalRecords: parsed.records.length,
           distinctCalls: counts.size,
           scope: 'callsign frequency over the entered parsed records; keys are the parsed CALL values' };
}


export function serializeAdif(parsed, {programId = 'logdiff', dedupe = false} = {}) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  const program = typeof programId === 'string' && programId.trim() ? programId.trim().slice(0, 40) : 'logdiff';
  const lines = [
    'Logdiff synthetic re-export of the accepted parsed log; not an original capture.',
    `<ADIF_VER:5>3.1.4<PROGRAMID:${program.length}>${program}<EOH>`
  ];
  const LEADING = ['CALL', 'QSO_DATE', 'TIME_ON'];
  const seenKeys = new Set();
  let duplicatesRemoved = 0;
  const records = dedupe
    ? parsed.records.filter(r => {
        if (seenKeys.has(r.key)) { duplicatesRemoved += 1; return false; }
        seenKeys.add(r.key);
        return true;
      })
    : parsed.records;
  for (const record of records) {
    const fields = Object.entries(record.fields)
      .sort((a, b) => {
        const ai = LEADING.indexOf(a[0]);
        const bi = LEADING.indexOf(b[0]);
        if (ai !== -1 || bi !== -1) {
          return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
        }
        return a[0].localeCompare(b[0]);
      });
    const parts = fields.map(([tag, value]) => `<${tag}:${value.length}>${value}`);
    lines.push(parts.join('') + '<EOR>');
  }
  return { ok: true, text: lines.join('\n') + '\n', recordCount: records.length,
           duplicatesRemoved,
           scope: 'bounded deterministic re-serialization of the accepted parsed log' };
}


export function logDateRange(parsed, {filterDate = ''} = {}) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  if (filterDate && !/^\d{8}$/.test(filterDate)) {
    return { ok: false, reason: 'filterDate must be YYYYMMDD or empty.' };
  }
  const records = filterDate
    ? parsed.records.filter(r => r.qsoDate === filterDate)
    : parsed.records;
  if (!records.length) {
    return { ok: false, reason: 'no records' + (filterDate ? ' on ' + filterDate : '') + ' in the log.' };
  }
  const dates = records.map(r => r.qsoDate).sort();
  const minDate = dates[0];
  const maxDate = dates[dates.length - 1];
  const toUtc = v => Date.UTC(Number(v.slice(0, 4)), Number(v.slice(4, 6)) - 1, Number(v.slice(6, 8)));
  const spanDays = Math.round((toUtc(maxDate) - toUtc(minDate)) / 86400000);
  return { ok: true, minDate, maxDate, spanDays, recordCount: records.length,
           scope: 'min/max of the QSO_DATE values in the accepted parsed records' };
}


export function bandDateRanges(parsed) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  const groups = new Map();
  for (const record of parsed.records) {
    const band = record.band || '';
    if (!groups.has(band)) groups.set(band, []);
    groups.get(band).push(record.qsoDate);
  }
  const rows = [];
  for (const [band, dates] of groups) {
    const sorted = [...dates].sort();
    rows.push({ band, firstDate: sorted[0], lastDate: sorted[sorted.length - 1], count: dates.length });
  }
  rows.sort((a, b) => a.band.localeCompare(b.band));
  return { ok: true, rows,
           scope: 'first/last QSO_DATE per band over the accepted parsed records; blank band is a real row' };
}


export function modeDateRanges(parsed) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  const groups = new Map();
  for (const record of parsed.records) {
    const mode = record.mode || '';
    if (!groups.has(mode)) groups.set(mode, []);
    groups.get(mode).push(record.qsoDate);
  }
  const rows = [];
  for (const [mode, dates] of groups) {
    const sorted = [...dates].sort();
    rows.push({ mode, firstDate: sorted[0], lastDate: sorted[sorted.length - 1], count: dates.length });
  }
  rows.sort((a, b) => a.mode.localeCompare(b.mode));
  return { ok: true, rows,
           scope: 'first/last QSO_DATE per mode over the accepted parsed records; blank mode is a real row' };
}


export function fieldLengthSummary(parsed) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  const lengths = new Map();
  for (const record of parsed.records) {
    for (const [tag, value] of Object.entries(record.fields)) {
      if (!lengths.has(tag)) lengths.set(tag, []);
      lengths.get(tag).push(value.length);
    }
  }
  const rows = [];
  for (const [field, lens] of lengths) {
    const min = Math.min(...lens);
    const max = Math.max(...lens);
    const mean = lens.reduce((s, n) => s + n, 0) / lens.length;
    rows.push({ field, count: lens.length, min, max, mean: Number(mean.toFixed(3)) });
  }
  rows.sort((a, b) => a.field.localeCompare(b.field));
  return { ok: true, rows,
           scope: 'per-field value-length statistics over the accepted parsed records' };
}


export function timeGapSummary(parsed) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  if (parsed.records.length < 2) {
    return { ok: true, largestGapMinutes: 0, recordCount: parsed.records.length,
             scope: 'time gaps need at least two records' };
  }
  const sorted = [...parsed.records].sort((a, b) =>
    a.qsoDate === b.qsoDate
      ? a.timeOn.localeCompare(b.timeOn)
      : a.qsoDate.localeCompare(b.qsoDate));
  const toMin = r => {
    const day = Date.UTC(Number(r.qsoDate.slice(0, 4)), Number(r.qsoDate.slice(4, 6)) - 1, Number(r.qsoDate.slice(6, 8)));
    const t = r.timeOn;
    const minutes = Number(t.slice(0, 2)) * 60 + Number(t.slice(2, 4)) * 0 + Number(t.slice(4, 6)) / 60;
    return day / 60000 + Number(t.slice(0, 2)) * 60 + Number(t.slice(2, 4)) + Number(t.slice(4, 6)) / 60;
  };
  let largest = 0, gapStartRecord = 0, gapEndRecord = 0;
  for (let i = 1; i < sorted.length; i += 1) {
    const gap = toMin(sorted[i]) - toMin(sorted[i - 1]);
    if (gap > largest) {
      largest = gap;
      gapStartRecord = sorted[i - 1].index;
      gapEndRecord = sorted[i].index;
    }
  }
  return { ok: true, largestGapMinutes: Number(largest.toFixed(3)),
           gapStartRecord, gapEndRecord, recordCount: parsed.records.length,
           scope: 'consecutive-contact gaps in UTC over the sorted accepted records' };
}


export function dailyHistogram(parsed) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  const counts = new Map();
  for (const record of parsed.records) {
    counts.set(record.qsoDate, (counts.get(record.qsoDate) || 0) + 1);
  }
  const rows = Array.from(counts.entries())
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { ok: true, rows, totalRecords: parsed.records.length, activeDays: rows.length,
           scope: 'contacts per UTC date over the accepted parsed records' };
}


export function callsignPrefixClusters(parsed, {prefixLength = 2} = {}) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  if (!Number.isInteger(prefixLength) || prefixLength < 1 || prefixLength > 6) {
    return { ok: false, reason: 'prefixLength must be an integer between 1 and 6.' };
  }
  const groups = new Map();
  for (const record of parsed.records) {
    const prefix = record.call.toUpperCase().slice(0, prefixLength);
    if (!groups.has(prefix)) groups.set(prefix, { prefix, count: 0, calls: new Set() });
    groups.get(prefix).count += 1;
    groups.get(prefix).calls.add(record.call);
  }
  const rows = Array.from(groups.values()).map(g => ({ ...g, calls: [...g.calls].sort() }));
  rows.sort((a, b) => b.count - a.count || a.prefix.localeCompare(b.prefix));
  return { ok: true, clusters: rows,
           scope: 'callsigns clustered by their leading prefix characters, case-insensitive' };
}


export function serializeBandCountsCsv(rows) {
  if (!Array.isArray(rows)) throw new TypeError('band rows are required.');
  const header = 'band,count,first_date,last_date';
  const lines = [header];
  for (const row of rows) {
    for (const v of [row.band, String(row.count), row.firstDate, row.lastDate]) {
      assertCsvSafe(v, 'band counts');
    }
    lines.push([row.band, row.count, row.firstDate, row.lastDate].join(','));
  }
  return lines.join('\n') + '\n';
}


export function serializeModeCountsCsv(rows) {
  if (!Array.isArray(rows)) throw new TypeError('mode rows are required.');
  const header = 'mode,count,first_date,last_date';
  const lines = [header];
  for (const row of rows) {
    for (const v of [row.mode, String(row.count), row.firstDate, row.lastDate]) {
      assertCsvSafe(v, 'mode counts');
    }
    lines.push([row.mode, row.count, row.firstDate, row.lastDate].join(','));
  }
  return lines.join('\n') + '\n';
}


export function serializeBandModeCsv(rows) {
  if (!Array.isArray(rows)) throw new TypeError('band/mode rows are required.');
  const header = 'band,mode,count';
  const lines = [header];
  for (const row of rows) {
    for (const v of [row.band, row.mode, String(row.count)]) assertCsvSafe(v, 'band/mode');
    lines.push([row.band, row.mode, row.count].join(','));
  }
  return lines.join('\n') + '\n';
}


export function serializeCrossCompareCsv(rows) {
  if (!Array.isArray(rows)) throw new TypeError('cross-compare rows are required.');
  const header = 'scope,band,mode';
  const lines = [header];
  for (const row of rows) {
    for (const v of [row.scope, row.band, row.mode]) assertCsvSafe(v, 'cross compare');
    lines.push([row.scope, row.band, row.mode].join(','));
  }
  return lines.join('\n') + '\n';
}


export function serializeDuplicateKeysCsv(result) {
  if (!result?.ok) throw new TypeError('a duplicate-pairs result is required.');
  const counts = new Map();
  for (const p of result.pairs) {
    counts.set(p.key, (counts.get(p.key) || 0) + 1);
  }
  // occurrence count per key: n records produce n*(n-1)/2 pairs
  const header = 'qso_key,occurrences';
  const lines = [header];
  const keys = Array.from(counts.keys()).sort();
  for (const key of keys) {
    const pairCount = counts.get(key);
    const n = Math.round((1 + Math.sqrt(1 + 8 * pairCount)) / 2);
    lines.push(key + ',' + n);
  }
  return lines.join('\n') + '\n';
}


export function mergePreview(parsedA, parsedB) {
  if (parsedA?.model !== 'bounded adif log' || !Array.isArray(parsedA.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required for file A.' };
  }
  if (parsedB?.model !== 'bounded adif log' || !Array.isArray(parsedB.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required for file B.' };
  }
  const seen = new Set();
  const mergedKeys = [];
  let takenFromA = 0, takenFromB = 0, duplicatesSkipped = 0;
  for (const record of parsedA.records) {
    if (seen.has(record.key)) { duplicatesSkipped += 1; continue; }
    seen.add(record.key);
    mergedKeys.push(record.key);
    takenFromA += 1;
  }
  for (const record of parsedB.records) {
    if (seen.has(record.key)) { duplicatesSkipped += 1; continue; }
    seen.add(record.key);
    mergedKeys.push(record.key);
    takenFromB += 1;
  }
  return { ok: true, totalRecords: mergedKeys.length, takenFromA, takenFromB,
           duplicatesSkipped, mergedKeys,
           scope: 'merge preview by exact key; the first occurrence of a key wins and later copies are skipped and counted' };
}


export function countBetweenDates(parsed, {startDate, endDate} = {}) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  const valid = v => /^\d{8}$/.test(v || '');
  if (!valid(startDate) || !valid(endDate)) {
    return { ok: false, reason: 'startDate and endDate must be YYYYMMDD strings.' };
  }
  if (startDate >= endDate) {
    return { ok: false, reason: 'startDate must be strictly before endDate.' };
  }
  const count = parsed.records.filter(r => r.qsoDate > startDate && r.qsoDate < endDate).length;
  return { ok: true, count, startDate, endDate,
           scope: 'records strictly between the two QSO_DATE bounds (exclusive of both)' };
}


export function serializeAdifRange(parsed, {startIndex, endIndex, programId = 'logdiff'} = {}) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) ||
      startIndex < 1 || endIndex > parsed.records.length || startIndex > endIndex) {
    return { ok: false, reason: 'startIndex/endIndex must be a valid 1-based record range.' };
  }
  const subset = { model: 'bounded adif log', records: parsed.records.slice(startIndex - 1, endIndex) };
  return serializeAdif(subset, {programId});
}


export function serializeAdifByBand(parsed, band, {programId = 'logdiff'} = {}) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  if (typeof band !== 'string' || !band.trim()) {
    return { ok: false, reason: 'band must be a non-empty string.' };
  }
  const target = band.trim().toUpperCase();
  const kept = parsed.records.filter(r => (r.band || '').toUpperCase() === target);
  const subset = { model: 'bounded adif log', records: kept };
  const out = serializeAdif(subset, {programId});
  return { ...out, excludedCount: parsed.records.length - kept.length,
           scope: 'band-filtered re-export of the accepted parsed log (case-insensitive match)' };
}


export function serializeAdifByMode(parsed, mode, {programId = 'logdiff'} = {}) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  if (typeof mode !== 'string' || !mode.trim()) {
    return { ok: false, reason: 'mode must be a non-empty string.' };
  }
  const target = mode.trim().toUpperCase();
  const kept = parsed.records.filter(r => (r.mode || '').toUpperCase() === target);
  const subset = { model: 'bounded adif log', records: kept };
  const out = serializeAdif(subset, {programId});
  return { ...out, excludedCount: parsed.records.length - kept.length,
           scope: 'mode-filtered re-export of the accepted parsed log (case-insensitive match)' };
}


export function serializePrefixClustersCsv(clusters) {
  if (!Array.isArray(clusters)) throw new TypeError('prefix clusters are required.');
  const header = 'prefix,count,calls';
  const lines = [header];
  for (const c of clusters) {
    for (const v of [c.prefix, String(c.count), c.calls.join(';')]) assertCsvSafe(v, 'prefix clusters');
    lines.push([c.prefix, c.count, c.calls.join(';')].join(','));
  }
  return lines.join('\n') + '\n';
}


export function hourlyHistogram(parsed) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  const counts = new Map();
  for (const record of parsed.records) {
    if (!/^\d{6}$/.test(record.timeOn)) {
      return { ok: false, reason: 'record ' + record.index + ' has a malformed TIME_ON.' };
    }
    const hour = Number(record.timeOn.slice(0, 2));
    counts.set(hour, (counts.get(hour) || 0) + 1);
  }
  const rows = Array.from(counts.entries())
    .map(([hour, count]) => ({ hour, count }))
    .sort((a, b) => a.hour - b.hour);
  return { ok: true, rows, totalRecords: parsed.records.length,
           scope: 'contacts per UTC hour over the accepted parsed records' };
}


export function recordsInTimeWindow(parsed, {utcDate, startHHMM, endHHMM} = {}) {
  if (parsed?.model !== 'bounded adif log' || !Array.isArray(parsed.records)) {
    return { ok: false, reason: 'a bounded parsed ADIF log is required.' };
  }
  if (!/^\d{8}$/.test(utcDate || '')) {
    return { ok: false, reason: 'utcDate must be YYYYMMDD.' };
  }
  const validHHMM = v => /^([01]\d|2[0-3])[0-5]\d$/.test(v || '');
  if (!validHHMM(startHHMM) || !validHHMM(endHHMM)) {
    return { ok: false, reason: 'startHHMM and endHHMM must be HHMM between 0000 and 2359.' };
  }
  if (startHHMM > endHHMM) {
    return { ok: false, reason: 'startHHMM must not exceed endHHMM.' };
  }
  const kept = parsed.records.filter(r =>
    r.qsoDate === utcDate && r.timeOn.slice(0, 4) >= startHHMM && r.timeOn.slice(0, 4) <= endHHMM);
  return { ok: true, records: kept,
           scope: 'records on the entered date whose TIME_ON falls inside the inclusive HHMM window' };
}


export function serializePrefixClustersJson(clusters, {prefixLength = 2} = {}) {
  if (!Array.isArray(clusters)) return { ok: false, reason: 'prefix clusters are required.' };
  return {
    ok: true,
    json: {
      schema: 'logdiff.prefix-clusters.1',
      prefixLength,
      clusters,
      limitations: [
        'Callsigns clustered by leading prefix characters over the accepted parsed records.',
        'Not contact verification, on-air evidence or award credit.'
      ]
    }
  };
}


export function serializeHourlyCsv(rows) {
  if (!Array.isArray(rows)) throw new TypeError('hourly rows are required.');
  const header = 'hour,count';
  const lines = rows.map(r => [String(r.hour).padStart(2, '0'), String(r.count)].join(','));
  return header + '\n' + lines.join('\n') + (lines.length ? '\n' : '');
}


export function serializeDailyCsv(rows) {
  if (!Array.isArray(rows)) throw new TypeError('daily rows are required.');
  const header = 'date,count';
  const lines = rows.map(r => [r.date, String(r.count)].join(','));
  return header + '\n' + lines.join('\n') + (lines.length ? '\n' : '');
}


export function serializeBandModeMatrixCsv(rows) {
  if (!Array.isArray(rows)) throw new TypeError('band/mode rows are required.');
  const bands = [...new Set(rows.map(r => r.band))].sort();
  const modes = [...new Set(rows.map(r => r.mode))].sort();
  const lookup = new Map(rows.map(r => [r.band + '\u0000' + r.mode, r.count]));
  const header = ['band', ...modes].join(',');
  const lines = bands.map(band => [
    band,
    ...modes.map(mode => String(lookup.get(band + '\u0000' + mode) || 0))
  ].join(','));
  return [header, ...lines].join('\n') + '\n';
}


export function serializeModeCountsJson(rows) {
  if (!Array.isArray(rows)) return { ok: false, reason: 'mode rows are required.' };
  return {
    ok: true,
    json: {
      schema: 'logdiff.mode-counts.1',
      rows,
      limitations: [
        'First/last QSO_DATE per mode over the accepted parsed records.',
        'Not contact verification, on-air evidence or award credit.'
      ]
    }
  };
}


export function serializeHourlyJson(rows) {
  if (!Array.isArray(rows)) return { ok: false, reason: 'hourly rows are required.' };
  return {
    ok: true,
    json: {
      schema: 'logdiff.hourly.1',
      rows,
      limitations: [
        'Contacts per UTC hour over the accepted parsed records.',
        'Not contact verification, on-air evidence or award credit.'
      ]
    }
  };
}
