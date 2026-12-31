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
    '    <button id="cart-btn" class="icon-btn header-cart-btn" type="button" aria-label="Cart">',
    '      <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
    '        <path d="m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18"/>',
    '        <path d="M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25"/>',
    '        <circle cx="18" cy="20" r="2"/>',
    '        <circle cx="8" cy="20" r="2"/>',
    '      </svg>',
    '      <span id="cart-badge" class="cart-badge" hidden>0</span>',
    '    </button>',
    '    <div id="account-wrap" class="account-wrap">',
    '      <button id="account-btn" class="icon-btn header-account-btn" type="button" aria-label="Account" aria-haspopup="true" aria-expanded="false">',
    '        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
    '          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/>',
    '          <circle cx="12" cy="7" r="4"/>',
    '        </svg>',
    '      </button>',
    '      <div id="account-menu" class="account-menu" hidden></div>',
    '    </div>',
    '    <div id="user-bar" class="user-bar" aria-live="polite"></div>',
    '  </div>',
    '</div>',
    '<nav class="site-nav" aria-label="Main navigation"></nav>'
  ].join('');

  const nav = header.querySelector('.site-nav');
  const userBar = header.querySelector('#user-bar');
  const cartBtn = header.querySelector('#cart-btn');
  const cartBadge = header.querySelector('#cart-badge');
  const accountWrap = header.querySelector('#account-wrap');
  const accountBtn = header.querySelector('#account-btn');
  const accountMenu = header.querySelector('#account-menu');
  const personIcon = accountBtn.querySelector('svg');

  const bottomNav = document.createElement('nav');
  bottomNav.className = 'bottom-nav';
  bottomNav.setAttribute('aria-label', 'Quick navigation');
  document.body.append(bottomNav);
  document.body.classList.add('has-bottom-nav');

  /* ---------- Seller "More" bottom sheet (phone) ---------- */

  const moreBackdrop = document.createElement('div');
  moreBackdrop.className = 'more-backdrop';
  moreBackdrop.hidden = true;

  const moreSheet = document.createElement('section');
  moreSheet.id = 'more-sheet';
  moreSheet.className = 'more-sheet';
  moreSheet.setAttribute('role', 'dialog');
  moreSheet.setAttribute('aria-modal', 'true');
  moreSheet.setAttribute('aria-label', 'More');
  moreSheet.hidden = true;

  function moreRow(href, iconName, title, sub) {
    const a = document.createElement('a');
    a.className = 'more-item';
    a.href = href;
    const text = document.createElement('span');
    text.className = 'more-item-text';
    const strong = document.createElement('strong');
    strong.textContent = title;
    const span = document.createElement('span');
    span.textContent = sub;
    text.append(strong, span);
    const chevron = document.createElement('span');
    chevron.className = 'more-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    a.append(text, chevron);
    a.dataset.moreIcon = iconName;
    return a;
  }

  const moreHandle = document.createElement('span');
  moreHandle.className = 'more-handle';
  moreHandle.setAttribute('aria-hidden', 'true');

  const moreHead = document.createElement('div');
  moreHead.className = 'more-head';
  const moreTitle = document.createElement('h2');
  moreTitle.textContent = 'More';
  const moreCloseBtn = document.createElement('button');
  moreCloseBtn.type = 'button';
  moreCloseBtn.className = 'more-close';
  moreCloseBtn.setAttribute('aria-label', 'Close more menu');
  moreHead.append(moreTitle, moreCloseBtn);

  const moreListings = moreRow('my-listings.html', 'list', 'My listings', 'Manage the items you sell');
  const moreDeliveries = moreRow('seller-deliveries.html', 'delivery', 'Deliveries', 'See your delivery activity');
  moreSheet.append(moreHandle, moreHead, moreListings, moreDeliveries);
  document.body.append(moreBackdrop, moreSheet);

  let moreOpen = false;
  let lastMoreBtn = null;

  function setMoreOpen(open, returnFocus) {
    if (open && window.matchMedia('(min-width: 701px)').matches) return;
    if (open === moreOpen) {
      const btn = document.getElementById('more-nav-btn');
      if (btn) btn.setAttribute('aria-expanded', String(open));
      return;
    }
    moreOpen = open;
    moreBackdrop.hidden = !open;
    moreSheet.hidden = !open;
    document.body.classList.toggle('more-open', open);
    const btn = document.getElementById('more-nav-btn');
    if (btn) btn.setAttribute('aria-expanded', String(open));
    if (open) {
      lastMoreBtn = btn;
      moreCloseBtn.focus();
    } else if (returnFocus && lastMoreBtn) {
      lastMoreBtn.focus();
    }
  }

  moreCloseBtn.addEventListener('click', () => setMoreOpen(false, true));
  moreBackdrop.addEventListener('click', () => setMoreOpen(false, true));
  moreSheet.addEventListener('click', (e) => {
    if (e.target.closest('a.more-item')) setMoreOpen(false, false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && moreOpen) {
      e.preventDefault();
      setMoreOpen(false, true);
    }
  });

  /* ---------- Cart badge ---------- */

  function updateCartBadge() {
    const total = window.campusCart ? window.campusCart.count() : 0;
    cartBadge.textContent = total > 99 ? '99+' : String(total);
    cartBadge.hidden = total === 0;
    cartBtn.setAttribute('aria-label', total > 0 ? 'Cart, ' + total + (total === 1 ? ' item' : ' items') : 'Cart');
  }

  cartBtn.addEventListener('click', () => {
    if (window.campusCart) window.campusCart.open();
  });
  window.addEventListener('cm:cart-changed', updateCartBadge);
  updateCartBadge();

  /* ---------- Account dropdown ---------- */

  let currentSession = { user: null, profile: null };
  let menuOpen = false;
  let openedByHover = false;

  function renderAccountIcon(user, profile) {
    accountBtn.textContent = '';
    if (user) {
      const name = (profile && profile.name) || user.email || '?';
      const initial = name.trim().charAt(0).toUpperCase() || '?';
      const badge = document.createElement('span');
      badge.className = 'account-initial';
      badge.textContent = initial;
      badge.setAttribute('aria-hidden', 'true');
      accountBtn.append(badge);
      accountBtn.setAttribute('aria-label', 'Account, signed in as ' + name);
    } else {
      if (personIcon) accountBtn.append(personIcon.cloneNode(true));
      accountBtn.setAttribute('aria-label', 'Account');
    }
  }

  function clampMenu() {
    const rect = accountBtn.getBoundingClientRect();
    const wrap = accountWrap.getBoundingClientRect();
    const viewportW = document.documentElement.clientWidth;
    const width = Math.min(270, Math.max(120, viewportW - 16));
    const iconCenter = rect.left + rect.width / 2;
    const arrowHalf = 10; /* half of the rotated 14px arrow */
    /* Keep the menu on screen and shift it if needed so the arrow sits on the icon's centre.
       Positions are converted to be relative to .account-wrap, the menu's positioned parent. */
    let left = Math.max(8, Math.min(rect.right - 8, viewportW - width - 8));
    left = Math.min(left, Math.max(8, iconCenter - arrowHalf));
    accountMenu.style.width = width + 'px';
    accountMenu.style.left = (left - wrap.left) + 'px';
    accountMenu.style.top = (rect.bottom - wrap.top + 10) + 'px';
    accountMenu.style.setProperty('--arrow-x', (iconCenter - left) + 'px');
  }

  function buildMenu() {
    const user = currentSession.user;
    const profile = currentSession.profile;
    const role = profile ? profile.role : null;
    accountMenu.textContent = '';

    function addHeading(text, className) {
      const p = document.createElement('p');
      p.className = className;
      p.textContent = text;
      accountMenu.append(p);
    }

    function addLink(text, href, className) {
      const a = document.createElement('a');
      a.className = 'account-item' + (className ? ' ' + className : '');
      a.href = href;
      a.textContent = text;
      a.addEventListener('click', () => closeMenu());
      accountMenu.append(a);
      return a;
    }

    function addButton(text, onClick, className) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'account-item' + (className ? ' ' + className : '');
      btn.textContent = text;
      btn.addEventListener('click', () => {
        onClick();
        closeMenu();
      });
      accountMenu.append(btn);
      return btn;
    }

    if (!user) {
      addHeading('Welcome to Campus Market', 'account-welcome');
      addButton('Sign in', () => { window.location.href = 'login.html'; }, 'account-signin');
      addLink('Create account', 'login.html?mode=signup', 'account-create');
      const divider = document.createElement('div');
      divider.className = 'account-divider';
      accountMenu.append(divider);
      addLink('Orders', 'login.html');
      addLink('Settings', 'settings.html', 'account-settings');
    } else {
      const displayName = (profile && profile.name) ? profile.name : user.email;
      addHeading('Signed in as ' + displayName, 'account-welcome');
      const verified = document.createElement('span');
      verified.className = 'verified-tag';
      verified.textContent = '✓ Verified';
      verified.title = 'Logged in';
      accountMenu.append(verified);
      const divider = document.createElement('div');
      divider.className = 'account-divider';
      accountMenu.append(divider);
      addLink('Account details', 'settings.html', 'account-profile');
      const ordersHref = role === 'seller' ? 'seller-orders.html' : 'my-orders.html';
      addLink('Orders', ordersHref);
      if (role === 'seller') addLink('My listings', 'my-listings.html');
      addLink('Settings', 'settings.html', currentPage === 'settings.html' ? 'account-settings is-current' : 'account-settings');

      addButton('Log out', async () => {
        try { sessionStorage.setItem('cm_auth_logout', '1'); } catch { /* storage may be unavailable */ }
        await sb.auth.signOut();
        window.location.href = 'index.html';
      }, 'account-logout');
    }
  }

  function openMenu(viaHover) {
    if (menuOpen) return;
    menuOpen = true;
    openedByHover = Boolean(viaHover);
    buildMenu();
    accountMenu.hidden = false;
    accountBtn.setAttribute('aria-expanded', 'true');
    clampMenu();
  }

  function closeMenu(returnFocus) {
    if (!menuOpen) return;
    menuOpen = false;
    openedByHover = false;
    accountMenu.hidden = true;
    accountBtn.setAttribute('aria-expanded', 'false');
    if (returnFocus) accountBtn.focus();
  }

  accountBtn.addEventListener('click', () => {
    /* Hover already opened the menu on desktop: the first click should not close it. */
    if (menuOpen && openedByHover) {
      openedByHover = false;
      return;
    }
    if (menuOpen) closeMenu();
    else openMenu(false);
  });

  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    accountWrap.addEventListener('mouseenter', () => openMenu(true));
    accountWrap.addEventListener('mouseleave', () => closeMenu());
  }

  document.addEventListener('pointerdown', (e) => {
    if (menuOpen && !accountWrap.contains(e.target)) closeMenu();
  });

  document.addEventListener('keydown', (e) => {
    if (!menuOpen) {
      if (e.key === 'ArrowDown' && document.activeElement === accountBtn) {
        e.preventDefault();
        openMenu();
        const first = accountMenu.querySelector('a, button');
        if (first) first.focus();
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu(true);
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = [...accountMenu.querySelectorAll('a, button:not(:disabled)')];
      if (!items.length) return;
      e.preventDefault();
      const idx = items.indexOf(document.activeElement);
      const next = e.key === 'ArrowDown'
        ? (idx + 1) % items.length
        : (idx <= 0 ? items.length - 1 : idx - 1);
      items[next].focus();
    }
  });

  window.addEventListener('resize', () => { if (menuOpen) clampMenu(); });
  window.addEventListener('scroll', () => { if (menuOpen) closeMenu(); }, true);

  /* ---------- Navigation (desktop top nav + mobile bottom nav) ---------- */

  const ICONS = {
    market: ['M3 10.5 12 3l9 7.5', 'M5 9.5V21h14V9.5', 'M9 21v-6h6v6'],
    orders: ['M6 7V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2', 'M3 7h18v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z', 'M16 11a4 4 0 0 1-8 0'],
    sell: ['M12 5v14', 'M5 12h14'],
    items: ['M3 7l9-4 9 4-9 4z', 'M3 7v10l9 4 9-4V7', 'M12 11v10'],
    inbox: ['M3 13l3-8h12l3 8', 'M3 13v6h18v-6', 'M3 13h5l1 3h6l1-3h5'],
    delivery: ['M3 7h11v9H3z', 'M14 10h4l3 3v3h-7', 'M7 19h2', 'M16 19h2'],
    clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18', 'M12 7v5l3 2'],
    shield: ['M12 3 19 6v5.5c0 4.6-3.2 7.8-7 9.5-3.8-1.7-7-4.9-7-9.5V6l7-3z', 'm9 12 2 2 4-4'],
    profile: ['M20 21a8 8 0 0 0-16 0', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8'],
    categories: ['M4 5h16', 'M4 12h16', 'M4 19h16'],
    grid: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
    list: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4.5 6h.01', 'M4.5 12h.01', 'M4.5 18h.01'],
    close: ['M18 6 6 18', 'm6 6 12 12'],
    'chevron-right': ['m9 6 6 6-6 6']
  };

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    if (name === 'more') {
      for (const cx of [5, 12, 19]) {
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', String(cx));
        dot.setAttribute('cy', '12');
        dot.setAttribute('r', '1.7');
        dot.setAttribute('fill', 'currentColor');
        dot.setAttribute('stroke', 'none');
        svg.append(dot);
      }
      return svg;
    }
    for (const d of ICONS[name] || []) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    return svg;
  }

  /* Sheet icons can only be built once ICONS exists. */
  moreSheet.querySelectorAll('a.more-item').forEach((row) => {
    const lead = icon(row.dataset.moreIcon);
    lead.classList.add('more-item-icon');
    const chev = row.querySelector('.more-chevron');
    chev.append(icon('chevron-right'));
    row.insertBefore(lead, row.firstChild);
  });
  moreCloseBtn.append(icon('close'));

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

    if (role !== 'seller' && moreOpen) setMoreOpen(false, false);

    nav.textContent = '';
    bottomNav.textContent = '';

    function deskLink(href, text) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = text;
      if (href === currentPage) a.setAttribute('aria-current', 'page');
      nav.append(a);
    }

    /* Laptop: Home, Categories, then the role items, in "Navigation by role" order. */
    deskLink('index.html', 'Home');

    const catTrigger = document.createElement('button');
    catTrigger.id = 'cat-menu-btn';
    catTrigger.type = 'button';
    catTrigger.className = 'cat-menu-trigger';
    catTrigger.dataset.openCategories = '';
    catTrigger.setAttribute('aria-haspopup', 'true');
    catTrigger.setAttribute('aria-expanded', 'false');
    catTrigger.setAttribute('aria-controls', 'mega-menu');
    catTrigger.append(icon('grid'));
    const catTriggerText = document.createElement('span');
    catTriggerText.textContent = 'Categories';
    catTrigger.append(catTriggerText);
    nav.append(catTrigger);

    if (role === 'seller') {
      deskLink('sell.html', 'Sell');
      deskLink('my-listings.html', 'My listings');
      deskLink('seller-orders.html', 'My orders');
      deskLink('seller-deliveries.html', 'Deliveries');
    } else if (role === 'buyer') {
      deskLink('my-orders.html', 'My orders');
    } else if (role === 'rider') {
      deskLink('rider.html', 'Deliveries');
    }
    if (pending) deskLink('pending.html', 'Approval');
    if (role === 'admin') deskLink('admin.html', 'Admin');

    /* Phone bottom bar: Home, Categories, then role tabs. Sellers keep
       My listings and Deliveries one tap away in the More sheet. */
    addBottomOnly('index.html', 'Home', 'market', currentPage === 'index.html');

    const catTab = document.createElement('button');
    catTab.type = 'button';
    catTab.className = 'bottom-nav-btn';
    catTab.dataset.openCategories = '';
    catTab.setAttribute('aria-haspopup', 'true');
    catTab.setAttribute('aria-expanded', 'false');
    const catLabel = document.createElement('span');
    catLabel.textContent = 'Categories';
    catTab.append(icon('grid'), catLabel);
    bottomNav.append(catTab);

    if (role === 'buyer') {
      addBottomOnly('my-orders.html', 'My orders', 'orders', currentPage === 'my-orders.html');
    } else if (role === 'seller') {
      addBottomOnly('sell.html', 'Sell', 'sell', currentPage === 'sell.html');
      addBottomOnly('seller-orders.html', 'My orders', 'orders', currentPage === 'seller-orders.html');
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.id = 'more-nav-btn';
      moreBtn.className = 'bottom-nav-btn';
      moreBtn.setAttribute('aria-haspopup', 'dialog');
      moreBtn.setAttribute('aria-expanded', String(moreOpen));
      moreBtn.setAttribute('aria-controls', 'more-sheet');
      if (currentPage === 'my-listings.html' || currentPage === 'seller-deliveries.html') {
        moreBtn.setAttribute('aria-current', 'page');
      }
      const moreIco = icon('more');
      moreIco.classList.add('more-tab-icon');
      const moreLabel = document.createElement('span');
      moreLabel.textContent = 'More';
      moreBtn.append(moreIco, moreLabel);
      moreBtn.addEventListener('click', () => setMoreOpen(!moreOpen, false));
      bottomNav.append(moreBtn);
    } else if (role === 'rider') {
      addBottomOnly('rider.html', 'Deliveries', 'delivery', currentPage === 'rider.html');
    } else if (role === 'admin') {
      addBottomOnly('admin.html', 'Admin', 'shield', currentPage === 'admin.html');
    }

    userBar.textContent = '';

    currentSession = { user, profile };
    renderAccountIcon(user, profile);
    if (menuOpen) {
      if (!user) closeMenu();
      else buildMenu();
    }
  }

  /* The single shared auth-state module drives all header updates. */
  window.addEventListener('cm:auth-changed', (e) => {
    render(e.detail.user, e.detail.profile);
    if (!e.detail.user && window.campusCart) window.campusCart.close();
  });
  window.marketSession.then(({ user, profile }) => render(user, profile));
})();
