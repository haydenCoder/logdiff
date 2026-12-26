// Ordinary-HTML rendering of the bounded set-difference report. Every value
// comes from the computed diff model; nothing here contacts a radio, a log
// server or any tracker of on-air activity.
import {SECTION_ORDER, SECTION_LABELS} from '../001-core/adif.mjs';

export const DIFFER_TABLE_COLUMNS = ['Callsign', 'QSO date (UTC)', 'Time on (UTC)', 'Band', 'Mode', 'Record', 'Occurrence'];

export function renderDifferSummary(doc, diff) {
  if (diff?.model !== 'bounded adif set difference' || !diff.sections) {
    throw new TypeError('A bounded computed ADIF set difference is required for the summary panel.');
  }
  const root = doc.getElementById('differ-summary');
  root.replaceChildren();
  for (const [name, value] of [
    ['File A records', `${diff.fileA.recordCount} (${diff.fileA.distinctKeyCount} distinct keys)`],
    ['File B records', `${diff.fileB.recordCount} (${diff.fileB.distinctKeyCount} distinct keys)`],
    ['Matched keys, not listed as rows', String(diff.matchedKeyCount)],
    ['ONLY IN A rows', String(diff.sections.onlyInA.length)],
    ['ONLY IN B rows', String(diff.sections.onlyInB.length)],
    ['DUPLICATES IN A / DUPLICATES IN B rows', `${diff.sections.duplicatesInA.length} / ${diff.sections.duplicatesInB.length}`]
  ]) {
    const group = doc.createElement('div');
    group.className = 'measurement';
    const dt = doc.createElement('dt');
    dt.textContent = name;
    const dd = doc.createElement('dd');
    dd.textContent = value;
    group.appendChild(dt);
    group.appendChild(dd);
    root.appendChild(group);
  }
}

export function renderDifferTable(doc, diff) {
  if (diff?.model !== 'bounded adif set difference' || !diff.sections) {
    throw new TypeError('A bounded computed ADIF set difference is required for the differ table.');
  }
  const table = doc.getElementById('differ-table');
  const caption = doc.createElement('caption');
  caption.textContent = 'QSO records by difference section, keyed by callsign plus UTC date and time';
  const head = doc.createElement('tr');
  for (const label of DIFFER_TABLE_COLUMNS) {
    const th = doc.createElement('th');
    th.textContent = label;
    head.appendChild(th);
  }
  table.replaceChildren(caption, head);
  for (const section of SECTION_ORDER) {
    const rows = diff.sections[section];
    if (!Array.isArray(rows)) {
      throw new TypeError(`The computed difference is missing its ${SECTION_LABELS[section]} section rows.`);
    }
    const sectionRow = doc.createElement('tr');
    sectionRow.className = 'section-row';
    const sectionHead = doc.createElement('th');
    sectionHead.setAttribute('colspan', String(DIFFER_TABLE_COLUMNS.length));
    sectionHead.setAttribute('data-section', section);
    sectionHead.textContent = `${SECTION_LABELS[section]} (${rows.length})`;
    sectionRow.appendChild(sectionHead);
    table.appendChild(sectionRow);
    for (const row of rows) {
      const tr = doc.createElement('tr');
      const cells = [
        [row.callsign, 'Callsign'],
        [row.qsoDate, 'QSO date (UTC)'],
        [row.timeOn, 'Time on (UTC)'],
        [row.band ?? '-', 'Band'],
        [row.mode ?? '-', 'Mode'],
        [String(row.recordNumber), 'Record'],
        [row.occurrenceCount > 1 ? `${row.occurrence} of ${row.occurrenceCount}` : '-', 'Occurrence']
      ];
      for (const [value, label] of cells) {
        const td = doc.createElement('td');
        td.textContent = value;
        td.dataset.label = label;
        tr.appendChild(td);
      }
      table.appendChild(tr);
    }
  }
  const note = doc.getElementById('differ-note');
  note.textContent = `${diff.ordering} Matched keys are counted in the summary but never listed as rows. Differences are callsign-plus-UTC-key comparisons of the supplied files, not an on-air log check and not contest-credit evidence.`;
  doc.getElementById('differ-panel').hidden = false;
  doc.getElementById('export-csv').disabled = false;
  doc.getElementById('export-json').disabled = false;
}
