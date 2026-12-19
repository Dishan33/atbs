// Preserve the earlier reading-guide address as a route to the full course.
// Carry referral/campaign tags and the internal test flag so usage attribution survives the redirect.
(() => {
  const params = new URLSearchParams(location.search);
  // Mirrors usage.js: store first-touch attribution in the tab session (igknow-utm-v1) and apply ?internal=
  // before redirecting. Skipped under Do Not Track, Global Privacy Control or the local opt-out.
  try {
    const dnt = [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack].some(v => ['1', 'yes'].includes(String(v ?? '').toLowerCase()));
    if (!dnt && navigator.globalPrivacyControl !== true && localStorage.getItem('igknow-usage-optout') !== '1') {
      const internal = params.get('internal');
      if (internal === '1') localStorage.setItem('igknow-internal', '1');
      else if (internal === '0') localStorage.removeItem('igknow-internal');
      if (sessionStorage.getItem('igknow-utm-v1') === null) {
        const tag = k => { const v = (params.get(k) || '').trim(); return v ? v.slice(0, 60) : null; };
        let referrer_host = null;
        try {
          const host = document.referrer ? new URL(document.referrer).hostname.toLowerCase().slice(0, 60) : '';
          if (host && host !== String(location.hostname || '').toLowerCase() && host !== 'igknow.com' && host !== 'www.igknow.com') referrer_host = host;
        } catch {}
        sessionStorage.setItem('igknow-utm-v1', JSON.stringify({ ref: tag('ref'), utm_source: tag('utm_source'), utm_medium: tag('utm_medium'), utm_campaign: tag('utm_campaign'), referrer_host, referrer_sent: false }));
      }
    }
  } catch {}
  const target = new URL('MPCE%20046%20-%20Applied%20Positive%20Psychology/MPCE046_Dashboard.html', location.href);
  ['ref', 'utm_source', 'utm_medium', 'utm_campaign', 'internal'].forEach(k => { if (params.has(k)) target.searchParams.set(k, params.get(k)); });
  location.replace(target.href);
})();
