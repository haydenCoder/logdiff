import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {wireAppPage} from './app.mjs';
import {serializeDiffCsv} from '../001-core/adif.mjs';
import {DIFFER_TABLE_COLUMNS} from './app-view.mjs';

class Element {
  constructor(tag = 'div', id = '') {
    this.tagName = tag;
    this.id = id;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this._text = '';
    this.hidden = false;
    this.disabled = false;
    this.className = '';
  }
  get textContent() {
    return this._text + this.children.map(child => child.textContent).join(' ');
  }
  set textContent(value) {
    this._text = String(value);
    this.children = [];
  }
  appendChild(child) {
    this.children.push(child);
    return child;
  }
  replaceChildren(...children) {
    this.children = [...children];
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
}
function fakeDocument() {
  const ids = ['file-a', 'file-b', 'example', 'status', 'error', 'differ-panel', 'differ-summary', 'differ-table', 'differ-note', 'export-csv', 'export-json', 'changed-panel', 'changed-table', 'changed-matched', 'changed-count', 'changed-csv', 'summary-panel', 'summary-table', 'summary-total', 'summary-csv', 'summary-tbody', 'summary-json', 'changed-json', 'summary-excluded', 'summary-start', 'summary-end', 'summary-recalc', 'cross-onlya', 'cross-onlyb', 'cross-both', 'freq-list', 'top-calls', 'merge-summary'];
  const nodes = new Map(ids.map(id => [id, new Element('div', id)]));
  // Mirror the initial markup state of the real page.
  nodes.get('differ-panel').hidden = true;
  nodes.get('changed-panel').hidden = true;
  nodes.get('changed-csv').disabled = true;
  // the changed table needs a tbody child for renderChangedFields
  nodes.set('changed-tbody', new Element('tbody', 'changed-tbody'));
  nodes.set('summary-tbody', new Element('tbody', 'summary-tbody'));
  const changedTable = nodes.get('changed-table');
  changedTable.querySelector = () => nodes.get('changed-tbody') || null;
  nodes.get('summary-table').querySelector = () => nodes.get('summary-tbody') || null;
  nodes.get('error').hidden = true;
  nodes.get('export-csv').disabled = true;
  nodes.get('export-json').disabled = true;
  return {
    createElement: tag => new Element(tag),
    getElementById: id => {
      if (!nodes.has(id)) throw new Error('unknown id ' + id);
      return nodes.get(id);
    }
  };
}
const DEMO_A = readFileSync(new URL('../../samples/demo-log-a.adi', import.meta.url), 'utf8');
const DEMO_B = readFileSync(new URL('../../samples/demo-log-b.adi', import.meta.url), 'utf8');
const NON_ASCII = '<EOH>\n<CALL:4>W1AW <COMMENT:7>snowman ' + String.fromCodePoint(0x2603) + '<EOR>\n';

test('the page controller renders all four sections and the summary for the demo pair', () => {
  const doc = fakeDocument();
  const page = wireAppPage(doc);
  assert.equal(page.loadFile('A', 'demo-log-a.adi', DEMO_A), true, 'the first log is accepted before the second arrives');
  assert.match(doc.getElementById('status').textContent, /Load the other ADIF file/);
  assert.equal(page.loadFile('B', 'demo-log-b.adi', DEMO_B), true);
  const table = doc.getElementById('differ-table');
  const sectionRows = table.children.filter(node => node.className === 'section-row');
  assert.deepEqual(sectionRows.map(node => node.children[0].textContent), [
    'ONLY IN A (3)', 'ONLY IN B (2)', 'DUPLICATES IN A (2)', 'DUPLICATES IN B (2)'
  ]);
  assert.deepEqual(sectionRows.map(node => node.children[0].attributes['data-section']),
    ['onlyInA', 'onlyInB', 'duplicatesInA', 'duplicatesInB']);
  const dataRows = table.children.filter(node => node.children[0] && node.children[0].tagName === 'td');
  assert.equal(dataRows.length, 9, 'one row per listed record: 3 + 2 + 2 + 2');
  assert.equal(table.children[0].tagName, 'caption');
  assert.equal(table.children[1].children.length, DIFFER_TABLE_COLUMNS.length);
  assert.ok(table.children[1].children.every(cell => cell.tagName === 'th'), 'the first row is the column header');
  const firstDataRow = dataRows[0];
  assert.equal(firstDataRow.children[0].textContent, 'N2FLD');
  assert.equal(firstDataRow.children[0].dataset.label, 'Callsign');
  assert.equal(firstDataRow.children[6].textContent, '-', 'unique rows show a plain occurrence dash');
  const duplicateRow = dataRows[5];
  assert.equal(duplicateRow.children[0].textContent, 'K1TTT');
  assert.equal(duplicateRow.children[6].textContent, '1 of 2');
  const summary = doc.getElementById('differ-summary').children.map(node => node.textContent).join(' ');
  assert.match(summary, /File A records 8/);
  assert.match(summary, /File B records 7/);
  assert.match(summary, /Matched keys, not listed as rows 3/);
  assert.match(doc.getElementById('differ-note').textContent, /not an on-air log check and not contest-credit evidence/);
  assert.equal(doc.getElementById('differ-panel').hidden, false);
  assert.equal(doc.getElementById('export-csv').disabled, false);
  assert.equal(doc.getElementById('export-json').disabled, false);
});

test('an invalid file is rejected and the previously accepted log and table are retained', () => {
  const doc = fakeDocument();
  const page = wireAppPage(doc);
  page.loadFile('A', 'demo-log-a.adi', DEMO_A);
  page.loadFile('B', 'demo-log-b.adi', DEMO_B);
  const table = doc.getElementById('differ-table');
  const tableBefore = table.children;
  assert.equal(page.loadFile('A', 'broken.adi', NON_ASCII), false);
  const error = doc.getElementById('error');
  assert.equal(error.hidden, false);
  assert.match(error.textContent, /broken\.adi was not accepted as log A/);
  assert.match(error.textContent, /previously accepted file demo-log-a\.adi is retained/);
  assert.match(error.textContent, /printable ASCII/);
  assert.equal(page.state.files.A.name, 'demo-log-a.adi', 'the accepted file A is unchanged');
  assert.equal(page.state.files.A.parsed.recordCount, 8);
  assert.equal(table.children, tableBefore, 'the rendered difference table is untouched');
  assert.equal(page.state.diff.sections.onlyInA.length, 3, 'the computed difference is retained');
  // A later valid file replaces the retained one and recomputes.
  assert.equal(page.loadFile('A', 'demo-log-a.adi', DEMO_A), true);
  assert.equal(error.hidden, true);
  assert.equal(page.state.diff.sections.onlyInA.length, 3);
});

test('CSV and JSON exports are the exact bounded serializer bytes', () => {
  const doc = fakeDocument();
  const page = wireAppPage(doc);
  page.loadFile('A', 'demo-log-a.adi', DEMO_A);
  page.loadFile('B', 'demo-log-b.adi', DEMO_B);
  const csv = page.serializeCsv();
  assert.equal(csv, serializeDiffCsv(page.state.diff), 'the page export is the raw serializer output');
  const lines = csv.split('\n');
  assert.equal(lines[0], 'section,callsign,qso_date_utc,time_on_utc,band,mode,record_number,occurrence,occurrence_count,dedup_key');
  assert.equal(lines.length, 11, 'header plus nine rows plus the trailing empty line');
  assert.ok(csv.endsWith('\n'));
  assert.ok(!csv.includes('\r'));
  const json = JSON.parse(page.serializeJson());
  assert.equal(json.schema, 'logdiff.difference.1');
  assert.equal(json.page, 'logdiff-app');
  assert.equal(json.notOnAirEvidence, true);
  assert.match(json.exportNote, /demo inputs are synthetic/);
  assert.equal(json.sections.duplicatesInB.length, 2);
});

test('compute before both logs are loaded errors and exports stay unavailable', () => {
  const doc = fakeDocument();
  const page = wireAppPage(doc);
  assert.equal(page.compute(), false);
  assert.match(doc.getElementById('error').textContent, /Both ADIF logs are required/);
  assert.equal(doc.getElementById('differ-panel').hidden, true);
  assert.throws(() => page.serializeCsv(), /Compute a difference before exporting/);
  assert.throws(() => page.serializeJson(), /Compute a difference before exporting/);
  assert.equal(page.loadFile('A', 'broken.adi', NON_ASCII), false);
  assert.equal(page.state.files.A, null, 'with no earlier accepted file, nothing is retained');
  assert.match(doc.getElementById('error').textContent, /broken\.adi was not accepted as log A: /);
  assert.doesNotMatch(doc.getElementById('error').textContent, /retained/);
});

test('the actual page wires the differ panel, inputs and honest wording', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.mjs', import.meta.url), 'utf8');
  const view = readFileSync(new URL('./app-view.mjs', import.meta.url), 'utf8');
  for (const id of ['file-a', 'file-b', 'example', 'status', 'error', 'differ-panel', 'differ-summary', 'differ-table', 'differ-note', 'export-csv', 'export-json']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(html, /src="\.\/spikes\/002-app\/app\.mjs"/);
  assert.match(app, /samples\/demo-log-a\.adi/, 'the example button is wired to the bundled pair');
  assert.match(app, /samples\/demo-log-b\.adi/);
  assert.match(app, /wireAppPage/);
  assert.match(app, /MAX_ADIF_BYTES/);
  assert.match(view, /SECTION_LABELS/);
  assert.match(html, /2 MiB/);
  assert.match(html, /not an on-air log/);
  assert.match(html, /synthetic/);
});

test('the Pages workflow packages the app, styles, samples, spikes and docs', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(workflow.includes('cp index.html style.css site/'), 'the page and stylesheet must be explicitly packaged');
  assert.ok(workflow.includes('cp -R samples spikes docs site/'), 'samples, spikes and evidence must remain in deployment');
  assert.ok(workflow.includes('npm ci'));
  assert.ok(workflow.includes('npm test'));
  assert.ok(workflow.includes('npm run probe'));
  assert.match(html, /href="\.\/style\.css"/);
});
