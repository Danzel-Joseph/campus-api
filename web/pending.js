const messageEl = document.getElementById('message');
const panel = document.getElementById('pending-panel');
const textEl = document.getElementById('pending-text');

document.getElementById('browse-btn').addEventListener('click', () => {
  window.location.href = 'index.html';
});

document.getElementById('refresh-btn').addEventListener('click', () => {
  window.location.reload();
});

async function init() {
  const session = window.marketSession
    ? await window.marketSession
    : { user: null, profile: null };

  if (!session.user) {
    window.location.href = 'login.html';
    return;
  }

  const profile = session.profile;

  if (!profile || profile.role !== 'buyer' || !profile.requested_role) {
    window.location.href = 'index.html';
    return;
  }

  const wanted = profile.requested_role === 'rider' ? 'rider' : 'seller';
  textEl.textContent = 'Thanks, ' + profile.name + '. Your ' + wanted + ' account is waiting for approval.';
  messageEl.textContent = '';
  panel.hidden = false;
}

init();