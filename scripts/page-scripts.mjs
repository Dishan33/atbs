// Script-tag rules shared by the release build (build-site.mjs). Every function is
// idempotent: Vercel re-runs the build on already-built output.

// Pages never include supabase-js; supabase-client.js loads it on demand.
export const SUPABASE_LIBRARY = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
const LIBRARY_TAG = /[ \t]*<script\b[^>]*\bsrc\s*=\s*["']https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2[^"']*["'][^>]*>\s*<\/script>[ \t]*\r?\n?/gi;

// Shared scripts every page needs, in dependency order.
export const SHARED_SCRIPTS = ['supabase-client.js', 'app-auth.js', 'course-registry.js', 'common-chrome.js'];

// Inline calls into study-progress.js. That file is deferred, so the calls are
// queued and run by it (see the end of study-progress.js).
const PROGRESS_INIT = /\bwindow\.init(?:Study|Flashcard|Home)Progress\b/;
export const queueInit = code => `(window.mapcInit = window.mapcInit || []).push(function () {\n${code}\n});`;

// Vercel Web Analytics (static snippet; cookieless). Records only once enabled for the project.
export const VERCEL_ANALYTICS = '<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script><script defer src="/_vercel/insights/script.js"></script>';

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
