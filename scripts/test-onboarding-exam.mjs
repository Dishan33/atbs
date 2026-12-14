// Tests for assets/js/onboarding.js examInfo(ex, sy, now) across TEE session windows.
// Run: node scripts/test-onboarding-exam.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(path.join(root, 'assets/js/onboarding.js'), 'utf8');

function loadOnboarding({ search = '' } = {}) {
  const ctx = {
    Date,
    URL,
    URLSearchParams,
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    window: null,
    location: { origin: 'https://igknow.com', search },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    document: { readyState: 'complete', addEventListener() {}, getElementById() { return null; } },
  };
  ctx.window = ctx;
  vm.runInNewContext(src, ctx, { filename: 'assets/js/onboarding.js' });
  return ctx.window.IgknowOnboarding;
}

const ob = loadOnboarding();
assert.equal(typeof ob.open, 'function', 'open contract preserved');
assert.equal(typeof ob.reset, 'function', 'reset contract preserved');
assert.equal(typeof ob.examInfo, 'function', 'examInfo exposed');
assert.equal(ob.examInfo('none'), null);

const REQUIRED_CASES = [
  ['2026-12-14', { year: 2027, status: 'before', text: 'about 24 weeks away' }, { year: 2026, status: 'before', text: 'starts tomorrow' }],
  ['2026-12-15', { year: 2027, status: 'before', text: 'about 24 weeks away' }, { year: 2026, status: 'on_now', text: 'Exams on now' }],
  ['2026-12-31', { year: 2027, status: 'before', text: 'about 22 weeks away' }, { year: 2026, status: 'on_now', text: 'Exams on now' }],
  ['2027-01-15', { year: 2027, status: 'before', text: 'about 20 weeks away' }, { year: 2027, status: 'before', text: 'about 46 weeks away' }],
  ['2027-05-20', { year: 2027, status: 'before', text: '12 days away' },        { year: 2027, status: 'before', text: 'about 28 weeks away' }],
  ['2027-06-10', { year: 2027, status: 'on_now', text: 'Exams on now' },        { year: 2027, status: 'before', text: 'about 25 weeks away' }],
  ['2027-07-20', { year: 2028, status: 'before', text: 'about 45 weeks away' }, { year: 2027, status: 'before', text: 'about 19 weeks away' }],
  ['2026-11-01', { year: 2027, status: 'before', text: 'about 30 weeks away' }, { year: 2026, status: 'before', text: 'about 6 weeks away' }],
];

console.log('Date       | June (year)                       | December (year)');
console.log('-----------|-----------------------------------|----------------------------------');
for (const [date, expJun, expDec] of REQUIRED_CASES) {
  const j = ob.examInfo('jun', undefined, date);
  const dc = ob.examInfo('dec', undefined, date);
  assert.equal(j.year, expJun.year, `${date} jun year`);
  assert.equal(j.status, expJun.status, `${date} jun status`);
  assert.equal(j.text, expJun.text, `${date} jun text`);
  assert.equal(dc.year, expDec.year, `${date} dec year`);
  assert.equal(dc.status, expDec.status, `${date} dec status`);
  assert.equal(dc.text, expDec.text, `${date} dec text`);
  console.log(`${date} | ${(`${j.text} (${j.year})`).padEnd(33)} | ${dc.text} (${dc.year})`);
}

// Boundary & regression checks
assert.deepEqual(ob.examInfo('dec', undefined, '2027-01-05').text, 'Exams on now', 'early Jan stays in Dec 2026 window');
assert.equal(ob.examInfo('dec', undefined, '2027-01-05').year, 2026);
assert.equal(ob.examInfo('dec', undefined, '2027-01-10').text, 'Exams on now', 'window end inclusive');
assert.equal(ob.examInfo('dec', undefined, '2027-01-11').year, 2027, 'day after Dec window rolls to 2027');
assert.equal(ob.examInfo('jun', undefined, '2027-06-01').text, 'Exams on now', 'June start inclusive');
assert.equal(ob.examInfo('jun', undefined, '2027-07-10').text, 'Exams on now', 'June end inclusive');
assert.equal(ob.examInfo('jun', undefined, '2027-07-11').year, 2028, 'day after June window rolls to 2028');
assert.equal(ob.examInfo('jun', undefined, '2027-05-31').text, 'starts tomorrow', '1 day before June');
assert.equal(ob.examInfo('jun', undefined, '2027-05-19').text, '13 days away', '13 days uses days');
assert.equal(ob.examInfo('jun', undefined, '2027-05-18').text, 'about 2 weeks away', '14 days uses weeks');

// Saved examYear compatibility & rollover
assert.equal(ob.examInfo('dec', 2026, '2026-12-14').year, 2026);
assert.equal(ob.examInfo('dec', 2026, '2027-01-05').text, 'Exams on now');
assert.equal(ob.examInfo('dec', 2026, '2027-01-15').year, 2027, 'expired saved examYear rolls forward');
assert.equal(ob.examInfo('jun', 2028, '2026-12-14').year, 2028, 'future saved examYear preserved');

// Local calendar Date (00:30 local in IST is previous UTC day)
const istEarlyMorning = new Date(2026, 11, 14, 0, 30, 0);
assert.equal(ob.examInfo('dec', undefined, istEarlyMorning).text, 'starts tomorrow', 'uses local calendar date');

// ?obNow=YYYY-MM-DD query override
const obQuery = loadOnboarding({ search: '?obNow=2026-12-15' });
assert.equal(obQuery.examInfo('dec').text, 'Exams on now', '?obNow override works');
assert.equal(obQuery.examInfo('dec').year, 2026);

console.log('\nAll onboarding exam countdown assertions passed.');
