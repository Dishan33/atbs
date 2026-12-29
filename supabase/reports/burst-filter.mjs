// Offline equivalent of supabase/migrations/20261229090000_analytics_burst_filter.sql: the same baseline DAU,
// burst rule and daily report, computed from an exported list of events. Private tooling: lives under supabase/,
// which the site build never copies to dist. See supabase/reports/README.md.
//
// Events: [{ created_at, device_id, user_id? | logged?, name, path, ref, utm_source, utm_medium, utm_campaign, props }]
// (the columns of public.events; the pseudonymized export uses logged=true instead of user_id).
//
// CLI: node supabase/reports/burst-filter.mjs <events.json> [--off] [--exempt <device_id>]...
// Prints one row per IST day (baseline DAU, filtered DAU, excluded). It never prints device IDs.

export const DEFAULTS = Object.freeze({ enabled: true, windowSeconds: 60, minDevices: 6, minDistinctPaths: 6 });

const IST_OFFSET_MS = 330 * 60 * 1000;
const toMs = value => Date.parse(String(value).replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00'));
export const istDay = value => new Date(toMs(value) + IST_OFFSET_MS).toISOString().slice(0, 10);
const isTrue = v => v === true || v === 'true';
const filled = v => v !== null && v !== undefined && String(v) !== '';
const signedIn = e => filled(e.user_id) || e.logged === true;
const botOrInternal = e => isTrue(e.props?.bot) || isTrue(e.props?.internal);
const attributed = e => [e.ref, e.utm_source, e.utm_medium, e.utm_campaign, e.props?.referrer_host].some(filled);

// Devices the burst rule can ever flag: the whole history is one unattributed, signed-out page_view.
export function burstCandidates(events, { exempt = [] } = {}) {
  const skip = new Set(exempt);
  const byDevice = new Map();
  for (const e of events) {
    const list = byDevice.get(e.device_id);
    if (list) list.push(e); else byDevice.set(e.device_id, [e]);
  }
  const out = [];
  for (const [device, list] of byDevice) {
    if (list.length !== 1 || skip.has(device)) continue;
    const [e] = list;
    if (e.name !== 'page_view' || signedIn(e) || attributed(e) || botOrInternal(e)) continue;
    out.push({ device, at: toMs(e.created_at), day: istDay(e.created_at), path: e.path });
  }
  return out.sort((a, b) => a.at - b.at);
}

// Flagged devices: Map device -> { day, burstDevices, burstPaths }.
export function burstDevices(events, options = {}) {
  const o = { ...DEFAULTS, ...options };
  const flagged = new Map();
  if (!o.enabled) return flagged;
  const cands = burstCandidates(events, o);
  const span = o.windowSeconds * 1000;
  for (const c of cands) {
    const near = cands.filter(n => n.at >= c.at - span && n.at <= c.at + span);
    const paths = new Set(near.map(n => n.path));
    const samePath = near.filter(n => n.path === c.path).length;
    if (near.length >= o.minDevices && paths.size >= o.minDistinctPaths && samePath === 1) {
      flagged.set(c.device, { day: c.day, burstDevices: near.length, burstPaths: paths.size });
    }
  }
  return flagged;
}

// [{ day, baseline, filtered, excluded }] sorted by IST day.
export function dailyReport(events, options = {}) {
  const flagged = burstDevices(events, options);
  const days = new Map();
  for (const e of events) {
    if (botOrInternal(e)) continue;
    const day = istDay(e.created_at);
    if (!days.has(day)) days.set(day, new Set());
    days.get(day).add(e.device_id);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, devices]) => {
    let excluded = 0;
    for (const d of devices) if (flagged.get(d)?.day === day) excluded++;
    return { day, baseline: devices.size, filtered: devices.size - excluded, excluded };
  });
}

const isMain = import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const { readFileSync } = await import('node:fs');
  const args = process.argv.slice(2);
  const file = args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--exempt');
  if (!file) { console.error('usage: node supabase/reports/burst-filter.mjs <events.json> [--off] [--exempt <device_id>]...'); process.exit(2); }
  const exempt = args.flatMap((a, i) => (a === '--exempt' && args[i + 1] ? [args[i + 1]] : []));
  const rows = dailyReport(JSON.parse(readFileSync(file, 'utf8')), { enabled: !args.includes('--off'), exempt });
  console.log('ist_day     baseline_dau  filtered_dau  excluded_burst_devices');
  for (const r of rows) console.log(`${r.day}  ${String(r.baseline).padStart(12)}  ${String(r.filtered).padStart(12)}  ${String(r.excluded).padStart(22)}`);
}
