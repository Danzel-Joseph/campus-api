/* One shared Supabase auth check for every page.
   sb.auth.onAuthStateChange is the single source of truth for who is signed in. */

(function () {
  const CART_KEY = 'cm_cart';
  const FILTERS_KEY = 'cm_market_filters';
  const TOAST_KEY = 'cm_auth_toast';
  const LOGOUT_KEY = 'cm_auth_logout';
  const RETURN_CART_KEY = 'cm_return_to_cart';
  const CHANNEL = 'cm_auth_sync';
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  const PRIVATE_PAGES = new Set([
    'settings.html', 'my-orders.html', 'my-listings.html', 'sell.html', 'pending.html',
    'rider.html', 'admin.html', 'seller-orders.html', 'seller-deliveries.html'
  ]);

  let state = { user: null, profile: null };
  let settled = false;
  let resolveSession;
  let seq = 0;

  window.marketSession = new Promise((resolve) => { resolveSession = resolve; });
  window.marketAuth = {
    getState: () => state,
    isSignedIn: () => Boolean(state.user)
  };

  const channel = ('BroadcastChannel' in window) ? new BroadcastChannel(CHANNEL) : null;

  function store(key, value) {
    try { sessionStorage.setItem(key, value); } catch { /* storage may be unavailable */ }
  }

  function take(key) {
    try {
      const value = sessionStorage.getItem(key);
      if (value !== null) sessionStorage.removeItem(key);
      return value;
    } catch {
      return null;
    }
  }

  function remove(key) {
    try { sessionStorage.removeItem(key); } catch { /* storage may be unavailable */ }
  }

  /* ---------- Short popup (toast) ---------- */

  let toastEl = null;
  let toastTimer = null;

  function showToast(text) {
    if (!text) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'auth-toast';
      toastEl.className = 'auth-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.append(toastEl);
    }
    toastEl.textContent = text;
    toastEl.hidden = false;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
      setTimeout(() => {
        if (toastEl && !toastEl.classList.contains('is-visible')) toastEl.hidden = true;
      }, 220);
    }, 3200);
  }

  /* ---------- Clear private data ---------- */

  function clearPrivateData() {
    try {
      localStorage.removeItem(CART_KEY);
      sessionStorage.removeItem(CART_KEY);
      sessionStorage.removeItem(FILTERS_KEY);
      sessionStorage.removeItem(RETURN_CART_KEY);
    } catch { /* storage may be unavailable */ }

    /* Remove any leftover Supabase auth token for this project from browser storage. */
    const tokenPrefix = 'sb-' + new URL(SB_URL).hostname.split('.')[0] + '-auth-token';
    try {
      for (const box of [localStorage, sessionStorage]) {
        for (let i = box.length - 1; i >= 0; i--) {
          const key = box.key(i);
          if (key && key.startsWith(tokenPrefix)) box.removeItem(key);
        }
      }
    } catch { /* storage may be unavailable */ }

    window.dispatchEvent(new Event('cm:cart-changed'));
  }

  /* ---------- Profile lookup ---------- */

  async function fetchProfile(user) {
    if (!user) return null;
    let result = await sb.from('profiles')
      .select('name, role, requested_role, user_settings(phone, show_phone_after_accept, default_delivery_address, self_delivery, shop_closed, rider_available)')
      .eq('id', user.id)
      .maybeSingle();

    if (result.error) {
      result = await sb.from('profiles')
        .select('name, role, requested_role')
        .eq('id', user.id)
        .maybeSingle();
    }
    return result.data || null;
  }

  /* ---------- Apply one auth state everywhere ---------- */

  function apply(user, profile, event, fromBroadcast, explicitLogout) {
    state = { user: user || null, profile: profile || null };
    settled = true;
    if (resolveSession) {
      resolveSession(state);
      resolveSession = null;
    }

    let isExplicitLogout = false;
    if (event === 'SIGNED_OUT') {
      isExplicitLogout = Boolean(explicitLogout) || take(LOGOUT_KEY) === '1';
      const message = isExplicitLogout
        ? "You've logged out"
        : 'Your session expired. Please log in again.';

      clearPrivateData();

      /* The logout button and private pages redirect, so queue the toast for the
         next page instead of showing it here (a reload would erase it). */
      const navigating = PRIVATE_PAGES.has(currentPage) || currentPage === 'login.html' ||
        (isExplicitLogout && !fromBroadcast);
      if (navigating) {
        store(TOAST_KEY, message);
      } else {
        remove(TOAST_KEY);
        showToast(message);
      }
      if (PRIVATE_PAGES.has(currentPage)) {
        window.location.href = 'index.html';
      }
    } else if (event === 'SIGNED_IN') {
      const message = "You're logged in";
      if (currentPage === 'login.html') store(TOAST_KEY, message);
      else { remove(TOAST_KEY); showToast(message); }
    }

    window.dispatchEvent(new CustomEvent('cm:auth-changed', {
      detail: { user: state.user, profile: state.profile, event }
    }));

    if (!fromBroadcast && channel) {
      try {
        channel.postMessage({
          type: 'auth-changed', user: state.user, profile: state.profile,
          event, explicitLogout: isExplicitLogout
        });
      } catch { /* channel may be closed during navigation */ }
    }
  }

  async function handleEvent(event, session, fromBroadcast, knownProfile, explicitLogout) {
    if (event === 'SIGNED_OUT') {
      /* Supabase storage events and BroadcastChannel can both report the same
         logout; handle it once, but let an explicit-logout broadcast upgrade
         the wording from "session expired" to "You've logged out". */
      if (settled && !state.user) {
        if (explicitLogout && fromBroadcast) apply(null, null, event, true, true);
        return;
      }
      apply(null, null, event, fromBroadcast, explicitLogout);
      return;
    }
    if (event === 'TOKEN_REFRESHED' && settled && state.user &&
        session && state.user.id === session.user.id) {
      state = { user: session.user, profile: state.profile };
      return;
    }
    if (event === 'SIGNED_IN' && settled && state.user &&
        session && state.user.id === session.user.id) return;
    if (!['INITIAL_SESSION', 'SIGNED_IN', 'USER_UPDATED'].includes(event)) return;

    const mySeq = ++seq;
    const user = session ? session.user : null;
    const profile = fromBroadcast ? (knownProfile || null) : await fetchProfile(user);
    if (mySeq !== seq) return; /* a newer auth event superseded this one */
    apply(user, profile, event, fromBroadcast, explicitLogout);
  }

  /* One listener for the whole site. */
  sb.auth.onAuthStateChange((event, session) => {
    handleEvent(event, session, false);
  });

  /* Other open tabs stay in sync when someone logs in or out. */
  if (channel) {
    channel.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'auth-changed') {
        handleEvent(e.data.event, e.data.user ? { user: e.data.user } : null,
          true, e.data.profile, e.data.explicitLogout);
      } else if (e.data && e.data.type === 'cart-cleared') {
        window.dispatchEvent(new Event('cm:cart-changed'));
      }
    });
  }

  /* Fallback for browsers without BroadcastChannel: watch browser storage. */
  window.addEventListener('storage', (e) => {
    if (e.key === CART_KEY) {
      window.dispatchEvent(new Event('cm:cart-changed'));
    }
  });

  /* Show the one-time toast queued before a redirect (never on a plain refresh). */
  const queuedToast = take(TOAST_KEY);
  if (queuedToast) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => showToast(queuedToast), { once: true });
    } else {
      showToast(queuedToast);
    }
  }
})();
