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

let isSignUp = false;

function showMessage(text, isError) {
  messageEl.textContent = text;
  messageEl.className = 'lg-message ' + (isError ? 'error' : 'muted');
}

function fail(text) {
  showMessage(text, true);
  submitBtn.disabled = false;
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

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('email').value.trim();
  const password = passwordEl.value;
  submitBtn.disabled = true;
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

// Already logged in? Skip this page (using the one shared auth check).
window.marketSession.then(async ({ user }) => {
  if (user && !submitBtn.disabled) {
    window.location.href = await landingPage(user.id);
  }
});