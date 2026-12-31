const form = document.getElementById('auth-form');
const heading = document.getElementById('heading');
const eyebrow = document.getElementById('eyebrow');
const subtitle = document.getElementById('subtitle');
const signupFields = document.getElementById('signup-fields');
const submitBtn = document.getElementById('submit-btn');
const submitLabel = document.getElementById('submit-label');
const toggleLead = document.getElementById('toggle-lead');
const toggleEl = document.getElementById('toggle');
const messageEl = document.getElementById('message');
const passwordEl = document.getElementById('password');
const eyeBtn = document.getElementById('toggle-password');
const forgotEl = document.getElementById('forgot');
const rememberEl = document.getElementById('remember');
const googleBtn = document.getElementById('google-btn');
const GOOGLE_ROLE_KEY = 'cm_google_role';

let isSignUp = false;

function showMessage(text, isError) {
  messageEl.textContent = text;
  messageEl.className = 'lg-message ' + (isError ? 'error' : 'muted');
}

function fail(text) {
  showMessage(text, true);
  submitBtn.disabled = false;
  if (googleBtn) googleBtn.disabled = false;
}

function setMode(signUp) {
  isSignUp = signUp;
  eyebrow.textContent = signUp ? 'Join Campus Market' : 'Welcome back';
  heading.textContent = signUp ? 'Create account' : 'Log in';
  subtitle.textContent = signUp
    ? 'Choose how you want to use the market.'
    : 'Buy, sell and deliver on campus.';
  submitLabel.textContent = signUp ? 'Sign up' : 'Log in';
  toggleLead.textContent = signUp ? 'Already have an account?' : 'New here?';
  toggleEl.textContent = signUp ? 'Log in' : 'Create an account';
  signupFields.hidden = !signUp;
  passwordEl.autocomplete = signUp ? 'new-password' : 'current-password';
  showMessage('', false);
}

async function landingPage(userId) {
  const { data } = await sb.from('profiles')
    .select('role, requested_role')
    .eq('id', userId)
    .maybeSingle();

  if (data && data.role === 'buyer' && data.requested_role) return 'pending.html';
  return 'index.html';
}

async function afterLogin(userId) {
  /* Return to Settings or to the cart if that is where the visitor came from. */
  let returnToSettings = null;
  let returnToCart = null;
  try {
    returnToSettings = sessionStorage.getItem('cm_return_to_settings');
    sessionStorage.removeItem('cm_return_to_settings');
    returnToCart = sessionStorage.getItem('cm_return_to_cart');
    sessionStorage.removeItem('cm_return_to_cart');
  } catch { /* storage may be unavailable */ }

  /* The cart return is the newer intent, so it wins over an older Settings redirect. */
  if (returnToCart) {
    const url = new URL(returnToCart, window.location.href);
    if (url.origin === window.location.origin) {
      window.location.href = url.pathname + url.search + '#cart';
      return;
    }
  }
  if (returnToSettings === '1') {
    window.location.href = 'settings.html';
    return;
  }
  window.location.href = await landingPage(userId);
}

toggleEl.addEventListener('click', (e) => {
  e.preventDefault();
  setMode(!isSignUp);
});

eyeBtn.addEventListener('click', () => {
  const show = passwordEl.type === 'password';
  passwordEl.type = show ? 'text' : 'password';
  eyeBtn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  eyeBtn.setAttribute('aria-pressed', String(show));
});

forgotEl.addEventListener('click', (e) => {
  e.preventDefault();
  showMessage('Password reset is coming soon.', false);
});

for (const link of document.querySelectorAll('.lg-nav a[href="#"], .lg-footer a[href="#"]')) {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    showMessage(link.textContent.trim() + ' page is coming soon.', false);
  });
}

function applyRememberPreference() {
  if (rememberEl && !rememberEl.checked) {
    window.sessionStorage.setItem(REMEMBER_KEY, '1');
  } else {
    window.sessionStorage.removeItem(REMEMBER_KEY);
  }
}

/* Save the sign-up role choice made before leaving for Google, so it can be
   applied to the new profile when the visitor returns. Only seller/rider
   requests are stored; buyers need nothing extra. */
async function applyGoogleRoleIntent(user) {
  let wanted = null;
  try {
    wanted = sessionStorage.getItem(GOOGLE_ROLE_KEY);
    sessionStorage.removeItem(GOOGLE_ROLE_KEY);
  } catch { /* storage may be unavailable */ }
  if (wanted !== 'seller' && wanted !== 'rider') return;

  const { data: profile } = await sb.from('profiles')
    .select('role, requested_role')
    .eq('id', user.id)
    .maybeSingle();

  function roleRequestFailed() {
    try {
      sessionStorage.setItem('cm_auth_toast', 'Signed in with Google, but your role request could not be saved.');
    } catch { /* storage may be unavailable */ }
  }

  if (!profile) {
    /* The database trigger normally creates the profile first; this insert is
       only a safety net and tolerates the trigger winning the race. */
    const meta = user.user_metadata || {};
    const name = String(meta.name || meta.full_name || (user.email || '').split('@')[0] || 'Campus User').trim() || 'Campus User';
    const { error } = await sb.from('profiles').insert({
      id: user.id,
      name: name.slice(0, 80),
      role: 'buyer',
      requested_role: wanted
    });
    if (error && error.code !== '23505') roleRequestFailed();
    return;
  }

  if (profile.role === 'buyer' && !profile.requested_role) {
    const { error } = await sb.from('profiles')
      .update({ requested_role: wanted })
      .eq('id', user.id);
    if (error) roleRequestFailed();
  }
}

if (googleBtn) {
  googleBtn.addEventListener('click', async () => {
    applyRememberPreference();
    try {
      const wanted = isSignUp ? document.getElementById('role').value : 'buyer';
      if (wanted === 'seller' || wanted === 'rider') {
        sessionStorage.setItem(GOOGLE_ROLE_KEY, wanted);
      } else {
        sessionStorage.removeItem(GOOGLE_ROLE_KEY);
      }
    } catch { /* storage may be unavailable */ }

    googleBtn.disabled = true;
    submitBtn.disabled = true;
    showMessage('Redirecting to Google...', false);

    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, queryParams: { prompt: 'select_account' } }
    });
    if (error) {
      googleBtn.disabled = false;
      submitBtn.disabled = false;
      showMessage('Google sign-in failed: ' + error.message, true);
    }
  });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('email').value.trim();
  const password = passwordEl.value;
  submitBtn.disabled = true;
  if (googleBtn) googleBtn.disabled = true;
  showMessage('Please wait...', false);
  applyRememberPreference();

  if (isSignUp) {
    const name = document.getElementById('name').value.trim();
    const wanted = document.getElementById('role').value;
    const requestedRole = wanted === 'buyer' ? null : wanted;
    if (!name) { fail('Please enter your name.'); return; }

    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { data: { name, requested_role: requestedRole } }
    });
    if (error) { fail(error.message); return; }
    if (!data.session) {
      showMessage('Check your email to confirm your account, then log in.', false);
      submitBtn.disabled = false;
      if (googleBtn) googleBtn.disabled = false;
      return;
    }

    const { data: existing } = await sb.from('profiles')
      .select('id')
      .eq('id', data.user.id)
      .maybeSingle();

    if (!existing) {
      const { error: profileError } = await sb.from('profiles').insert({
        id: data.user.id,
        name,
        role: 'buyer',
        requested_role: requestedRole
      });

      if (profileError && profileError.code !== '23505') {
        await sb.auth.signOut();
        fail('We could not finish creating your profile: ' + profileError.message);
        return;
      }
    }

    if (sessionStorage.getItem('cm_return_to_cart') || sessionStorage.getItem('cm_return_to_settings')) {
      await afterLogin(data.user.id);
    } else {
      window.location.href = wanted === 'buyer' ? 'index.html' : 'pending.html';
    }
    return;
  }

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) { fail(error.message); return; }

  await afterLogin(data.user.id);
});

const yearEl = document.getElementById('footer-year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

// Allow "Create account" links to open the signup form directly.
if (new URLSearchParams(window.location.search).get('mode') === 'signup') setMode(true);

// Google sign-in can return here with an error (for example, if it was cancelled).
(function showOAuthError() {
  const fromSearch = new URLSearchParams(window.location.search);
  const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const code = fromSearch.get('error') || fromHash.get('error');
  if (!code) return;
  const detail = (fromSearch.get('error_description') || fromHash.get('error_description') || '').replace(/\+/g, ' ').trim();
  try { sessionStorage.removeItem(GOOGLE_ROLE_KEY); } catch { /* storage may be unavailable */ }
  showMessage(
    code === 'access_denied'
      ? 'Google sign-in was cancelled. Try again, or log in with your email.'
      : 'Google sign-in failed' + (detail ? ': ' + detail : '. Please try again.'),
    true
  );
  const mode = new URLSearchParams(window.location.search).get('mode');
  window.history.replaceState({}, '', window.location.pathname + (mode === 'signup' ? '?mode=signup' : ''));
})();

// Already logged in? Skip this page (using the one shared auth check).
window.marketSession.then(async ({ user }) => {
  if (user && !submitBtn.disabled) {
    await applyGoogleRoleIntent(user);
    await afterLogin(user.id);
  }
});