// Page wiring for the Logdiff differ: two bounded ADIF file inputs, an
// example pair, a difference table and local CSV/JSON downloads. An invalid
// file never replaces the previously accepted log or its computed report.
import {
  parseAdif, diffAdif, serializeDiffCsv, serializeDiffJson,
  changedFieldsForMatchedKeys, serializeChangedFieldsCsv, serializeChangedFieldsJson,
  bandModeSummary, serializeSummaryCsv, serializeSummaryJson, bandModeSummaryForRange,
  duplicatePairs, serializeDuplicatePairsCsv, bandModeCrossCompare, changeFrequency,
  callsignFrequency, mergePreview,
  MAX_ADIF_BYTES, MAX_RECORDS
} from '../001-core/adif.mjs';
import {renderDifferSummary, renderDifferTable} from './app-view.mjs';


function renderChangedFields(doc, changed) {
  const panel = doc.getElementById('changed-panel');
  if (!panel) return;
  const table = doc.getElementById('changed-table');
  const tbody = table ? table.querySelector('tbody') : null;
  if (tbody) {
    tbody.textContent = '';
    for (const rec of changed.changedRecords) {
      for (const f of rec.fields) {
        const tr = doc.createElement('tr');
        for (const v of [rec.key, f.field, f.inA, f.inB]) {
          const td = doc.createElement('td');
          td.textContent = String(v);
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
    }
  }
  if (table) table.hidden = changed.changedRecords.length === 0;
  const matched = doc.getElementById('changed-matched');
  if (matched) matched.textContent = String(changed.matchedKeys);
  const count = doc.getElementById('changed-count');
  if (count) count.textContent = String(changed.changedRecords.length);
  const csv = doc.getElementById('changed-csv');
  if (csv) csv.disabled = changed.changedRecords.length === 0;
  const cj = doc.getElementById('changed-json');
  if (cj) cj.disabled = changed.changedRecords.length === 0;
  panel.hidden = false;
}


function renderCross(doc, cross) {
  const onlya = doc.getElementById('cross-onlya');
  if (onlya) onlya.textContent = String(cross.rows.filter(r => r.scope === 'onlyA').length);
  const onlyb = doc.getElementById('cross-onlyb');
  if (onlyb) onlyb.textContent = String(cross.rows.filter(r => r.scope === 'onlyB').length);
  const both = doc.getElementById('cross-both');
  if (both) both.textContent = String(cross.rows.filter(r => r.scope === 'both').length);
}

function renderSummary(doc, summary) {
  const panel = doc.getElementById('summary-panel');
  if (!panel) return;
  const table = doc.getElementById('summary-table');
  const tbody = table ? table.querySelector('tbody') : null;
  if (tbody) {
    tbody.textContent = '';
    for (const row of summary.rows) {
      const tr = doc.createElement('tr');
      for (const v of [row.band || '(blank)', row.mode || '(blank)', row.count]) {
        const td = doc.createElement('td');
        td.textContent = String(v);
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
  }
  if (table) table.hidden = summary.rows.length === 0;
  const total = doc.getElementById('summary-total');
  if (total) total.textContent = String(summary.totalRecords !== undefined ? summary.totalRecords : (summary.includedRecords || 0));
  const excluded = doc.getElementById('summary-excluded');
  if (excluded) excluded.textContent = String(summary.excludedRecords || 0);
  const csv = doc.getElementById('summary-csv');
  if (csv) csv.disabled = summary.rows.length === 0;
  const sj = doc.getElementById('summary-json');
  if (sj) sj.disabled = summary.rows.length === 0;
  panel.hidden = false;
}

export function wireAppPage(doc) {
  const $ = id => doc.getElementById(id);
  let state = {files: {A: null, B: null}, diff: null};

  function statusText(text) {
    $('status').textContent = text;
  }

  function acceptFile(slot, name, text) {
    const previous = state.files[slot];
    try {
      const parsed = parseAdif(text, {maxBytes: MAX_ADIF_BYTES, maxRecords: MAX_RECORDS});
      state.files[slot] = {name, parsed};
      $('error').hidden = true;
      const other = slot === 'A' ? state.files.B : state.files.A;
      statusText(`Accepted ${name} as log ${slot} with ${parsed.recordCount} records.` +
        (other ? ' Both logs are loaded; running the differ.' : ` Load the other ADIF file to compute the difference.`));
      return true;
    } catch (error) {
      state.files[slot] = previous;
      $('error').hidden = false;
      $('error').textContent = `${name} was not accepted as log ${slot}` +
        (previous ? `; the previously accepted file ${previous.name} is retained` : '') +
        `: ${error.message}`;
      return false;
    }
  }

  function compute() {
    if (!state.files.A || !state.files.B) {
      $('error').hidden = false;
      $('error').textContent = 'Both ADIF logs are required before the differ can run.';
      return false;
    }
    try {
      const diff = diffAdif(state.files.A.parsed, state.files.B.parsed, {
        nameA: state.files.A.name,
        nameB: state.files.B.name
      });
      renderDifferSummary(doc, diff);
      renderDifferTable(doc, diff);
      const changed = changedFieldsForMatchedKeys(state.files.A.parsed, state.files.B.parsed);
      renderChangedFields(doc, changed);
      const summary = bandModeSummary(state.files.A.parsed);
      renderSummary(doc, summary);
      const cross = bandModeCrossCompare(state.files.A.parsed, state.files.B.parsed);
      renderCross(doc, cross);
      const freq = changeFrequency(changed);
      const freqOut = doc.getElementById('freq-list');
      if (freqOut) {
        freqOut.textContent = freq.rows.map(r => r.field + ' (' + r.count + ')').join(', ');
      }
      const calls = callsignFrequency(state.files.A.parsed, { limit: 5 });
      const callsOut = doc.getElementById('top-calls');
      if (callsOut) {
        callsOut.textContent = calls.rows.map(r => r.call + ' (' + r.count + ')').join(', ') || '-';
      }
      const merge = mergePreview(state.files.A.parsed, state.files.B.parsed);
      const mergeOut = doc.getElementById('merge-summary');
      if (mergeOut) {
        mergeOut.textContent = merge.totalRecords + ' unique of ' +
          (merge.takenFromA + merge.takenFromB + merge.duplicatesSkipped) +
          ' (' + merge.duplicatesSkipped + ' duplicates skipped)';
      }
      state = {...state, diff, changed, summary, cross, freq, calls, merge};
      statusText(`Compared ${state.files.A.name} with ${state.files.B.name} locally. ` +
        `${diff.matchedKeyCount} matched key${diff.matchedKeyCount === 1 ? '' : 's'} are counted but not listed as rows. No file content was uploaded.`);
      return true;
    } catch (error) {
      $('error').hidden = false;
      $('error').textContent = `The differ was not updated${state.diff ? '; the previously computed difference is retained' : ''}: ${error.message}`;
      return false;
    }
  }

  function loadFile(slot, name, text) {
    if (!acceptFile(slot, name, text)) return false;
    if (state.files.A && state.files.B) return compute();
    return true;
  }

  function serializeCsv() {
    if (!state.diff) throw new Error('Compute a difference before exporting CSV.');
    return serializeDiffCsv(state.diff);
  }

  function serializeJson() {
    if (!state.diff) throw new Error('Compute a difference before exporting JSON.');
    return serializeDiffJson(state.diff, {
      page: 'logdiff-app',
      exportNote: 'Local CSV/JSON export of the computed set difference; demo inputs are synthetic and nothing here is on-air evidence.'
    });
  }

  function serializeChangedCsv() {
    if (!state.changed) throw new Error('Compute a difference before exporting changed fields CSV.');
    return serializeChangedFieldsCsv(state.changed);
  }

  function serializeSummaryCsvExport() {
    if (!state.summary) throw new Error('Compute a difference before exporting the summary CSV.');
    return serializeSummaryCsv(state.summary);
  }

  function exportDuplicatesCsv() {
    if (!state.files.A) throw new Error('Load log A before exporting duplicate pairs.');
    const result = duplicatePairs(state.files.A.parsed);
    return serializeDuplicatePairsCsv(result);
  }

  function recomputeSummaryRange() {
    if (!state.files.A) throw new Error('Load log A before recomputing the summary.');
    const result = bandModeSummaryForRange(state.files.A.parsed, {
      startDate: doc.getElementById('summary-start').value.trim(),
      endDate: doc.getElementById('summary-end').value.trim()
    });
    if (!result.ok) throw new Error(result.reason);
    renderSummary(doc, result);
    return result;
  }

  function serializeChangedJsonExport() {
    if (!state.changed) throw new Error('Compute a difference before exporting changed-fields JSON.');
    return JSON.stringify(serializeChangedFieldsJson(state.changed, {page: 'logdiff-app'}).json, null, 2) + '\n';
  }

  function serializeSummaryJsonExport() {
    if (!state.summary) throw new Error('Compute a difference before exporting summary JSON.');
    return JSON.stringify(serializeSummaryJson(state.summary, {page: 'logdiff-app'}).json, null, 2) + '\n';
  }

  return {
    acceptFile,
    loadFile,
    compute,
    serializeCsv,
    serializeChangedCsv,
    serializeSummaryCsvExport,
    serializeChangedJsonExport,
    serializeSummaryJsonExport,
    recomputeSummaryRange,
    exportDuplicatesCsv,
    serializeJson,
    get state() {
      return {...state, files: {...state.files}};
    }
  };
}

if (typeof document !== 'undefined') {
  const page = wireAppPage(document);
  async function readInput(slot, input) {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    let text = '';
    try {
      text = await file.text();
    } catch (error) {
      page.acceptFile(slot, file.name, '');
      return;
    }
    page.loadFile(slot, file.name, text);
  }
  document.getElementById('file-a').addEventListener('change', event => {
    readInput('A', event.target);
  });
  document.getElementById('file-b').addEventListener('change', event => {
    readInput('B', event.target);
  });
  document.getElementById('example').addEventListener('click', async () => {
    try {
      const a = await fetch('./samples/demo-log-a.adi', {cache: 'no-store'});
      const b = await fetch('./samples/demo-log-b.adi', {cache: 'no-store'});
      if (!a.ok || !b.ok) throw new Error(`Demo logs could not be loaded (HTTP ${!a.ok ? a.status : b.status}).`);
      const textA = await a.text();
      const textB = await b.text();
      page.loadFile('A', 'demo-log-a.adi', textA);
      page.loadFile('B', 'demo-log-b.adi', textB);
      document.getElementById('error').hidden = true;
    } catch (error) {
      const box = document.getElementById('error');
      box.hidden = false;
      box.textContent = error.message;
    }
  });
  function save(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], {type}));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }
  document.getElementById('export-csv').addEventListener('click', () => {
    save('logdiff-difference.csv', page.serializeCsv(), 'text/csv;charset=utf-8');
  });
  document.getElementById('export-json').addEventListener('click', () => {
    save('logdiff-difference.json', page.serializeJson(), 'application/json');
  });
  document.getElementById('changed-csv').addEventListener('click', () => {
    save('logdiff-changed-fields.csv', page.serializeChangedCsv(), 'text/csv;charset=utf-8');
  });
  document.getElementById('summary-csv').addEventListener('click', () => {
    save('logdiff-band-mode.csv', page.serializeSummaryCsvExport(), 'text/csv;charset=utf-8');
  });
  document.getElementById('summary-json').addEventListener('click', () => {
    save('logdiff-band-mode.json', page.serializeSummaryJsonExport(), 'application/json');
  });
  document.getElementById('changed-json').addEventListener('click', () => {
    save('logdiff-changed-fields.json', page.serializeChangedJsonExport(), 'application/json');
  });
  document.getElementById('duplicates-csv').addEventListener('click', () => {
    try {
      save('logdiff-duplicate-pairs.csv', page.exportDuplicatesCsv(), 'text/csv;charset=utf-8');
      document.getElementById('error').hidden = true;
    } catch (error) {
      const box = document.getElementById('error');
      box.hidden = false;
      box.textContent = error.message;
    }
  });
  document.getElementById('summary-recalc').addEventListener('click', () => {
    try {
      page.recomputeSummaryRange();
      document.getElementById('error').hidden = true;
    } catch (error) {
      const box = document.getElementById('error');
      box.hidden = false;
      box.textContent = error.message;
    }
  });
}
