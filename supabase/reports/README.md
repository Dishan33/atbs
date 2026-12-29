# Daily active devices and the crawler-burst filter (private)

Private analytics notes. Everything under `supabase/` stays out of the site build (`scripts/build-site.mjs` copies an explicit allowlist into `dist/`, and `supabase/` is not on it). Do not paste exported events or device IDs into this repository.

## Definitions

- **Baseline DAU**: distinct `device_id` per IST day among `public.events` whose `props.bot` and `props.internal` are not true. This is the old number. It stays available as a column.
- **Filtered DAU**: baseline DAU without the devices in `analytics_private.burst_devices`.

A device is excluded only when **all** of these hold:

1. Its whole history in `public.events` is one `page_view`. That means one page, no save, bookmark, sign-in or feedback events, and no second visit. If the device ever comes back, it is no longer excluded, including for the earlier day.
2. It is not signed in (`user_id` is null). It has no `ref`, `utm_source`, `utm_medium`, `utm_campaign` or `props.referrer_host`.
3. It is not already marked bot or internal, and it is not in `analytics_private.burst_filter_exemptions`.
4. Within ±`window_seconds` (60) of it, at least `min_devices` (6) such devices arrived, on at least `min_distinct_paths` (6) different paths.
5. No other such device in that window opened the same path. Several people opening one shared link count as real visitors.

This picks up a crawler that loads many different pages within about a minute, starting a new device each time. It keeps isolated one-page visits, single visits spread over hours, groups that open the same shared link, and anyone with a referrer, a campaign tag, a sign-in, a save or a second page.

Migration: `supabase/migrations/20261229090000_analytics_burst_filter.sql`. It adds the private schema `analytics_private` with:

- the settings table `burst_filter_settings`
- the exemptions table `burst_filter_exemptions`
- the views `burst_candidates`, `burst_devices` and `daily_active_devices`

It is read-only over `public.events`: no updates, deletes or triggers. The schema and all its objects are revoked from `public`, `anon` and `authenticated` (default privileges included). Only `service_role` and the SQL editor can read them. The schema is not one of the API-exposed schemas.

## Daily report (Supabase SQL editor)

```sql
select ist_day, baseline_dau, filtered_dau, excluded_burst_devices
from analytics_private.daily_active_devices
where ist_day >= (now() at time zone 'Asia/Kolkata')::date - 14
order by ist_day;
```

`baseline_dau` holds the unfiltered numbers. To list why a day lost devices (path and burst size, no other data):

```sql
select ist_day, at at time zone 'Asia/Kolkata' as at_ist, path, burst_devices, burst_paths
from analytics_private.burst_devices order by at;
```

## Reverse or tune

```sql
-- Turn the filter off (filtered_dau = baseline_dau again) or back on
update analytics_private.burst_filter_settings set enabled = false, updated_at = now();
update analytics_private.burst_filter_settings set enabled = true,  updated_at = now();

-- Always count one device (for example a student you have confirmed)
insert into analytics_private.burst_filter_exemptions (device_id, note) values ('<device uuid>', 'confirmed student');
delete from analytics_private.burst_filter_exemptions where device_id = '<device uuid>';

-- Make it stricter or looser
update analytics_private.burst_filter_settings set window_seconds = 60, min_devices = 6, min_distinct_paths = 6, updated_at = now();
```

To remove the filter entirely, run `drop schema analytics_private cascade;`. Nothing else depends on it, and `public.events` is unaffected.

## Offline equivalent and tests

- `node supabase/reports/burst-filter.mjs <events.json> [--off] [--exempt <device_id>]` prints the same per-day table from an exported events file. It never prints device IDs.
- `npm run test:analytics` runs the unit tests (synthetic cases) and a SQL test. The SQL test applies every migration to a throwaway local PostgreSQL cluster and checks that the views match the offline report, that the filter is reversible, that the views are private, and that `public.events` is untouched. It is skipped when PostgreSQL is not installed. Both tests also check against a pseudonymized export when `BURST_HISTORY=<file>` points to one, and skip that check otherwise.

Effect on the pseudonymized history (Dec 21–29, 2026, IST): every day stays the same except Dec 28, which goes from 19 to 7. The 12 excluded devices are the MPCE-046 unit and cheat-sheet views between 16:18:19 and 16:19:20. The MPC-004 view at 16:24:25 and the `/coursework.html` view at 16:25:29 still count, and so do the four `/assignments.html` visits on Dec 29.

## Other reporting

`public.funnel_activation` (20261214074059_events.sql) groups every device, including bot and internal events. It never matched the DAU numbers, and it has not been changed. When you read cohort sizes from it, compare them against `analytics_private.daily_active_devices`.
