// In-product feedback prompt, contextual Google sign-in prompt, and post-exam block hooks.
// Runs on top-level pages only (skips framed embeds). Never opens a card on page load; the only thing
// visible on load is the static inline sign-in entry on the landing page and hubs (setupSignInEntries).
// Posts feedback directly to Supabase PostgREST without loading supabase-js; fails gracefully.
(() => {
  try { if (window.self !== window.top) return; } catch { return; }

  const FEEDBACK_KEY = 'igknow-feedback-v1';
  const SIGNIN_KEY = 'igknow-signin-prompt-v1';
  const SIGNIN_SESSION_KEY = 'igknow-signin-prompt-session'; // sessionStorage: the card already showed in this tab session
  const DEVICE_KEY = 'igknow-device-id';
  const OPTOUT_KEY = 'igknow-usage-optout';
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const DAY_MS = 24 * 60 * 60 * 1000;
  const FEEDBACK_COOLDOWN_MS = 14 * DAY_MS;
  const FEEDBACK_DISMISS_MS = 30 * DAY_MS;
  const SIGNIN_DISMISS_MS = 7 * DAY_MS;
  const SUBMIT_TIMEOUT_MS = 8000;
  const FLASHCARD_TRIGGER_COUNT = 3;

  const MISSING_OPTIONS = [
    ['bapch_notes', 'BA Psychology notes'],
    ['flashcards', 'Flashcards'],
    ['answer_banks', 'Answer banks or model answers'],
    ['mock_tests', 'Mock tests'],
    ['hindi', 'Hindi'],
    ['other', 'Other'],
  ];
  const VALID_MISSING = new Set(MISSING_OPTIONS.map(([k]) => k));

  let flashcardRatings = 0;
  let submittedThisSession = false;
  let signinShownThisSession = false;
  let signinTrigger = null;
  let activePrompt = null; // 'feedback' | 'signin' | null
  let activeNode = null;
  let prevFocus = null;
  let feedbackStep = null; // 'ask' | 'follow_up' | 'thanks' | null
  let autoCloseTimer = null;
  let liveRegion = null;

  function readJSON(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }

  function track(name, props) {
    try {
      if (typeof window.igkTrack === 'function') window.igkTrack(name, props);
    } catch {}
  }

  function isTrackingDisabled() {
    try {
      if (typeof window.igkUsage?.isDisabled === 'function') return !!window.igkUsage.isDisabled();
      const signals = [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack];
      if (signals.some(v => { const s = String(v ?? '').toLowerCase(); return s === '1' || s === 'yes'; })) return true;
      if (navigator.globalPrivacyControl === true) return true;
      if (localStorage.getItem(OPTOUT_KEY) === '1') return true;
    } catch {}
    return false;
  }

  function getDeviceId() {
    if (isTrackingDisabled()) return null;
    try {
      if (typeof window.igkUsage?.getDeviceId === 'function') {
        const id = window.igkUsage.getDeviceId();
        return typeof id === 'string' && UUID_RE.test(id) ? id : null;
      }
      const saved = localStorage.getItem(DEVICE_KEY);
      return saved && UUID_RE.test(saved) ? saved : null;
    } catch {
      return null;
    }
  }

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

  function isSignedIn() {
    try {
      if (window.MapcAuth?.getUser?.()) return true;
      if (getAuthSession(window.MapcSupabase)) return true;
    } catch {}
    return false;
  }

  function isAuthResolving() {
    try {
      if (window.MapcAuth && !window.MapcAuth.isReady?.() && window.MapcSupabase?.hasSavedSession?.()) return true;
    } catch {}
    return false;
  }

  function recordSignedIn() {
    const st = readJSON(SIGNIN_KEY);
    if (!st.signedInAt) {
      writeJSON(SIGNIN_KEY, { ...st, signedInAt: Date.now() });
    }
  }

  function sanitiseText(raw, maxLen) {
    if (typeof raw !== 'string') return null;
    const cleaned = raw
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen)
      .trim();
    return cleaned || null;
  }

  function detectProgramme() {
    const p = decodeURIComponent(location.pathname || '/');
    if (p.startsWith('/ba-psychology/')) return 'bapch';
    if (p.startsWith('/ma-english/')) return 'meg';
    if (
      p.startsWith('/mapc/') ||
      /^\/MPC(?:E)?[\s%-]?\d/i.test(p) ||
      /^\/(?:coursework|assignments|practical-work|positive-psychology|statistics-)/i.test(p)
    ) {
      return 'mapc';
    }
    return 'other';
  }

  function detectCourse() {
    try {
      const fromBody = document.body?.dataset?.course;
      const fromQuery = new URLSearchParams(location.search).get('course');
      const fromList = document.querySelector('[data-checklist]')?.dataset?.checklist;
      const p = decodeURIComponent(location.pathname || '/');
      const fromPath = p.match(/\b(MPCE?-?\s?\d{3}|BPCC-?\d{3}|BPCE-?\d{3}|MEG-?\d{2,3})\b/i)?.[1];
      const raw = fromBody || fromQuery || fromList || fromPath || '';
      const clean = String(raw).replace(/\s+/g, '').trim().toUpperCase().slice(0, 20);
      return clean || null;
    } catch {
      return null;
    }
  }

  function announceGlobal(text) {
    if (!document.body) return;
    if (!liveRegion) {
      liveRegion = document.createElement('div');
      liveRegion.className = 'visually-hidden';
      liveRegion.setAttribute('role', 'status');
      liveRegion.setAttribute('aria-live', 'polite');
      document.body.append(liveRegion);
    }
    liveRegion.textContent = '';
    setTimeout(() => { liveRegion.textContent = text; }, 40);
  }

  function shownThisTabSession() {
    try { return sessionStorage.getItem(SIGNIN_SESSION_KEY) === '1'; } catch { return false; }
  }

  function canShowSignIn() {
    if (activePrompt !== null || signinShownThisSession || shownThisTabSession()) return false;
    if (isSignedIn() || isAuthResolving()) return false;
    if (typeof window.MapcAuth?.signIn !== 'function') return false;
    const st = readJSON(SIGNIN_KEY);
    if (st.signedInAt) return false;
    if (st.dismissedAt && Date.now() - Number(st.dismissedAt) < SIGNIN_DISMISS_MS) return false;
    return true;
  }

  function canShowFeedback({ explicit = false } = {}) {
    if (activePrompt === 'signin') return false;
    if (submittedThisSession) return false;
    if (explicit) return true;
    if (activePrompt !== null) return false;
    const st = readJSON(FEEDBACK_KEY);
    if (st.submittedAt) return false;
    if (st.dismissedAt && Date.now() - Number(st.dismissedAt) < FEEDBACK_DISMISS_MS) return false;
    if (st.lastShown && Date.now() - Number(st.lastShown) < FEEDBACK_COOLDOWN_MS) return false;
    return true;
  }

  function clearAutoClose() {
    if (autoCloseTimer) {
      clearTimeout(autoCloseTimer);
      autoCloseTimer = null;
    }
  }

  function closePrompt({ restoreFocus = true } = {}) {
    clearAutoClose();
    const target = prevFocus;
    if (activeNode) {
      activeNode.remove();
      activeNode = null;
    }
    activePrompt = null;
    feedbackStep = null;
    prevFocus = null;
    if (restoreFocus && target && target.isConnected && typeof target.focus === 'function') {
      try { target.focus(); } catch {}
    }
  }

  // method: 'close' (× button) | 'not_now' | 'escape'. The 7-day dismissal stays in localStorage; the
  // once-per-tab-session flag was already set when the card opened.
  function dismissSignIn(method) {
    const st = readJSON(SIGNIN_KEY);
    writeJSON(SIGNIN_KEY, { ...st, dismissedAt: Date.now() });
    track('sign_in_prompt_dismissed', { trigger: signinTrigger || 'unknown', method });
    signinTrigger = null;
    closePrompt({ restoreFocus: true });
  }

  function dismissFeedback() {
    const step = feedbackStep;
    if (step === 'ask' || step === 'follow_up') {
      const st = readJSON(FEEDBACK_KEY);
      writeJSON(FEEDBACK_KEY, { ...st, dismissedAt: Date.now() });
      track('feedback_dismissed', { step });
    }
    closePrompt({ restoreFocus: true });
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function focusHeading(heading) {
    if (!heading) return;
    try { heading.focus({ preventScroll: true }); } catch { try { heading.focus(); } catch {} }
  }

  // ---------- Contextual sign-in prompt ----------
  // How many pixels of `target` the card covers vertically (0 when they do not overlap).
  function coveredBy(card, target) {
    const a = card.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    return Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  }

  // The card sits at the bottom of the viewport. If it would cover the control that was just used (and
  // its "Saved on this device" status line), move it to the top when that covers less.
  function placeClearOf(card, anchor) {
    if (!(anchor instanceof Element) || !anchor.isConnected) return;
    const target = anchor.querySelector('.unit-progress-row') || anchor;
    const atBottom = coveredBy(card, target);
    if (!atBottom) return;
    card.classList.add('igk-prompt--top');
    if (coveredBy(card, target) >= atBottom) card.classList.remove('igk-prompt--top');
  }

  function openSignInPrompt(trigger, { returnFocus = null, anchor = null } = {}) {
    if (!document.body || !canShowSignIn()) return;
    prevFocus = returnFocus instanceof HTMLElement && returnFocus.isConnected ? returnFocus
      : document.activeElement instanceof HTMLElement ? document.activeElement : null;
    activePrompt = 'signin';
    signinShownThisSession = true;
    signinTrigger = trigger;
    try { sessionStorage.setItem(SIGNIN_SESSION_KEY, '1'); } catch {}

    const card = el('aside', 'igk-prompt igk-signin-card');
    card.setAttribute('role', 'region');
    card.setAttribute('aria-labelledby', 'igk-si-heading');

    const head = el('div', 'igk-prompt-head');
    const heading = el('h2', 'igk-prompt-title', 'Saved on this device.');
    heading.id = 'igk-si-heading';
    heading.tabIndex = -1;

    const closeBtn = el('button', 'igk-prompt-close', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Dismiss sign-in prompt');
    closeBtn.addEventListener('click', () => dismissSignIn('close'));

    head.append(heading, closeBtn);

    const body = el('p', 'igk-prompt-body', 'Sign in with Google to keep your progress on every device.');

    const actions = el('div', 'igk-prompt-actions');
    const signInBtn = el('button', 'igk-prompt-btn igk-prompt-primary', 'Sign in with Google');
    signInBtn.type = 'button';
    const notNowBtn = el('button', 'igk-prompt-btn igk-prompt-secondary', 'Not now');
    notNowBtn.type = 'button';

    const status = el('p', 'igk-prompt-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    signInBtn.addEventListener('click', async () => {
      track('sign_in_prompt_clicked', { trigger });
      if (typeof window.MapcAuth?.signIn === 'function') {
        signInBtn.disabled = true;
        status.textContent = 'Opening Google sign-in…';
        const ok = await window.MapcAuth.signIn({ source: 'prompt' });
        if (!ok && activeNode === card) {
          signInBtn.disabled = false;
          status.textContent = 'Sign-in is unavailable right now. Your progress stays saved on this device.';
        }
      } else {
        status.textContent = 'Sign-in is unavailable right now. Your progress stays saved on this device.';
      }
    });

    notNowBtn.addEventListener('click', () => dismissSignIn('not_now'));

    actions.append(signInBtn, notNowBtn);
    card.append(head, body, actions);
    // After "Mark unit done": a quiet link to the page that gathers it all (/my-progress.html). Not a button.
    if (trigger === 'unit_save') {
      const more = el('p', 'igk-prompt-more');
      const link = el('a', null, 'See my progress');
      link.href = '/my-progress.html';
      more.append(link);
      card.append(more);
    }
    card.append(status);
    document.body.append(card);
    activeNode = card;
    placeClearOf(card, anchor);

    track('sign_in_prompt_shown', { trigger });
    focusHeading(heading);
  }

  // ---------- Inline "Sign in with Google" entry (homepage hero, programme hubs) ----------
  // Markup ships hidden from the build (scripts/build-site.mjs ensureSignInEntry); a tiny inline script
  // right after it shows it before first paint unless a Google session is saved on this device (or the
  // page is the return from Google). This keeps it in step afterwards: hidden while signed in or when
  // sign-in is unavailable, shown once auth has resolved signed out.
  const ENTRY_UNAVAILABLE = 'Sign-in is unavailable right now. Everything still works without an account.';
  function setupSignInEntries() {
    const entries = [...document.querySelectorAll('[data-signin-entry]')];
    if (!entries.length) return;
    const available = () => typeof window.MapcAuth?.signIn === 'function' && !!window.MapcSupabase?.url;
    const paint = () => {
      const a = window.MapcAuth;
      for (const entry of entries) {
        if (!available() || a?.getUser?.()) entry.hidden = true;
        else if (a?.isReady?.()) entry.hidden = false;
      }
    };
    for (const entry of entries) {
      // Pages whose main content is rendered by script (coursework.html) name the spot to move to.
      const after = entry.getAttribute('data-signin-entry-after');
      if (after) { try { document.querySelector(after)?.after(entry); } catch {} }
      const btn = entry.querySelector('.igk-signin-entry-btn');
      const status = entry.querySelector('.igk-signin-entry-status');
      if (!btn) continue;
      btn.addEventListener('click', async () => {
        if (!available()) { if (status) status.textContent = ENTRY_UNAVAILABLE; return; }
        btn.disabled = true;
        if (status) status.textContent = 'Opening Google sign-in…';
        const ok = await window.MapcAuth.signIn({ source: 'entry' });
        if (!ok) {
          btn.disabled = false;
          if (status) status.textContent = ENTRY_UNAVAILABLE;
        }
      });
    }
    // Back from Google with the browser's back button (page restored from the back/forward cache).
    addEventListener('pageshow', event => {
      if (!event.persisted) return;
      for (const entry of entries) {
        const btn = entry.querySelector('.igk-signin-entry-btn');
        const status = entry.querySelector('.igk-signin-entry-status');
        if (btn) btn.disabled = false;
        if (status) status.textContent = '';
      }
      paint();
    });
    paint();
    try { window.MapcAuth?.onChange?.(paint); } catch {}
    try { window.MapcAuth?.whenReady?.(paint); } catch {}
  }
  setupSignInEntries();

  // ---------- In-product feedback prompt ----------
  async function submitFeedback({ helpful, missing, missingOther, comment }) {
    const cfg = window.MapcSupabase;
    if (!cfg?.url || !cfg?.key || typeof fetch !== 'function') {
      throw new Error('Supabase configuration unavailable');
    }
    const auth = getAuthSession(cfg);
    const headers = {
      'Content-Type': 'application/json',
      'apikey': cfg.key,
      'Prefer': 'return=minimal',
    };
    if (auth) headers.Authorization = `Bearer ${auth.token}`;

    const cleanMissing = Array.isArray(missing)
      ? [...new Set(missing.filter(k => VALID_MISSING.has(k)))].slice(0, 6)
      : [];
    const payload = {
      device_id: getDeviceId(),
      user_id: auth ? auth.userId : null,
      path: String(location.pathname || '/').slice(0, 300),
      programme: detectProgramme(),
      course: detectCourse(),
      helpful: Boolean(helpful),
      missing: cleanMissing,
      missing_other: cleanMissing.includes('other') ? sanitiseText(missingOther, 200) : null,
      comment: sanitiseText(comment, 300),
    };

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS) : null;
    try {
      const res = await fetch(`${cfg.url}/rest/v1/feedback`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        mode: 'cors',
        credentials: 'omit',
        signal: controller ? controller.signal : undefined,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { helpful: payload.helpful, missing: payload.missing };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function openFeedbackPrompt(trigger, { explicit = false } = {}) {
    if (!document.body) return;
    if (activePrompt === 'feedback' && activeNode) {
      focusHeading(activeNode.querySelector('#igk-fb-heading'));
      return;
    }
    if (!canShowFeedback({ explicit })) return;

    prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    activePrompt = 'feedback';
    feedbackStep = 'ask';

    const st = readJSON(FEEDBACK_KEY);
    writeJSON(FEEDBACK_KEY, { ...st, lastShown: Date.now() });
    track('feedback_shown', { trigger });
    track('feedback_open', { trigger, explicit });

    const card = el('aside', 'igk-prompt igk-feedback-card');
    card.setAttribute('role', 'region');
    card.setAttribute('aria-labelledby', 'igk-fb-heading');

    let chosenHelpful = null;

    function renderAsk() {
      feedbackStep = 'ask';
      card.replaceChildren();

      const head = el('div', 'igk-prompt-head');
      const heading = el('h2', 'igk-prompt-title', 'Was this page helpful?');
      heading.id = 'igk-fb-heading';
      heading.tabIndex = -1;

      const closeBtn = el('button', 'igk-prompt-close', '×');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Dismiss feedback');
      closeBtn.addEventListener('click', dismissFeedback);

      head.append(heading, closeBtn);

      const actions = el('div', 'igk-prompt-actions');
      const yesBtn = el('button', 'igk-prompt-btn igk-prompt-primary', 'Yes');
      yesBtn.type = 'button';
      const noBtn = el('button', 'igk-prompt-btn igk-prompt-secondary', 'No');
      noBtn.type = 'button';

      yesBtn.addEventListener('click', () => { chosenHelpful = true; renderFollowUp(); });
      noBtn.addEventListener('click', () => { chosenHelpful = false; renderFollowUp(); });

      const status = el('p', 'igk-prompt-status');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');

      actions.append(yesBtn, noBtn);
      card.append(head, actions, status);
      focusHeading(heading);
    }

    function renderFollowUp() {
      feedbackStep = 'follow_up';
      card.replaceChildren();

      const head = el('div', 'igk-prompt-head');
      const heading = el('h2', 'igk-prompt-title', 'What should we add or improve?');
      heading.id = 'igk-fb-heading';
      heading.tabIndex = -1;

      const closeBtn = el('button', 'igk-prompt-close', '×');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Dismiss feedback');
      closeBtn.addEventListener('click', dismissFeedback);
      head.append(heading, closeBtn);

      const form = el('form', 'igk-fb-form');
      form.noValidate = true;

      const fieldset = el('fieldset', 'igk-fb-fieldset');
      const legend = el('legend', 'igk-fb-legend', 'What’s missing? (optional)');
      fieldset.append(legend);

      const list = el('div', 'igk-fb-options');
      const checkboxes = [];
      let otherCheckbox = null;

      for (const [key, labelText] of MISSING_OPTIONS) {
        const row = el('label', 'igk-fb-option');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.name = 'missing';
        input.value = key;
        const span = el('span', '', labelText);
        row.append(input, span);
        list.append(row);
        checkboxes.push(input);
        if (key === 'other') otherCheckbox = input;
      }
      fieldset.append(list);

      const otherWrap = el('div', 'igk-fb-field');
      otherWrap.hidden = true;
      const otherLabel = el('label', 'igk-fb-label', 'What else should we add? (max 200 characters)');
      otherLabel.htmlFor = 'igk-fb-other';
      const otherInput = document.createElement('input');
      otherInput.id = 'igk-fb-other';
      otherInput.type = 'text';
      otherInput.className = 'igk-fb-input';
      otherInput.maxLength = 200;
      otherInput.autocomplete = 'off';
      otherWrap.append(otherLabel, otherInput);

      if (otherCheckbox) {
        otherCheckbox.addEventListener('change', () => {
          otherWrap.hidden = !otherCheckbox.checked;
          if (otherCheckbox.checked) otherInput.focus();
        });
      }

      const commentWrap = el('div', 'igk-fb-field');
      const commentLabel = el('label', 'igk-fb-label', 'Anything else? (optional)');
      commentLabel.htmlFor = 'igk-fb-comment';
      const commentHint = el('p', 'igk-fb-hint', "Please don't include personal details.");
      commentHint.id = 'igk-fb-comment-hint';
      const commentInput = document.createElement('textarea');
      commentInput.id = 'igk-fb-comment';
      commentInput.className = 'igk-fb-textarea';
      commentInput.rows = 2;
      commentInput.maxLength = 300;
      commentInput.setAttribute('aria-describedby', 'igk-fb-comment-hint');
      commentWrap.append(commentLabel, commentHint, commentInput);

      const status = el('p', 'igk-prompt-status');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');

      const actions = el('div', 'igk-prompt-actions');
      const sendBtn = el('button', 'igk-prompt-btn igk-prompt-primary', 'Send');
      sendBtn.type = 'submit';
      actions.append(sendBtn);

      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (sendBtn.disabled) return;
        sendBtn.disabled = true;
        status.classList.remove('is-error');
        status.textContent = 'Sending…';
        const selected = checkboxes.filter(cb => cb.checked).map(cb => cb.value);
        try {
          const sent = await submitFeedback({
            helpful: chosenHelpful,
            missing: selected,
            missingOther: otherCheckbox?.checked ? otherInput.value : null,
            comment: commentInput.value,
          });
          submittedThisSession = true;
          const prev = readJSON(FEEDBACK_KEY);
          writeJSON(FEEDBACK_KEY, { ...prev, submittedAt: Date.now() });
          const props = { helpful: sent.helpful ? 'yes' : 'no' };
          if (sent.missing.length) props.missing = sent.missing.join(',');
          track('feedback_submitted', props);
          track('feedback_submit', props);
          renderThanks();
        } catch {
          sendBtn.disabled = false;
          status.classList.add('is-error');
          status.textContent = "Couldn't send right now. Please try again later.";
        }
      });

      form.append(fieldset, otherWrap, commentWrap, status, actions);
      card.append(head, form);
      focusHeading(heading);
    }

    function renderThanks() {
      feedbackStep = 'thanks';
      card.replaceChildren();

      const head = el('div', 'igk-prompt-head');
      const heading = el('h2', 'igk-prompt-title', 'Feedback sent');
      heading.id = 'igk-fb-heading';
      heading.tabIndex = -1;

      const closeBtn = el('button', 'igk-prompt-close', '×');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Close feedback');
      closeBtn.addEventListener('click', () => closePrompt({ restoreFocus: true }));
      head.append(heading, closeBtn);

      const status = el('p', 'igk-prompt-status is-success', 'Thanks, this helps us decide what to build next.');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');

      const actions = el('div', 'igk-prompt-actions');
      const doneBtn = el('button', 'igk-prompt-btn igk-prompt-secondary', 'Close');
      doneBtn.type = 'button';
      doneBtn.addEventListener('click', () => closePrompt({ restoreFocus: true }));
      actions.append(doneBtn);

      card.append(head, status, actions);
      focusHeading(heading);

      clearAutoClose();
      autoCloseTimer = setTimeout(() => {
        if (activeNode === card && feedbackStep === 'thanks') {
          const focusInside = card.contains(document.activeElement);
          closePrompt({ restoreFocus: focusInside });
        }
      }, 5000);
    }

    document.body.append(card);
    activeNode = card;
    renderAsk();
  }

  // ---------- Event wiring ----------
  function handleStudyAction(detail) {
    if (!detail || typeof detail !== 'object') return;
    const type = detail.type;
    const tool = detail.tool;

    if (type === 'progress_save' && tool === 'flashcards') {
      flashcardRatings += 1;
    }

    let signInTrig = null;
    if (type === 'progress_save' && tool === 'unit') signInTrig = 'unit_save';
    else if (type === 'bookmark') signInTrig = 'bookmark';
    else if (type === 'progress_save' && tool === 'checklist') signInTrig = 'checklist';
    else if (type === 'progress_save' && (tool === 'flashcards' || tool === 'pyq' || tool === 'pyq_answers')) signInTrig = 'progress';

    let fbTrig = null;
    if (type === 'progress_save' && tool === 'flashcards' && flashcardRatings >= FLASHCARD_TRIGGER_COUNT) fbTrig = 'flashcards';
    else if (type === 'progress_save' && (tool === 'pyq' || tool === 'pyq_answers')) fbTrig = 'pyq';
    else if (type === 'progress_save' && tool === 'checklist') fbTrig = 'checklist';

    if (activePrompt !== null) return;

    // Precedence: if both are due, the sign-in prompt wins and feedback waits for a later value moment.
    if (signInTrig && canShowSignIn()) {
      openSignInPrompt(signInTrig, { returnFocus: detail.returnFocus, anchor: detail.anchor });
      return;
    }
    if (fbTrig && canShowFeedback({ explicit: false })) {
      openFeedbackPrompt(fbTrig, { explicit: false });
    }
  }

  window.addEventListener('igk:action', event => handleStudyAction(event.detail));

  document.addEventListener('click', event => {
    const fbBtn = event.target instanceof Element ? event.target.closest('[data-feedback-trigger]') : null;
    if (fbBtn) {
      const trig = fbBtn.getAttribute('data-feedback-trigger') || 'post_exam';
      if (submittedThisSession) {
        announceGlobal('Thanks, your feedback was already sent in this session.');
        return;
      }
      if (activePrompt === 'signin') return;
      openFeedbackPrompt(trig, { explicit: true });
      return;
    }
    const postExamLink = event.target instanceof Element ? event.target.closest('[data-post-exam-target]') : null;
    if (postExamLink) {
      const target = postExamLink.getAttribute('data-post-exam-target');
      if (target) track('post_exam_link_click', { target });
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || !activePrompt) return;
    if (document.querySelector('dialog[open]')) return;
    event.preventDefault();
    if (activePrompt === 'signin') dismissSignIn('escape');
    else if (activePrompt === 'feedback') dismissFeedback();
  });

  // Track signed-in state so the contextual sign-in prompt never shows after a successful sign-in.
  if (isSignedIn()) recordSignedIn();
  try {
    window.MapcAuth?.onChange?.(user => {
      if (user) {
        recordSignedIn();
        if (activePrompt === 'signin') closePrompt({ restoreFocus: false });
      }
    });
  } catch {}
})();
