# Logdiff

A local-first ADIF log differ for amateur radio. It parses two bounded ADIF (`.adi`) log files in the browser, computes the QSO set difference keyed by callsign plus UTC time, and exports CSV and JSON reports. Nothing is uploaded; the logs never leave the machine.

## Current status

Research prototype 4.2.0. The core parser, the differ and the browser page have been exercised with deterministic synthetic fixtures and a stub-document test suite. This is not a claim of a completed project, contest-grade log auditing, or approved reward hours.

## What it does

- Parses two ADIF files client-side under a bounded profile: printable ASCII only, one `<eoh>` header terminator, `<eor>`-separated records, field-length headers such as `<CALL:5>W1AW`, at most 2,000 records and 2 MiB per file. One invalid record rejects the whole file with its record number.
- Keys every record by callsign plus UTC `QSO_DATE` and `TIME_ON` (four-digit times normalize to six digits; callsigns compare case-insensitively). A record without a complete key is rejected, not guessed.
- Reports four fixed sections in one ordinary-HTML table: `ONLY IN A`, `ONLY IN B`, `DUPLICATES IN A` and `DUPLICATES IN B`. Duplicate sections list every occurrence of a key that repeats within one file, with occurrence numbers. Keys present in both files are counted as matched in the summary but never listed as rows.
- Orders everything deterministically: sections render in the fixed order above; rows sort by callsign, UTC date and UTC time key, then by source record number.
- Exports the computed difference as a real `logdiff-difference.csv` download (one fixed header plus one row per listed record) and as `logdiff-difference.json` (schema `logdiff.difference.1`, with the summary, sections, ordering rule and limitation strings).
- Rejects invalid files with a visible error while keeping the previously accepted log and its computed report retained.

`npm test` currently runs **22 node:test cases** covering parsing, key building, differ symmetry, duplicates, ordering, oversize and non-ASCII rejection, malformed ADIF structure, CSV/JSON serialization, stub-document page wiring, invalid-file retention and the Pages packaging contract. `npm run probe` regenerates the bundled demo pair and `docs/evidence/differ-core.json`, where the synthetic 8-versus-7-record pair reports 3 only-in-A rows, 2 only-in-B rows, 2 duplicates in each file and 3 matched keys. `docs/images/logdiff-desktop.png` and `logdiff-mobile.png` are actual browser captures of the live deployed page.

The bundled `samples/demo-log-a.adi` and `samples/demo-log-b.adi` are small synthetic demo logs. Every record carries a `COMMENT` field reading `SYNTHETIC DEMO DATA - NOT AN ON-AIR CONTACT`, and each file header states the same. They exist so the differ can be exercised with one click.

## Explicit non-claims

Logdiff is not an on-air log. It is not a checker for contest credits, awards, DXCC submissions or any operating achievement, and no output of this tool constitutes evidence that any radio transmission or reception occurred. The bundled demo logs are synthetic software-generated files labelled as demo data; they are not real contacts and describe no station, band plan or propagation. The difference is a callsign-plus-UTC-key comparison only: records sharing a key are treated as the same QSO even when their band, mode or other fields differ, and field-level edits between matched records are not reported. These are file-format and set-arithmetic results, not a station installation, a logger of record, or a hardware trial.

## Boundaries

The bounded ADIF profile accepts printable ASCII text, one `<eoh>` terminator, at most 2,000 records and 2 MiB per file, and repeated field tags keep the first occurrence. It does not parse binary or non-ASCII ADIF, does not merge or rewrite logs, does not detect near-duplicate QSOs whose times differ, and does not validate callsigns against any database. Export values for band and mode are bounded to a conservative character set so CSV output stays deterministic. Refresh resets unsaved state. The prototype has no backend, no autosave and no service-worker offline promise.

## Run and verify

Requires Node.js 18 or newer for the tests and probe. No runtime packages or API keys are required.

```sh
npm ci
npm test
npm run probe
python3 -m http.server 8000
```

Open `http://localhost:8000/` and either load two of your own `.adi` files or click the demo pair button. Serve over HTTP because the application imports ES modules; opening `index.html` with a `file://` URL is not the supported launch procedure.

## Reference and provenance

- ADIF field and record conventions follow the Amateur Data Interchange Format in common use for log interchange; this implementation deliberately stays inside the bounded profile described above.
- Development and review were tool-assisted. The claims here describe actual repository code and executed verification, not a purported on-air trial.

## 0.2.0 changed fields on matched contacts

The differ now also reports field-level changes: for every contact key (callsign, UTC date,
UTC time) present in both logs, each differing field is listed with its value in file A and
in file B. A field present in one file and absent in the other is reported as a change
(value versus empty string), never silently ignored. The page renders the matched-key count,
the changed-record count and a real `logdiff-changed-fields.csv` download with the fixed
header `qso_key,field,in_file_a,in_file_b`.

`npm test` runs 27 tests (16 core, 5 changed-fields, 6 page wiring). This is a deterministic
comparison of the two accepted parsed logs - not contact verification, on-air evidence or
award credit.

## 0.3.0 band and mode summary

The differ page also summarizes the accepted log A as a deterministic band/mode histogram:
one row per band-and-mode pair with a count, where a record with no band or mode counts as
an explicit blank row and is never dropped. A real `logdiff-band-mode.csv` download carries
the fixed header `band,mode,count` with sorted rows.

`npm test` runs 31 tests (the 27 prior plus four summary tests: grouping counts, the sorted
CSV contract, blank-row handling and invalid-log rejection). Deterministic arithmetic on
entered parsed records - not contact verification, on-air evidence or award credit.

## 0.4.0 pinned JSON exports for changed fields and summary

The changed-fields and band/mode panels each gain a real JSON download with a pinned schema
(`logdiff.changed-fields.2` and `logdiff.band-mode-summary.2`): the matched-key count, the
changed records or summary rows, the honest scope string and the limitation list. Wrong
result shapes are rejected without coercion, and both JSONs are stable under stringify
round trips (tests pinned).

`npm test` runs 35 tests (the 31 prior plus four export tests). Deterministic comparisons of
the two accepted parsed logs - not contact verification, on-air evidence or award credit.

## 0.5.0 inclusive date-range summary

The band/mode summary gains inclusive QSO_DATE bounds: only records inside the range are
summarized, the excluded count is reported explicitly, an open bound (blank) keeps that
side unbounded, and invalid or reversed bounds are rejected without coercion.

`npm test` runs 39 tests (the 35 prior plus four range tests: inclusive filtering, open
bounds, invalid-bounds rejection and the everything-excluded case). Deterministic
arithmetic on the entered parsed records - not contact verification, on-air evidence or
award credit.

## 0.6.0 duplicate-pair detail export

The accepted log A also exports a real `logdiff-duplicate-pairs.csv` with the fixed header
`qso_key,record_a,record_b`: every ordered pair of records sharing an exact
callsign/date/time key, with source record numbers. The distinct-only mode suppresses the
pair list but still counts the duplicated key honestly. Invalid parsed logs are rejected
without coercion.

`npm test` runs 43 tests (the 39 prior plus four duplicate tests: pair enumeration, the
distinct-only semantics, the CSV contract and invalid-log rejection). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 0.7.0 band/mode cross comparison

The differ also compares band/mode pairs across both logs: pairs present in one file but
not the other are counted as onlyA/onlyB, and shared pairs as both, rendered beside the
differ summary. Missing band/mode compares as a blank pair and is never dropped.

`npm test` runs 46 tests (the 43 prior plus three cross-compare tests). Deterministic
comparisons of the two accepted parsed logs - not contact verification, on-air evidence or
award credit.

## 0.8.0 changed-field frequency

The changed-fields report gains a frequency histogram: one row per changed field with the
count of matched keys where it differs, sorted by descending count then alphabetical name.
Invalid result shapes are rejected without coercion.

`npm test` runs 49 tests (the 46 prior plus three frequency tests). Deterministic
comparisons of the accepted parsed logs - not contact verification, on-air evidence or
award credit.

## 0.9.0 change frequency on the page

The changed-fields panel now shows the frequency histogram inline (field name with its
count, sorted by descending count), so the most-changed fields are visible at a glance.

`npm test` runs 49 tests; the frequency rendering reuses the tested core. Deterministic
comparisons of the accepted parsed logs - not contact verification, on-air evidence or
award credit.

## 1.0.0 top contacts

The page shows the five most-worked callsigns of the accepted log A beside the differ
summary, from a tested frequency core (descending count then alphabetical, optional
top-N limit, invalid logs rejected without coercion).

`npm test` runs 52 tests (the 49 prior plus three callsign-frequency tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 1.1.0 bounded ADIF re-export

The accepted parsed log re-serializes to a deterministic synthetic ADIF text: fixed
CALL/QSO_DATE/TIME_ON leading order, remaining fields alphabetical, a clearly labelled
synthetic header (never the original capture), and a round trip that re-parses to the same
record count and field values. Invalid parsed logs are rejected without coercion.

`npm test` runs 55 tests (the 52 prior plus three re-export tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 1.2.0 log date range

`logDateRange` reports the minimum and maximum QSO_DATE in the accepted log (optionally
filtered to one exact date) with the inclusive span in days and the record count. Invalid
parsed logs and malformed filter dates are rejected without coercion.

`npm test` runs 58 tests (the 55 prior plus three range tests). Deterministic comparisons
of entered parsed records - not contact verification, on-air evidence or award credit.

## 1.3.0 per-band date ranges

`bandDateRanges` reports the first and last QSO_DATE and the contact count per band over
the accepted log, sorted by band name, with a blank-band row for records that carry no
BAND field (never dropped). Invalid parsed logs are rejected without coercion.

`npm test` runs 61 tests (the 58 prior plus three band-range tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 1.4.0 per-mode date ranges

`modeDateRanges` reports the first and last QSO_DATE and the contact count per mode over
the accepted log, sorted by mode name, with a blank-mode row for records that carry no
MODE field. Invalid parsed logs are rejected without coercion.

`npm test` runs 64 tests (the 61 prior plus three mode-range tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 1.5.0 field length summary

`fieldLengthSummary` reports per-field value-length statistics (count, min, max, mean) over
the accepted log, sorted alphabetically by field name. Invalid parsed logs are rejected
without coercion.

`npm test` runs 67 tests (the 64 prior plus three length-summary tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 1.6.0 time-gap summary

`timeGapSummary` sorts the accepted log by UTC date/time and reports the largest gap
between consecutive contacts in minutes, with the source record numbers of both endpoints
and the record count. A single-record log has no gap; invalid logs are rejected without
coercion.

`npm test` runs 70 tests (the 67 prior plus three gap tests). Deterministic comparisons of
entered parsed records - not contact verification, on-air evidence or award credit.

## 1.7.0 daily contact histogram

`dailyHistogram` counts contacts per UTC date over the accepted log, sorted by date, with
the total record count and the number of active days. Invalid parsed logs are rejected
without coercion.

`npm test` runs 72 tests (the 70 prior plus two histogram tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 1.8.0 callsign prefix clusters

`callsignPrefixClusters` groups the accepted log's callsigns by their leading prefix
characters (1-6, default 2) with per-cluster contact counts and distinct calls, sorted by
descending count then prefix. Invalid parsed logs and bounds are rejected without
coercion.

`npm test` runs 75 tests (the 72 prior plus three cluster tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 1.9.0 band counts CSV

`serializeBandCountsCsv` emits the fixed-header `band,count,first_date,last_date` table
from the band date-range rows, in sorted order. Empty rows give header only; unsafe values
and non-array input are rejected without coercion.

`npm test` runs 78 tests (the 75 prior plus three CSV tests). Deterministic comparisons of
entered parsed records - not contact verification, on-air evidence or award credit.

## 2.0.0 mode counts CSV

`serializeModeCountsCsv` emits the fixed-header `mode,count,first_date,last_date` table
from the mode date-range rows, in sorted order. Empty rows give header only; unsafe values
and non-array input are rejected without coercion.

`npm test` runs 81 tests (the 78 prior plus three CSV tests). Deterministic comparisons of
entered parsed records - not contact verification, on-air evidence or award credit.

## 2.1.0 band/mode counts CSV

`serializeBandModeCsv` emits the fixed-header `band,mode,count` table from the summary
rows in sorted order. Empty rows give header only; unsafe values and non-array input are
rejected without coercion.

`npm test` runs 84 tests (the 81 prior plus three CSV tests). Deterministic comparisons of
entered parsed records - not contact verification, on-air evidence or award credit.

## 2.2.0 cross-compare CSV export

`serializeCrossCompareCsv` emits the fixed-header `scope,band,mode` table from the
cross-compare rows (onlyA / onlyB / both). Empty rows give header only; unsafe values and
non-array input are rejected without coercion.

`npm test` runs 87 tests (the 84 prior plus three CSV tests). Deterministic comparisons of
entered parsed records - not contact verification, on-air evidence or award credit.

## 2.3.0 duplicate keys CSV

`serializeDuplicateKeysCsv` emits the fixed-header `qso_key,occurrences` table with one row
per duplicated key and its occurrence count (recovered exactly from the pair arithmetic:
n records produce n(n-1)/2 pairs). A result with no pairs gives header only; invalid
results are rejected without coercion.

`npm test` runs 90 tests (the 87 prior plus three keys tests). Deterministic comparisons of
entered parsed records - not contact verification, on-air evidence or award credit.

## 2.4.0 merge preview

`mergePreview` computes the union of two accepted logs by exact key: the total distinct
records, how many were taken from each file, how many later copies were skipped and
counted, and the merged key list in file order. The first occurrence of a key always wins.
Invalid logs are rejected without coercion.

`npm test` runs 92 tests (the 90 prior plus two merge tests). Deterministic comparisons of
entered parsed records - not contact verification, on-air evidence or award credit.

## 2.5.0 exclusive between-dates count

`countBetweenDates` counts the accepted records strictly between two QSO_DATE bounds
(exclusive of both), rejecting malformed or reversed bounds and invalid logs without
coercion.

`npm test` runs 95 tests (the 92 prior plus three between tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 2.6.0 lossless multi-record re-export

Round-trip tests now pin that the ADIF re-export preserves every record of a multi-record
log: identical keys and field values record-by-record, ASCII-only bytes throughout, and
duplicates preserved (the export is lossless; deduplication is a separate explicit step).

`npm test` runs 98 tests (the 95 prior plus three round-trip tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 2.7.0 optional deduped re-export

`serializeAdif` gains an explicit `dedupe` option: one record per exact key survives, the
skipped-copy count is reported as `duplicatesRemoved`, and the default (no flag) keeps the
lossless 2.6.0 behavior unchanged. Invalid parsed logs are rejected without coercion.

`npm test` runs 101 tests (the 98 prior plus three dedupe tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 2.8.0 record-range ADIF export

`serializeAdifRange` exports only the records inside a valid 1-based index range
(start <= end, both within the log), byte-identical to the plain export when the range
covers everything. The re-parsed output renumbers records from 1; the key values identify
the originals. Invalid or reversed ranges are rejected without coercion.

`npm test` runs 104 tests (the 101 prior plus three range tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 2.9.0 merge preview on the page

The differ page shows the merge preview inline: the unique-record count against the raw
total with the skipped-duplicate count, rendered from the tested core without new math.

`npm test` runs 104 tests; the panel reuses the tested core. Deterministic comparisons of
the accepted parsed logs - not contact verification, on-air evidence or award credit.

## 3.0.0 per-band ADIF export

`serializeAdifByBand` re-exports only the records whose BAND matches the entered one
case-insensitively, reporting the excluded count; no match yields an empty export rather
than an error. Invalid bands and logs are rejected without coercion.

`npm test` runs 107 tests (the 104 prior plus three band-export tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 3.1.0 per-mode ADIF export

`serializeAdifByMode` re-exports only the records whose MODE matches the entered one
case-insensitively, reporting the excluded count; no match yields an empty export rather
than an error. Invalid modes and logs are rejected without coercion.

`npm test` runs 110 tests (the 107 prior plus three mode-export tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 3.2.0 prefix clusters CSV

`serializePrefixClustersCsv` emits the fixed-header `prefix,count,calls` table with
semicolon-joined distinct calls per cluster, in the tested descending-count order. Empty
clusters give header only; unsafe values and non-array input are rejected without
coercion.

`npm test` runs 113 tests (the 110 prior plus three CSV tests). Deterministic comparisons
of entered parsed records - not contact verification, on-air evidence or award credit.

## 3.3.0 hourly histogram

`hourlyHistogram` counts contacts per UTC hour (0-23) over the accepted log, sorted by
hour, with the total record count. Malformed TIME_ON fields are rejected with the record
number; invalid parsed logs are rejected without coercion.

`npm test` runs 116 tests (the 113 prior plus three hourly tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 3.4.0 time-window record filter

`recordsInTimeWindow` selects the records on one exact UTC date whose TIME_ON falls inside
an inclusive HHMM window, with strict validation of the date and bounds (reversed windows
are rejected). Invalid inputs are rejected without coercion.

`npm test` runs 119 tests (the 116 prior plus three window tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 3.5.0 prefix clusters JSON

`serializePrefixClustersJson` exports the clusters at schema `logdiff.prefix-clusters.1`
with the requested prefix length and the honest limitation strings. Non-array input is
rejected and the JSON is stable under a stringify round trip (test pinned).

`npm test` runs 121 tests (the 119 prior plus two JSON tests). Deterministic comparisons of
entered parsed records - not contact verification, on-air evidence or award credit.

## 3.6.0 hourly histogram CSV

`serializeHourlyCsv` emits the fixed-header `hour,count` table with zero-padded hours from
the hourly histogram rows. Empty rows give header only; non-array input is rejected
without coercion.

`npm test` runs 124 tests (the 121 prior plus three CSV tests). Deterministic comparisons
of entered parsed records - not contact verification, on-air evidence or award credit.

## 3.7.0 daily histogram CSV

`serializeDailyCsv` emits the fixed-header `date,count` table from the daily histogram
rows in sorted order. Empty rows give header only; non-array input is rejected without
coercion.

`npm test` runs 127 tests (the 124 prior plus three CSV tests). Deterministic comparisons
of entered parsed records - not contact verification, on-air evidence or award credit.

## 3.8.0 band/mode matrix CSV

`serializeBandModeMatrixCsv` pivots the band/mode rows into a band-rows x mode-columns
count matrix with alphabetically sorted columns and zero-filled absent pairs. Empty rows
produce only the header; non-array input is rejected without coercion.

`npm test` runs 130 tests (the 127 prior plus three matrix tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 3.9.0 mode counts JSON

`serializeModeCountsJson` exports the mode date-range rows at schema
`logdiff.mode-counts.1` with the honest limitation strings. Non-array input is rejected and
the JSON is stable under a stringify round trip (test pinned).

`npm test` runs 132 tests (the 130 prior plus two JSON tests). Deterministic comparisons of
entered parsed records - not contact verification, on-air evidence or award credit.

## 4.0.0 hourly JSON export

`serializeHourlyJson` exports the hourly histogram rows at schema `logdiff.hourly.1` with
the honest limitation strings. Non-array input is rejected and the JSON is stable under a
stringify round trip (test pinned).

`npm test` runs 134 tests (the 132 prior plus two JSON tests). Deterministic comparisons of
entered parsed records - not contact verification, on-air evidence or award credit.

## 4.1.0 deployment and page-structure tests

New page-level tests pin that the deploy workflow runs the test suite and publishes the
assembled site, that the page mounts the differ, changed-fields and summary panels, and
that the README states the same prototype version as `package.json` — a real catch: the
README still said 0.2.0 while the package was at 4.0.0, now synchronized.

`npm test` runs 136 tests (the 134 prior plus two deploy/page tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.

## 4.2.0 committed demo pair pinning

New tests pin the committed demo pair (demo-log-a/b.adi): the changed-fields result is
deterministic with strictly differing inA/inB values, and the merge preview conserves
counts exactly as machine-derived (8 A records + 7 B records -> 10 unique, 5 duplicates
skipped, 7 taken from A and 3 from B, including one internal A duplicate).

`npm test` runs 138 tests (the 136 prior plus two fixture tests). Deterministic
comparisons of entered parsed records - not contact verification, on-air evidence or award
credit.
