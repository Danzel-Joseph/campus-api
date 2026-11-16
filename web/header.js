(function () {
  const header = document.getElementById('site-header');
  if (!header) return;

  const currentPage = window.location.pathname.split('/').pop() || 'index.html';

  header.innerHTML = [
    '<div class="header-top">',
    '  <a class="brand" href="index.html" aria-label="Campus Market home">',
    '    <span class="brand-mark" aria-hidden="true">C</span>',
    '    <span class="brand-name">Campus Market</span>',
    '  </a>',
    '  <div id="user-bar" class="user-bar" aria-live="polite">',
    '    <span class="muted">Loading…</span>',
    '  </div>',
    '</div>',
    '<nav class="site-nav" aria-label="Main navigation"></nav>'
  ].join('');

  const nav = header.querySelector('.site-nav');
  const userBar = header.querySelector('#user-bar');

  function addNavLink(href, text) {
    const link = document.createElement('a');
    link.href = href;
    link.textContent = text;
    if (href === currentPage) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }

  function render(user, profile) {
    const role = profile ? profile.role : null;

    nav.textContent = '';
    addNavLink('index.html', 'Market');
    if (role === 'buyer') addNavLink('my-orders.html', 'My orders');
    if (role === 'seller') {
      addNavLink('sell.html', 'Sell an item');
      addNavLink('my-listings.html', 'My items');
      addNavLink('seller-orders.html', 'Orders');
    }
    if (role === 'rider') addNavLink('rider.html', 'Deliveries');
    if (!user) addNavLink('login.html', 'Log in');

    userBar.textContent = '';

    if (!user) {
      const hint = document.createElement('span');
      hint.className = 'user-hint';
      hint.textContent = 'Buy and sell on campus';
      userBar.append(hint);
      return;
    }

    const name = document.createElement('span');
    name.className = 'user-name';
    name.textContent = profile ? profile.name : user.email;
    userBar.append(name);

    if (role) {
      const badge = document.createElement('span');
      badge.className = 'role-badge role-' + role;
      badge.textContent = role;
      userBar.append(badge);
    }

    const out = document.createElement('a');
    out.href = '#';
    out.textContent = 'Log out';
    out.addEventListener('click', async (e) => {
      e.preventDefault();
      await sb.auth.signOut();
      window.location.href = 'index.html';
    });
    userBar.append(out);
  }

  window.marketSession = (async () => {
    let user = null;
    let profile = null;

    try {
      const { data } = await sb.auth.getSession();
      user = data && data.session ? data.session.user : null;

      if (user) {
        const { data: profileData } = await sb.from('profiles')
          .select('name, role')
          .eq('id', user.id)
          .maybeSingle();
        profile = profileData || null;
      }
    } catch (err) {
      console.error('Could not load session.', err);
    }

    render(user, profile);
    return { user, profile };
  })();
})();