// Applies every migration in supabase/migrations to a throwaway local PostgreSQL cluster (temporary directory,
// Unix socket only, removed afterwards) with stand-ins for Supabase's roles and auth.users, then checks the
// burst-filter views against burst-filter.mjs, the privileges, reversibility, and that public.events is untouched.
// Skipped when PostgreSQL server binaries are not installed (PG_BIN=/usr/lib/postgresql/<v>/bin to choose).
// Never connects to any remote database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dailyReport } from './burst-filter.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrations = path.join(here, '..', 'migrations');
const pgBin = process.env.PG_BIN || (() => {
  const base = '/usr/lib/postgresql';
  const v = existsSync(base) ? readdirSync(base).sort((a, b) => b - a).find(d => existsSync(path.join(base, d, 'bin', 'initdb'))) : null;
  return v ? path.join(base, v, 'bin') : null;
})();
const HISTORY = process.env.BURST_HISTORY || '/workspace/dec29-qa/historical-events-pseudonymized.json';
const skip = !pgBin && 'PostgreSQL server binaries not found';

let dir, sock;
const PORT = '54329';
const psql = (sql, { user = 'postgres', tuples = true } = {}) => {
  const r = spawnSync(path.join(pgBin, 'psql'), ['-h', sock, '-p', PORT, '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-X', '-q', ...(tuples ? ['-At', '-F', '|'] : [])], { input: sql, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || `psql exited ${r.status}`);
  return r.stdout.trim();
};
const uuidOf = s => { const h = createHash('md5').update(String(s)).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };

// Synthetic events: a burst, a class on one shared link, stragglers, attributed and engaged visitors.
const synthetic = () => {
  const at = s => new Date(Date.UTC(2030, 0, 10, 10, 48, 0) + s * 1000).toISOString();
  const rows = [];
  let i = 0;
  const add = (s, p, extra = {}) => rows.push({ created_at: at(s), device_id: extra.device_id || `syn-${++i}`, name: 'page_view', path: p, ref: null, utm_source: null, utm_medium: null, utm_campaign: null, logged: false, ...extra, props: extra.props || {} });
  for (let k = 0; k < 12; k++) add(k * 5, `/c/units/u-${k}.html`);
  for (let k = 0; k < 10; k++) add(3600 + k, '/shared.html');
  add(400, '/coursework.html');
  add(3, '/ref.html', { props: { referrer_host: 'l.instagram.com' } });
  add(4, '/utm.html', { utm_source: 'whatsapp' });
  add(5, '/in.html', { logged: true });
  add(6, '/save.html', { device_id: 'saver' }); add(7, '/save.html', { device_id: 'saver', name: 'save_success' });
  add(8, '/bot.html', { props: { bot: true } });
  return rows;
};

function load(rows) {
  const users = [...new Set(rows.filter(r => r.logged || r.user_id).map(r => r.device_id))];
  const data = rows.map(r => ({
    created_at: r.created_at, device_id: uuidOf(r.device_id), user_id: (r.logged || r.user_id) ? uuidOf(`user:${r.device_id}`) : null,
    session_id: uuidOf(`session:${r.device_id}`), name: r.name, path: r.path, ref: r.ref ?? null, utm_source: r.utm_source ?? null,
    utm_medium: r.utm_medium ?? null, utm_campaign: r.utm_campaign ?? null, props: r.props || {},
  }));
  const file = path.join(dir, 'events.json');
  writeFileSync(file, JSON.stringify(data));
  psql(`truncate public.events; delete from auth.users;
    ${users.length ? `insert into auth.users (id) values ${users.map(u => `('${uuidOf(`user:${u}`)}')`).join(',')};` : ''}
    \\set content \`cat ${file}\`
    insert into public.events (created_at, device_id, user_id, session_id, name, path, ref, utm_source, utm_medium, utm_campaign, props)
    select created_at, device_id, user_id, session_id, name, path, ref, utm_source, utm_medium, utm_campaign, props
    from jsonb_to_recordset(:'content'::jsonb) as x(created_at timestamptz, device_id uuid, user_id uuid, session_id uuid, name text, path text, ref text, utm_source text, utm_medium text, utm_campaign text, props jsonb);`);
}
const sqlReport = () => psql('select ist_day, baseline_dau, filtered_dau, excluded_burst_devices from analytics_private.daily_active_devices order by ist_day')
  .split('\n').filter(Boolean).map(l => { const [day, b, f, e] = l.split('|'); return { day, baseline: +b, filtered: +f, excluded: +e }; });

before(() => {
  if (skip) return;
  dir = mkdtempSync(path.join(tmpdir(), 'burst-filter-pg-'));
  sock = dir;
  execFileSync(path.join(pgBin, 'initdb'), ['-D', path.join(dir, 'data'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--no-sync'], { stdio: 'ignore' });
  execFileSync(path.join(pgBin, 'pg_ctl'), ['-D', path.join(dir, 'data'), '-o', `-k ${sock} -p ${PORT} -c listen_addresses='' -c fsync=off`, '-l', path.join(dir, 'log'), '-w', 'start'], { stdio: 'ignore' });
  // Stand-ins for Supabase: roles, auth.users, auth.uid(), and its default privileges on public.
  psql(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as 'select null::uuid';
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges grant all on tables to anon, authenticated, service_role;`);
  for (const f of readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()) psql(readFileSync(path.join(migrations, f), 'utf8'), { tuples: false });
  psql('grant all on all tables in schema public to service_role;');
});
after(() => {
  if (skip || !dir) return;
  try { execFileSync(path.join(pgBin, 'pg_ctl'), ['-D', path.join(dir, 'data'), '-m', 'immediate', 'stop'], { stdio: 'ignore' }); } catch {}
  rmSync(dir, { recursive: true, force: true });
});

test('SQL report equals the offline report on synthetic events', { skip }, () => {
  const rows = synthetic();
  load(rows);
  assert.deepEqual(sqlReport(), dailyReport(rows));
  assert.deepEqual(sqlReport(), [{ day: '2030-01-10', baseline: 27, filtered: 15, excluded: 12 }]);
});

test('SQL report equals the offline report on historical pseudonymized events', { skip: skip || (!existsSync(HISTORY) && 'no pseudonymized export available') }, () => {
  const rows = JSON.parse(readFileSync(HISTORY, 'utf8'));
  load(rows);
  const got = sqlReport();
  assert.deepEqual(got, dailyReport(rows));
  assert.deepEqual(got.find(r => r.day === '2026-12-28'), { day: '2026-12-28', baseline: 19, filtered: 7, excluded: 12 });
});

test('reversible: disable, exempt, re-enable; raw events untouched; no triggers', { skip }, () => {
  load(synthetic());
  const fingerprint = () => psql('select count(*), md5(string_agg(e::text, \',\' order by id)) from public.events e');
  const before = fingerprint();
  psql('update analytics_private.burst_filter_settings set enabled = false');
  assert.deepEqual(sqlReport()[0], { day: '2030-01-10', baseline: 27, filtered: 27, excluded: 0 });
  psql('update analytics_private.burst_filter_settings set enabled = true');
  const one = psql('select device_id from analytics_private.burst_devices order by at limit 1');
  psql(`insert into analytics_private.burst_filter_exemptions (device_id, note) values ('${one}', 'test')`);
  assert.equal(sqlReport()[0].filtered, 16);
  psql('truncate analytics_private.burst_filter_exemptions');
  assert.equal(sqlReport()[0].filtered, 15);
  assert.equal(fingerprint(), before);
  assert.equal(psql("select count(*) from pg_trigger where tgrelid = 'public.events'::regclass and not tgisinternal"), '0');
});

test('private: anon and authenticated cannot use the schema or any new object', { skip }, () => {
  const objects = psql("select c.oid::regclass from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'analytics_private' and c.relkind in ('r','v')").split('\n');
  assert.equal(objects.length, 5);
  for (const role of ['anon', 'authenticated', 'public']) {
    assert.equal(psql(`select has_schema_privilege('${role}', 'analytics_private', 'usage')`), 'f', role);
    for (const o of objects) assert.equal(psql(`select has_table_privilege('${role}', '${o}', 'select') or has_table_privilege('${role}', '${o}', 'insert') or has_table_privilege('${role}', '${o}', 'update')`), 'f', `${role} ${o}`);
  }
  for (const role of ['anon', 'authenticated']) assert.throws(() => psql(`set role ${role}; select * from analytics_private.daily_active_devices`), /permission denied/);
  assert.match(psql('set role service_role; select count(*) from analytics_private.daily_active_devices'), /^\d+$/);
});
