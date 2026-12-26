(function () {
  const header = document.getElementById('site-header');
  if (!header) return;

  const currentPage = window.location.pathname.split('/').pop() || 'index.html';

  header.innerHTML = [
    '<div class="header-top">',
    '  <a class="brand" href="index.html" aria-label="Campus Market home">',
    '    <span class="brand-mark" aria-hidden="true">',
    '      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">',
    '        <path d="M6 8V6a6 6 0 1 1 12 0v2"/>',
    '        <path d="M3 8h18l-1 13H4L3 8Z"/>',
    '      </svg>',
    '    </span>',
    '    <span class="brand-text">',
    '      <span class="brand-name">Campus Market</span>',
    '      <span class="brand-tagline">Buy and sell on campus</span>',
    '    </span>',
    '  </a>',
    '  <div class="header-actions">',
    '    <button id="filter-btn" class="icon-btn gear-btn" type="button" aria-label="Filters and settings" aria-expanded="false" aria-controls="filter-panel">',
    '      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
    '        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 1-2.1-.06l-.15-.1a2 2 0 0 0-2.83 2.83l.1.15a2 2 0 0 1 .06 2.1l-.09.15a2 2 0 0 1-1.74 1H2a2 2 0 0 0-2 2v.44a2 2 0 0 0 2 2h.18a2 2 0 0 1 1.74 1l.09.15a2 2 0 0 1-.06 2.1l-.1.15a2 2 0 0 0 2.83 2.83l.15-.1a2 2 0 0 1 2.1-.06l.15.09a2 2 0 0 1 1 1.74V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 1 2.1.06l.15.1a2 2 0 0 0 2.83-2.83l-.1-.15a2 2 0 0 1-.06-2.1l.09-.15a2 2 0 0 1 1.74-1H22a2 2 0 0 0 2-2v-.44a2 2 0 0 0-2-2h-.18a2 2 0 0 1-1.74-1l-.09-.15a2 2 0 0 1 .06-2.1l.1-.15a2 2 0 0 0-2.83-2.83l-.15.1a2 2 0 0 1-2.1.06l-.15-.09a2 2 0 0 1-1-1.74V4a2 2 0 0 0-2-2Z"/>',
    '        <circle cx="12" cy="12" r="3"/>',
    '      </svg>',
    '      <span class="filter-flag" hidden></span>',
    '    </button>',
    '    <div id="user-bar" class="user-bar" aria-live="polite">',
    '      <span class="muted">Loading…</span>',
    '    </div>',
    '  </div>',
    '</div>',
    '<nav class="site-nav" aria-label="Main navigation"></nav>'
  ].join('');

  const nav = header.querySelector('.site-nav');
  const userBar = header.querySelector('#user-bar');
  const gearBtn = header.querySelector('#filter-btn');
  const filterPanel = document.getElementById('filter-panel');
  if (!filterPanel && gearBtn) {
    gearBtn.hidden = true;
  }

  const bottomNav = document.createElement('nav');
  bottomNav.className = 'bottom-nav';
  bottomNav.setAttribute('aria-label', 'Quick navigation');
  document.body.append(bottomNav);
  document.body.classList.add('has-bottom-nav');

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    market: ['M3 10.5 12 3l9 7.5', 'M5 9.5V21h14V9.5', 'M9 21v-6h6v6'],
    orders: ['M6 7V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2', 'M3 7h18v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z', 'M16 11a4 4 0 0 1-8 0'],
    sell: ['M12 5v14', 'M5 12h14'],
    items: ['M3 7l9-4 9 4-9 4z', 'M3 7v10l9 4 9-4V7', 'M12 11v10'],
    inbox: ['M3 13l3-8h12l3 8', 'M3 13v6h18v-6', 'M3 13h5l1 3h6l1-3h5'],
    delivery: ['M3 7h11v9H3z', 'M14 10h4l3 3v3h-7', 'M7 19h2', 'M16 19h2'],
    clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18', 'M12 7v5l3 2'],
    shield: ['M12 3 19 6v5.5c0 4.6-3.2 7.8-7 9.5-3.8-1.7-7-4.9-7-9.5V6l7-3z', 'm9 12 2 2 4-4'],
    profile: ['M20 21a8 8 0 0 0-16 0', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8']
  };

  function icon(name) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of ICONS[name] || []) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    return svg;
  }

  function addNavLink(href, text, iconName, shortText) {
    const link = document.createElement('a');
    link.href = href;
    link.textContent = text;
    if (href === currentPage) link.setAttribute('aria-current', 'page');
    nav.append(link);

    const tab = document.createElement('a');
    tab.href = href;
    if (href === currentPage) tab.setAttribute('aria-current', 'page');
    const label = document.createElement('span');
    label.textContent = shortText || text;
    tab.append(icon(iconName), label);
    bottomNav.append(tab);
  }

  function addBottomOnly(href, text, iconName, active) {
    const tab = document.createElement('a');
    tab.href = href;
    if (active) tab.setAttribute('aria-current', 'page');
    const label = document.createElement('span');
    label.textContent = text;
    tab.append(icon(iconName), label);
    bottomNav.append(tab);
  }

  function render(user, profile) {
    const role = profile ? profile.role : null;
    const pending = profile && profile.role === 'buyer' && profile.requested_role
      ? profile.requested_role
      : null;

    nav.textContent = '';
    bottomNav.textContent = '';

    // Desktop top nav keeps useful links.
    addNavLink('index.html', 'Market', 'market', 'Market');
    if (role === 'buyer') addNavLink('my-orders.html', 'My orders', 'orders', 'Orders');
    if (pending) addNavLink('pending.html', 'Approval', 'clock', 'Approval');
    if (role === 'seller') {
      addNavLink('sell.html', 'Sell an item', 'sell', 'Sell');
      addNavLink('my-listings.html', 'My items', 'items', 'Items');
      addNavLink('seller-orders.html', 'Orders', 'inbox', 'Orders');
      addNavLink('seller-deliveries.html', 'Deliveries', 'delivery', 'Delivery');
    }
    if (role === 'rider') addNavLink('rider.html', 'Deliveries', 'delivery', 'Delivery');
    if (role === 'admin') addNavLink('admin.html', 'Admin', 'shield', 'Admin');

    // Mobile bottom nav: fixed set per spec.
    bottomNav.textContent = '';
    addBottomOnly('index.html', 'Market', 'market', currentPage === 'index.html');

    const sellHref = (role === 'seller') ? 'sell.html' : 'login.html';
    addBottomOnly(sellHref, 'Sell', 'sell', currentPage === 'sell.html');

    const ordersHref = user ? (role === 'seller' ? 'seller-orders.html' : 'my-orders.html') : 'login.html';
    const ordersActive = currentPage === 'my-orders.html' || currentPage === 'seller-orders.html';
    addBottomOnly(ordersHref, 'Orders', 'orders', ordersActive);

    const profileHref = user ? (role === 'seller' ? 'my-listings.html' : 'my-orders.html') : 'login.html';
    const profileActive = currentPage === 'login.html' || currentPage === 'pending.html';
    addBottomOnly(profileHref, 'Profile', 'profile', profileActive && !user ? true : currentPage === 'login.html');

    // When logged in, highlight Profile only on an actual profile-like destination; avoid false highlight.
    if (user) {
      bottomNav.lastElementChild.setAttribute('aria-current', currentPage === 'my-listings.html' && role === 'seller' ? 'page' : (currentPage === 'my-orders.html' && role !== 'seller' ? 'page' : 'false'));
      if (bottomNav.lastElementChild.getAttribute('aria-current') === 'false') bottomNav.lastElementChild.removeAttribute('aria-current');
    }

    userBar.textContent = '';

    if (!user) {
      const loginBtn = document.createElement('button');
      loginBtn.type = 'button';
      loginBtn.className = 'header-login-btn';
      loginBtn.textContent = 'Log in';
      loginBtn.addEventListener('click', () => {
        window.location.href = 'login.html';
      });
      userBar.append(loginBtn);
      return;
    }

    const name = document.createElement('span');
    name.className = 'user-name';
    name.textContent = profile ? profile.name : user.email;
    userBar.append(name);

    if (pending) {
      const badge = document.createElement('span');
      badge.className = 'role-badge role-pending';
      badge.textContent = 'Pending ' + pending;
      userBar.append(badge);
    } else if (role) {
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
        let result = await sb.from('profiles')
          .select('name, role, requested_role')
          .eq('id', user.id)
          .maybeSingle();

        if (result.error) {
          result = await sb.from('profiles')
            .select('name, role')
            .eq('id', user.id)
            .maybeSingle();
        }

        profile = result.data || null;
      }
    } catch (err) {
      console.error('Could not load session.', err);
    }

    render(user, profile);
    return { user, profile };
  })();
})();
