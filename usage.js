// First-party, privacy-safe usage events posted directly to Supabase PostgREST without loading supabase-js.
// Skips framed/embedded views (matching the Vercel Web Analytics rule), honours Do Not Track,
// Global Privacy Control and the local opt-out key (igknow-usage-optout=1), and fails silently.
(() => {
  try { if (window.self !== window.top) return; } catch { return; }

  const DEVICE_KEY = 'igknow-device-id';
  const SESSION_KEY = 'igknow-session-id';
  const UTM_KEY = 'igknow-utm-v1';
  const OPTOUT_KEY = 'igknow-usage-optout';
  const INTERNAL_KEY = 'igknow-internal';
  const SAME_SITE_HOSTS = new Set(['igknow.com', 'www.igknow.com']);
  // "bot" anywhere except after "cu": the Android phone brand CUBOT ("Android 11; CUBOT KINGKONG 5")
  // is a real visitor. Written as (?:^u?|[^u]|[^c]u)bot rather than the lookbehind (?<!cu)bot, which
  // is a syntax error in Safari before 16.4 and would stop this whole script from loading there.
  const BOT_UA_RE = /HeadlessChrome|Headless|PhantomJS|Playwright|Puppeteer|Lighthouse|(?:^u?|[^u]|[^c]u)bot|crawl|spider/i;
  // Named crawlers and fetchers seen in the edge logs or documented by their operators. Each token is a
  // product name that no browser UA contains (Yandex only with a crawler suffix: the Yandex app and
  // browser are real visitors). Several are also caught by "bot"/"spider" above; listed so the intent
  // survives if that generic rule is ever narrowed.
  const CRAWLER_UA_RE = /\b(?:GoogleOther|Google-InspectionTool|Storebot-Google|meta-webindexer|meta-externalagent|facebookexternalhit|bingpreview|DuckDuckBot|Yandex(?:[A-Za-z]*Bot|Images|Metrika|Favicons|Video|Media)|Baiduspider|Bytespider|Applebot|GPTBot|ClaudeBot|CCBot|PerplexityBot)\b/i;
  // Names added to the events_name_check constraint by later migrations, one group per migration:
  //   supabase/migrations/20261220090000_events_save_feedback_names.sql
  //   supabase/migrations/20261224090000_events_signin_prompt_dismissed.sql
  //   supabase/migrations/20270101090000_events_save_prompt_shown.sql
  // Each group is posted in its own request so that, until its migration is applied, a rejected insert
  // never takes established events (or another group's events) in the same batch down with it.
  const NEWER_NAME_GROUPS = [
    ['save_click', 'save_success', 'feedback_open', 'feedback_submit'],
    ['sign_in_prompt_dismissed'],
    ['save_prompt_shown'],
  ];
  const NEWER_NAMES = new Set(NEWER_NAME_GROUPS.flat());
  const ALLOWED = new Set([
    'page_view',
    'progress_save',
    'bookmark',
    'share_click',
    'sign_in_start',
    'sign_in_complete',
    'feedback_shown',
    'feedback_submitted',
    'feedback_dismissed',
    'sign_in_prompt_shown',
    'sign_in_prompt_clicked',
    'post_exam_link_click',
    'save_click',
    'save_success',
    'feedback_open',
    'feedback_submit',
    'sign_in_prompt_dismissed',
    'save_prompt_shown',
  ]);
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const PROP_KEY_RE = /^[a-z0-9_]{1,32}$/i;
  const FLUSH_DELAY_MS = 2000;
  const MAX_BATCH = 10;

  let queue = [];
  let timer = null;
  let memDeviceId = null;
  let memSessionId = null;

  function hasPrivacySignal() {
    try {
      const signals = [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack];
      if (signals.some(v => { const s = String(v ?? '').toLowerCase(); return s === '1' || s === 'yes'; })) return true;
      if (navigator.globalPrivacyControl === true) return true;
    } catch {}
    return false;
  }

  function isOptedOut() {
    try { return localStorage.getItem(OPTOUT_KEY) === '1'; } catch { return false; }
  }

  const isDisabled = () => hasPrivacySignal() || isOptedOut();

  function makeUuid() {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
      if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        const b = new Uint8Array(16);
        crypto.getRandomValues(b);
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        const hex = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      }
    } catch {}
    return null;
  }

  function getDeviceId() {
    try {
      const saved = localStorage.getItem(DEVICE_KEY);
      if (saved && UUID_RE.test(saved)) return saved;
      const fresh = makeUuid();
      if (fresh) { localStorage.setItem(DEVICE_KEY, fresh); return fresh; }
    } catch {}
    if (!memDeviceId) memDeviceId = makeUuid();
    return memDeviceId;
  }

  function getSessionId() {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);
      if (saved && UUID_RE.test(saved)) return saved;
      const fresh = makeUuid();
      if (fresh) { sessionStorage.setItem(SESSION_KEY, fresh); return fresh; }
    } catch {}
    if (!memSessionId) memSessionId = makeUuid();
    return memSessionId;
  }

  const cleanTag = value => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed ? trimmed.slice(0, 60) : null;
  };

  const ATTR_FIELDS = ['ref', 'utm_source', 'utm_medium', 'utm_campaign'];

  function urlAttribution() {
    const params = new URLSearchParams(location.search);
    const attr = {};
    for (const k of ATTR_FIELDS) attr[k] = cleanTag(params.get(k));
    return attr;
  }

  const hasTags = attr => ATTR_FIELDS.some(k => attr[k]);

  // Hostname only (never the full URL or path) of an external referrer; null when empty or same-site.
  function externalReferrerHost() {
    try {
      if (!document.referrer) return null;
      const host = new URL(document.referrer).hostname.toLowerCase().slice(0, 60);
      if (!host || host === String(location.hostname || '').toLowerCase() || SAME_SITE_HOSTS.has(host)) return null;
      return host;
    } catch {
      return null;
    }
  }

  function readSessionEntry() {
    try {
      const raw = sessionStorage.getItem(UTM_KEY);
      if (raw === null) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  function writeSessionEntry(entry) {
    try { sessionStorage.setItem(UTM_KEY, JSON.stringify(entry)); } catch {}
  }

  // First-touch attribution per tab session: read from URL on landing, never strip query params.
  // The external referrer hostname is captured in the same entry when it is first created.
  function getAttribution() {
    const empty = { ref: null, utm_source: null, utm_medium: null, utm_campaign: null };
    try {
      let entry = readSessionEntry();
      if (!entry) {
        entry = { ...urlAttribution(), referrer_host: externalReferrerHost(), referrer_sent: false };
        writeSessionEntry(entry);
      } else {
        const saved = {};
        for (const k of ATTR_FIELDS) saved[k] = cleanTag(entry[k]);
        // A saved all-null attribution adopts tags from the current URL (e.g. carried over a redirect).
        if (!hasTags(saved)) {
          const fromUrl = urlAttribution();
          if (hasTags(fromUrl)) { entry = { ...entry, ...fromUrl }; writeSessionEntry(entry); }
        }
      }
      const attr = {};
      for (const k of ATTR_FIELDS) attr[k] = cleanTag(entry[k]);
      return attr;
    } catch {
      return empty;
    }
  }

  // Referrer hostname for the first page_view of the tab session only; marked as sent afterwards.
  function takeReferrerHost() {
    const entry = readSessionEntry();
    if (!entry || entry.referrer_sent) return null;
    const host = typeof entry.referrer_host === 'string' && entry.referrer_host ? entry.referrer_host.slice(0, 60) : null;
    writeSessionEntry({ ...entry, referrer_sent: true });
    return host;
  }

  function isInternal() {
    try { return localStorage.getItem(INTERNAL_KEY) === '1'; } catch { return false; }
  }

  // Local builds (QA runs open dist/ on localhost or 127.0.0.1, or from file:) and every *.vercel.app
  // host (preview deploys and the noindex mirrors) ship this file and post to production: flag them
  // as internal for this page only, without touching the persisted ?internal=1 flag.
  function detectInternalHost() {
    try {
      if (location.protocol === 'file:') return true;
      const host = String(location.hostname || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
      if (!host) return true;
      if (host === 'localhost' || host.endsWith('.localhost')) return true;
      if (/^127(?:\.\d{1,3}){3}$/.test(host) || host === '0.0.0.0' || host === '::1') return true;
      return host.endsWith('.vercel.app');
    } catch {
      return false;
    }
  }
  const IS_INTERNAL_HOST = detectInternalHost();

  function detectBot() {
    try {
      if (navigator.webdriver === true) return true;
      const ua = String(navigator.userAgent || '');
      return BOT_UA_RE.test(ua) || CRAWLER_UA_RE.test(ua);
    } catch {
      return false;
    }
  }
  const IS_BOT = detectBot();

  // Explicit test-traffic flag: ?internal=1 sets it, ?internal=0 clears it. Only called when tracking is enabled.
  function applyInternalParam() {
    try {
      const v = new URLSearchParams(location.search).get('internal');
      if (v === '1') localStorage.setItem(INTERNAL_KEY, '1');
      else if (v === '0') localStorage.removeItem(INTERNAL_KEY);
    } catch {}
  }

  // Merged after cleanProps: never dropped by its size check and never overridden by caller props.
  function systemProps(name) {
    const out = {};
    if (name === 'page_view') {
      const host = takeReferrerHost();
      if (host) out.referrer_host = host;
    }
    if (IS_INTERNAL_HOST || isInternal()) out.internal = true;
    if (IS_BOT) out.bot = true;
    return out;
  }

  // Read signed-in user id + JWT from the saved Supabase session without loading supabase-js.
  function getAuthSession(cfg) {
    try {
      const key = cfg?.sessionKey;
      if (!key) return null;
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const session = JSON.parse(raw);
      const token = session?.access_token;
      const userId = session?.user?.id;
      if (typeof token !== 'string' || !token || typeof userId !== 'string' || !UUID_RE.test(userId)) return null;
      if (session.expires_at && Number(session.expires_at) * 1000 <= Date.now() + 60000) return null;
      return { token, userId };
    } catch {
      return null;
    }
  }

  function cleanProps(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
    const out = {};
    try {
      for (const [key, value] of Object.entries(input)) {
        if (!PROP_KEY_RE.test(key) || value === null || value === undefined) continue;
        if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
          out[key] = value;
        } else if (typeof value === 'string') {
          const v = value.trim().slice(0, 60);
          if (v && !v.includes('@')) out[key] = v;
        }
      }
      if (JSON.stringify(out).length > 900) return {};
    } catch {
      return {};
    }
    return out;
  }

  function flush(drain = false) {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!queue.length) return;
    if (isDisabled()) { queue = []; return; }
    const cfg = window.MapcSupabase;
    if (!cfg?.url || !cfg?.key || typeof fetch !== 'function') { queue = []; return; }
    do {
      const batch = queue.splice(0, MAX_BATCH);
      const auth = getAuthSession(cfg);
      const headers = {
        'Content-Type': 'application/json',
        'apikey': cfg.key,
        'Prefer': 'return=minimal',
      };
      if (auth) headers.Authorization = `Bearer ${auth.token}`;
      const payload = batch.map(row => ({
        ...row,
        user_id: auth ? (row.user_id && row.user_id === auth.userId ? row.user_id : auth.userId) : null,
      }));
      const groups = [payload.filter(row => !NEWER_NAMES.has(row.name)), ...NEWER_NAME_GROUPS.map(names => payload.filter(row => names.includes(row.name)))];
      for (const rows of groups) {
        if (!rows.length) continue;
        try {
          fetch(`${cfg.url}/rest/v1/events`, {
            method: 'POST',
            headers,
            body: JSON.stringify(rows),
            keepalive: true,
            mode: 'cors',
            credentials: 'omit',
          }).catch(() => {});
        } catch {}
      }
    } while (drain && queue.length);
    if (queue.length) schedule();
  }

  function schedule() {
    if (timer) return;
    timer = setTimeout(flush, FLUSH_DELAY_MS);
  }

  function track(name, props) {
    try {
      if (isDisabled() || !ALLOWED.has(name)) return;
      const deviceId = getDeviceId();
      const sessionId = getSessionId();
      if (!deviceId || !sessionId) return;
      const attr = getAttribution();
      const auth = getAuthSession(window.MapcSupabase);
      const path = String(location.pathname || '/').slice(0, 300);
      queue.push({
        device_id: deviceId,
        session_id: sessionId,
        user_id: auth ? auth.userId : null,
        name,
        path,
        ref: attr.ref,
        utm_source: attr.utm_source,
        utm_medium: attr.utm_medium,
        utm_campaign: attr.utm_campaign,
        props: { ...cleanProps(props), ...systemProps(name) },
      });
      if (name === 'sign_in_start' || name === 'sign_in_prompt_clicked' || name === 'post_exam_link_click' || queue.length >= MAX_BATCH) flush();
      else schedule();
    } catch {}
  }

  function setOptOut(optOut) {
    try {
      if (optOut) {
        localStorage.setItem(OPTOUT_KEY, '1');
        localStorage.removeItem(DEVICE_KEY);
        sessionStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(UTM_KEY);
        queue = [];
        if (timer) { clearTimeout(timer); timer = null; }
      } else {
        localStorage.removeItem(OPTOUT_KEY);
      }
    } catch {}
  }

  window.igkTrack = track;
  window.igkUsage = { isDisabled, isOptedOut, hasPrivacySignal, setOptOut, getDeviceId: () => (isDisabled() ? null : getDeviceId()) };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush(true);
  });
  addEventListener('pagehide', () => flush(true));

  if (!isDisabled()) {
    applyInternalParam();
    track('page_view');
  }
})();
