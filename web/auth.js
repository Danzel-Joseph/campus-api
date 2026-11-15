const form = document.getElementById('auth-form');
const heading = document.getElementById('heading');
const signupFields = document.getElementById('signup-fields');
const submitBtn = document.getElementById('submit-btn');
const toggleEl = document.getElementById('toggle');
const messageEl = document.getElementById('message');

let isSignUp = false;

function showMessage(text, isError) {
  messageEl.textContent = text;
  messageEl.className = isError ? 'error' : 'muted';
}

function fail(text) {
  showMessage(text, true);
  submitBtn.disabled = false;
}

function setMode(signUp) {
  isSignUp = signUp;
  heading.textContent = signUp ? 'Create account' : 'Log in';
  submitBtn.textContent = signUp ? 'Sign up' : 'Log in';
  toggleEl.textContent = signUp ? 'Already have an account? Log in' : 'New here? Create an account';
  signupFields.hidden = !signUp;
  showMessage('', false);
}

toggleEl.addEventListener('click', (e) => {
  e.preventDefault();
  setMode(!isSignUp);
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  submitBtn.disabled = true;
  showMessage('Please wait...', false);

  if (isSignUp) {
    const name = document.getElementById('name').value.trim();
    const role = document.getElementById('role').value;
    if (!name) { fail('Please enter your name.'); return; }

    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) { fail(error.message); return; }
    if (!data.session) { fail('Check your email to confirm your account, then log in.'); return; }

    const { error: profileError } = await sb.from('profiles')
      .insert({ id: data.user.id, name, role });
    if (profileError) { fail('Account created, but profile failed: ' + profileError.message); return; }
  } else {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { fail(error.message); return; }
  }

  window.location.href = 'index.html';
});

// Already logged in? Skip this page.
sb.auth.getSession().then(({ data }) => {
  if (data.session) window.location.href = 'index.html';
});