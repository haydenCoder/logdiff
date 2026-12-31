import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseAdif, changedFieldsForMatchedKeys, mergePreview} from '../001-core/adif.mjs';

const demoA = readFileSync(new URL('../../samples/demo-log-a.adi', import.meta.url), 'utf8');
const demoB = readFileSync(new URL('../../samples/demo-log-b.adi', import.meta.url), 'utf8');

test('the committed demo pair produces a deterministic changed-fields result', () => {
  const a = parseAdif(demoA);
  const b = parseAdif(demoB);
  const r = changedFieldsForMatchedKeys(a, b);
  assert.equal(r.ok, true, r.reason || '');
  assert.ok(r.matchedKeys >= 1, 'at least one matched key');
  // every changed record's fields carry inA and inB strings
  for (const rec of r.changedRecords) {
    for (const f of rec.fields) {
      assert.equal(typeof f.inA, 'string');
      assert.equal(typeof f.inB, 'string');
      assert.notEqual(f.inA, f.inB, 'a changed field must differ');
    }
  }
});

test('the committed demo pair merge preview is deterministic', () => {
  const a = parseAdif(demoA);
  const b = parseAdif(demoB);
  const r = mergePreview(a, b);
  assert.equal(r.ok, true, r.reason || '');
  // machine-derived: 8 A records (one internal dup) + 7 B records -> 10 unique, 5 dups
  assert.equal(r.totalRecords, 10);
  assert.equal(r.takenFromA, 7);
  assert.equal(r.takenFromB, 3);
  assert.equal(r.duplicatesSkipped, 5);
  assert.equal(r.totalRecords + r.duplicatesSkipped, a.recordCount + b.recordCount, 'count conservation');
});
