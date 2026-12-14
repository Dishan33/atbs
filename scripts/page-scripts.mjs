// Script-tag rules shared by the release build (build-site.mjs). Every function is
// idempotent: Vercel re-runs the build on already-built output.

// Pages never include supabase-js; supabase-client.js loads it on demand.
// Base of the CDN URL (the exact, pinned version is in supabase-client.js); the build fails if a page includes it.
export const SUPABASE_LIBRARY = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
const LIBRARY_TAG = /[ \t]*<script\b[^>]*\bsrc\s*=\s*["']https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2[^"']*["'][^>]*>\s*<\/script>[ \t]*\r?\n?/gi;

// Shared scripts every page needs, in dependency order.
// account-sync.js may land after study-progress.js on pages that list their own scripts; both
// files look each other up at call time, so the order between them does not matter.
export const SHARED_SCRIPTS = ['supabase-client.js', 'usage.js', 'account-sync.js', 'app-auth.js', 'course-registry.js', 'common-chrome.js', 'feedback.js'];

// Inline calls into study-progress.js. That file is deferred, so the calls are
// queued and run by it (see the end of study-progress.js).
const PROGRESS_INIT = /\bwindow\.init(?:Study|Flashcard|Home)Progress\b/;
export const queueInit = code => `(window.mapcInit = window.mapcInit || []).push(function () {\n${code}\n});`;

// Vercel Web Analytics (static snippet; cookieless). Records only once enabled for the project.
// Pages shown inside a dashboard iframe (framed, with ?embedded=1) do not load the script, so the
// embedded view is not counted as a second page view. The test is "framed", not the query string:
// many pages link to coursework.html?…&embedded=1 as normal top-level navigation, and those visits
// must still count (coursework.js likewise treats only framed ?embedded=1 views as embedded).
// The script element is created from an inline snippet with defer, so it never blocks rendering.
export const VERCEL_ANALYTICS = '<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };'
  + '(function () { if (window.self !== window.top) return;'
  + ' var s = document.createElement("script"); s.defer = true; s.src = "/_vercel/insights/script.js"; document.head.appendChild(s); })();</script>';

export function normaliseScripts(html, prefix = null) {
  html = html.replace(LIBRARY_TAG, '');
  // External classic scripts never block parsing; `defer` keeps their relative order.
  html = html.replace(/<script\b(?![^>]*\b(?:defer|async)\b)(?![^>]*\btype\s*=\s*["']module["'])(?=[^>]*\bsrc\s*=)/gi, '<script defer');
  html = html.replace(/<script>([\s\S]*?)<\/script>/gi, (tag, code) =>
    PROGRESS_INIT.test(code) && !code.includes('window.mapcInit') ? `<script>${queueInit(code.trim())}</script>` : tag);
  if (prefix === null) return html;
  const wanted = SHARED_SCRIPTS.filter(name => !html.includes(name)).map(name => `${prefix}${name}`);
  if (!wanted.length) return html;
  return html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${wanted.map(src => `<script defer src="${src}"></script>`).join('')}</body>`);
}
