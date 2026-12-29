// node --test supabase/reports/  (private analytics tooling; never copied to dist)
// Synthetic cases always run. The historical check runs when a pseudonymized export is available:
// BURST_HISTORY=/path/to/historical-events-pseudonymized.json (default: /workspace/dec29-qa/…). No raw data lives in the repo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { burstDevices, dailyReport, istDay, DEFAULTS } from './burst-filter.mjs';

let n = 0;
const ev = (secondsAfter, path, extra = {}) => ({
  created_at: new Date(Date.UTC(2030, 0, 10, 10, 48, 0) + secondsAfter * 1000).toISOString(),
  device_id: extra.device_id || `dev-${++n}`,
  name: 'page_view', path, ref: null, utm_source: null, utm_medium: null, utm_campaign: null,
  ...extra, props: extra.props || {},
});
// 12 new devices, one distinct page each, within 61 seconds, no referrer: the crawler-like pattern.
const burst = () => Array.from({ length: 12 }, (_, i) => ev(i * 5 + (i === 11 ? 6 : 0), `/course/units/unit-${i + 1}.html`));
const day = rows => dailyReport(rows)[0];

test('IST day boundary', () => {
  assert.equal(istDay('2030-01-10 18:29:59+00'), '2030-01-10');
  assert.equal(istDay('2030-01-10 18:30:00+00'), '2030-01-11');
  assert.equal(istDay('2030-01-10T18:30:00.000Z'), '2030-01-11');
});

test('a dense burst of new single-page devices on distinct pages is excluded', () => {
  assert.deepEqual(day(burst()), { day: '2030-01-10', baseline: 12, filtered: 0, excluded: 12 });
});

test('stragglers minutes after a burst and isolated visits stay counted', () => {
  const rows = [...burst(), ev(366, '/MPC-004/themes.html'), ev(430, '/coursework.html'), ev(-3600, '/')];
  assert.deepEqual(day(rows), { day: '2030-01-10', baseline: 15, filtered: 3, excluded: 12 });
});

test('spread-out one-page visits to the same page stay counted', () => {
  const rows = [0, 4300, 8800, 9055].map(s => ev(s, '/assignments.html'));
  assert.equal(day(rows).excluded, 0);
});

test('a class opening one shared link at the same time stays counted', () => {
  const rows = Array.from({ length: 15 }, (_, i) => ev(i * 2, '/MPC-001/units/block-1-unit-1.html'));
  assert.equal(day(rows).excluded, 0);
});

test('a group spread over a few shared pages stays counted, and arrivals sharing a page are kept', () => {
  const shared = Array.from({ length: 8 }, (_, i) => ev(i, ['/a.html', '/b.html', '/c.html'][i % 3]));
  assert.equal(day(shared).excluded, 0);
  // Mixed with a crawler: the crawler pages are flagged, the two students on the same shared page are not.
  const rows = [...burst(), ev(10, '/shared.html'), ev(12, '/shared.html')];
  assert.equal(day(rows).excluded, 12);
});

test('too few devices or too few distinct pages is not a burst', () => {
  assert.equal(day(burst().slice(0, DEFAULTS.minDevices - 1)).excluded, 0);
  assert.equal(day(burst().slice(0, DEFAULTS.minDevices)).excluded, DEFAULTS.minDevices);
});

test('referrers, campaign tags, sign-in, engagement, repeat and returning visits are preserved', () => {
  const keep = [
    ev(1, '/r.html', { props: { referrer_host: 'www.reddit.com' } }),
    ev(2, '/u.html', { utm_source: 'whatsapp' }),
    ev(3, '/m.html', { utm_medium: 'social' }),
    ev(4, '/c.html', { utm_campaign: 'dec' }),
    ev(5, '/f.html', { ref: 'share' }),
    ev(6, '/s.html', { user_id: '00000000-0000-4000-8000-000000000001' }),
    ev(7, '/l.html', { logged: true }),
  ];
  const engaged = ev(8, '/e.html', { device_id: 'engaged' });
  const twoPages = ev(9, '/p1.html', { device_id: 'two-pages' });
  const returning = ev(10, '/ret.html', { device_id: 'returning' });
  const rows = [...burst(), ...keep, engaged, { ...engaged, name: 'save_success' }, twoPages, { ...twoPages, path: '/p2.html' },
    returning, { ...returning, created_at: '2030-01-03T05:00:00.000Z' }];
  const flagged = burstDevices(rows);
  for (const d of [...keep.map(k => k.device_id), 'engaged', 'two-pages', 'returning']) assert.ok(!flagged.has(d), d);
  assert.equal(flagged.size, 12);
});

test('bot and internal events are outside the baseline and never flagged', () => {
  const rows = [...burst().map(r => ({ ...r, props: { bot: true } })), ev(1, '/x.html', { props: { internal: true } })];
  assert.deepEqual(dailyReport(rows), []);
});

test('reversible: disabling restores baseline, exemptions keep a device counted', () => {
  const rows = burst();
  assert.deepEqual(dailyReport(rows, { enabled: false })[0], { day: '2030-01-10', baseline: 12, filtered: 12, excluded: 0 });
  const exempt = [rows[0].device_id];
  assert.equal(dailyReport(rows, { exempt })[0].filtered, 1);
});

const HISTORY = process.env.BURST_HISTORY || '/workspace/dec29-qa/historical-events-pseudonymized.json';
test('historical pseudonymized events (Dec 21-29, 2026)', { skip: !existsSync(HISTORY) && 'no pseudonymized export available' }, () => {
  const rows = JSON.parse(readFileSync(HISTORY, 'utf8'));
  const report = Object.fromEntries(dailyReport(rows).map(r => [r.day, [r.baseline, r.filtered]]));
  assert.deepEqual(report, {
    '2026-12-21': [3, 3], '2026-12-22': [1, 1], '2026-12-23': [3, 3], '2026-12-24': [6, 6], '2026-12-25': [2, 2],
    '2026-12-26': [4, 4], '2026-12-27': [1, 1], '2026-12-28': [19, 7], '2026-12-29': [4, 4],
  });
  // Every excluded device arrived in the single Dec 28 MPCE-046 burst.
  const flagged = [...burstDevices(rows).values()];
  assert.equal(flagged.length, 12);
  assert.ok(flagged.every(f => f.day === '2026-12-28' && f.burstDevices >= 10 && f.burstPaths === f.burstDevices));
});
