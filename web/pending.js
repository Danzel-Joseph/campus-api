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
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    window.location.href = 'login.html';
    return;
  }

  const { data: profile } = await sb.from('profiles')
    .select('name, role, requested_role')
    .eq('id', session.user.id)
    .maybeSingle();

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