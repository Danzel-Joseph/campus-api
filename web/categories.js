/* All categories mega menu: live listings from Supabase, no browser-side prices or libraries. */

(function () {
  const PHOTO_BASE = SB_URL + '/storage/v1/object/public/listing-photos/';
  const LISTINGS_QUERY = 'id, seller_id, title, price_ghs, stock, photo_url, category, created_at, is_active';

  /* Official Lucide SVG paths, pasted inline. */
  const ICONS = {
    'For you': '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/>',
    'Food': '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2zm0 0v7"/>',
    'Drinks': '<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"/><path d="M5 8h14"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/><path d="m12 8 1-6h2"/>',
    'Books': '<path d="M12 5v16"/><path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z"/>',
    'Electronics': '<path d="M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2z"/><path d="M20.054 15.987H3.946"/>',
    'Fashion': '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23"/>',
    'Services': '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    'Other': '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>'
  };

  const CATEGORIES = ['For you', 'Food', 'Drinks', 'Books', 'Electronics', 'Fashion', 'Services', 'Other'];
  const CLOSE_ICON = '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';

  function makeSvg(inner) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = inner;
    return svg;
  }

  /* ---------- DOM ---------- */

  const backdrop = document.createElement('div');
  backdrop.className = 'mega-backdrop';
  backdrop.hidden = true;

  const panel = document.createElement('section');
  panel.id = 'mega-menu';
  panel.className = 'mega-menu';
  panel.setAttribute('aria-label', 'All categories');
  panel.hidden = true;
  panel.innerHTML =
    '<div class="mega-inner">' +
    '  <div class="mega-side">' +
    '    <div class="mega-side-head">Categories</div>' +
    '    <div id="mega-cats" class="mega-cats" role="tablist" aria-label="Categories"></div>' +
    '  </div>' +
    '  <div class="mega-main">' +
    '    <div class="mega-main-head">' +
    '      <h2 id="mega-title">For you</h2>' +
    '      <a id="mega-view-all" class="mega-view-all" href="index.html">View all</a>' +
    '      <button type="button" id="mega-close" class="mega-close" aria-label="Close categories">' +
    '      </button>' +
    '    </div>' +
    '    <div id="mega-items" class="mega-items" aria-live="polite"></div>' +
    '  </div>' +
    '</div>';

  panel.querySelector('#mega-close').append(makeSvg(CLOSE_ICON));
  document.body.append(backdrop, panel);

  const catsEl = panel.querySelector('#mega-cats');
  const titleEl = panel.querySelector('#mega-title');
  const viewAllEl = panel.querySelector('#mega-view-all');
  const itemsEl = panel.querySelector('#mega-items');
  const closeBtn = panel.querySelector('#mega-close');

  /* ---------- State ---------- */

  let openState = false;
  let selected = 'For you';
  let listings = [];
  let loading = false;
  let loadSeq = 0;
  let hoverTimer = null;
  let closeTimer = null;
  let historyPushed = false;
  let navigating = false;

  function triggers() {
    return [...document.querySelectorAll('[data-open-categories]')];
  }

  function syncTriggers() {
    for (const btn of triggers()) btn.setAttribute('aria-expanded', String(openState));
  }

  function position() {
    const header = document.getElementById('site-header');
    const bottom = header ? Math.round(header.getBoundingClientRect().bottom) : 0;
    backdrop.style.top = bottom + 'px';
    panel.style.top = bottom + 'px';
    panel.style.maxHeight = 'calc(100vh - ' + bottom + 'px - 10px)';
  }

  function sellerHref(item) {
    return 'seller.html?seller=' + encodeURIComponent(item.seller_id)
      + '&item=' + encodeURIComponent(item.id);
  }

  function buildCategoryButtons() {
    catsEl.textContent = '';
    for (const name of CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mega-cat';
      btn.dataset.category = name;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(name === selected));
      btn.append(makeSvg(ICONS[name]));
      const label = document.createElement('span');
      label.textContent = name;
      btn.append(label);

      btn.addEventListener('click', () => selectCategory(name, true));
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        btn.addEventListener('mouseenter', () => {
          clearTimeout(hoverTimer);
          clearTimeout(closeTimer);
          hoverTimer = setTimeout(() => selectCategory(name, false), 120);
        });
      }
      catsEl.append(btn);
    }
  }

  function markSelected() {
    catsEl.querySelectorAll('.mega-cat').forEach((btn) => {
      const active = btn.dataset.category === selected;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-selected', String(active));
      if (active) btn.setAttribute('tabindex', '0');
      else btn.setAttribute('tabindex', '-1');
    });
  }

  function itemsFor(category) {
    if (category === 'For you') return listings.slice(0, 12);
    return listings.filter((item) => item.category === category).slice(0, 12);
  }

  function renderItems() {
    titleEl.textContent = selected;
    viewAllEl.href = selected === 'For you'
      ? 'index.html'
      : 'index.html?category=' + encodeURIComponent(selected);

    itemsEl.textContent = '';

    if (loading) {
      const msg = document.createElement('p');
      msg.className = 'muted mega-empty';
      msg.textContent = 'Loading items…';
      itemsEl.append(msg);
      return;
    }

    const items = itemsFor(selected);
    if (items.length === 0) {
      const msg = document.createElement('p');
      msg.className = 'muted mega-empty';
      msg.textContent = 'Nothing here yet';
      itemsEl.append(msg);
      return;
    }

    for (const item of items) {
      const link = document.createElement('a');
      link.className = 'mega-item';
      link.href = sellerHref(item);
      link.setAttribute('aria-label', item.title + ' — view seller items');

      const circle = document.createElement('span');
      circle.className = 'mega-circle';
      if (item.photo_url && item.photo_url.startsWith(PHOTO_BASE)) {
        const img = document.createElement('img');
        img.src = item.photo_url;
        img.alt = '';
        img.loading = 'lazy';
        img.addEventListener('error', () => {
          circle.textContent = (item.title || '?').trim().charAt(0).toUpperCase() || '?';
          circle.classList.add('is-empty');
        }, { once: true });
        circle.append(img);
      } else {
        circle.classList.add('is-empty');
        circle.textContent = (item.title || '?').trim().charAt(0).toUpperCase() || '?';
      }

      const label = document.createElement('span');
      label.className = 'mega-item-title';
      label.textContent = item.title;

      link.append(circle, label);
      link.addEventListener('click', () => {
        navigating = true; /* let the browser follow the link without history.back() */
        close();
      });
      itemsEl.append(link);
    }
  }

  function selectCategory(name, fromClick) {
    if (!CATEGORIES.includes(name)) return;
    selected = name;
    markSelected();
    renderItems();
    if (fromClick && window.innerWidth <= 700) {
      const row = [...catsEl.querySelectorAll('.mega-cat')].find((b) => b.dataset.category === name);
      if (row) row.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    }
  }

  async function loadListings() {
    const seq = ++loadSeq;
    loading = true;
    renderItems();

    const { data, error } = await sb.from('listings')
      .select(LISTINGS_QUERY)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (seq !== loadSeq) return;
    loading = false;
    listings = error || !data ? [] : data;
    renderItems();
  }

  function open() {
    clearTimeout(closeTimer);
    clearTimeout(hoverTimer);
    if (openState) return;
    openState = true;
    panel.hidden = false;
    backdrop.hidden = false;
    document.body.classList.add('mega-open');
    syncTriggers();
    position();
    markSelected();
    loadListings();

    if (!historyPushed) {
      history.pushState({ cmMegaMenu: true }, '');
      historyPushed = true;
    }
  }

  function close(returnFocus) {
    clearTimeout(closeTimer);
    clearTimeout(hoverTimer);
    if (!openState) return;
    openState = false;
    panel.hidden = true;
    backdrop.hidden = true;
    document.body.classList.remove('mega-open');
    syncTriggers();

    if (historyPushed) {
      historyPushed = false;
      if (!navigating) history.back();
      navigating = false;
    }
    if (returnFocus) {
      const trigger = document.getElementById('cat-menu-btn');
      if (trigger) trigger.focus();
    }
  }

  function scheduleClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => close(), 180);
  }

  function cancelClose() {
    clearTimeout(closeTimer);
    clearTimeout(hoverTimer);
  }

  /* ---------- Events ---------- */

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-open-categories]');
    if (trigger) {
      e.preventDefault();
      if (openState) close();
      else open();
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (openState && !panel.contains(e.target) && !e.target.closest('[data-open-categories]')) {
      close();
    }
  });

  document.addEventListener('click', (e) => {
    if (openState && !panel.contains(e.target) && !e.target.closest('[data-open-categories]')) {
      close();
    }
  });

  backdrop.addEventListener('click', () => close());

  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.addEventListener('mouseover', (e) => {
      if (e.target.closest('[data-open-categories]')) {
        cancelClose();
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(open, 100);
      }
    });
    document.addEventListener('mouseout', (e) => {
      if (e.target.closest('[data-open-categories]')) {
        clearTimeout(hoverTimer);
        scheduleClose();
      }
    });
    panel.addEventListener('mouseenter', cancelClose);
    panel.addEventListener('mouseleave', scheduleClose);
  }

  closeBtn.addEventListener('click', () => close(true));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openState) {
      e.preventDefault();
      close(true);
      return;
    }

    const trigger = document.getElementById('cat-menu-btn');
    if (!openState) {
      if (trigger && document.activeElement === trigger &&
          (e.key === 'ArrowDown' || e.key === 'ArrowRight')) {
        e.preventDefault();
        open();
        const active = catsEl.querySelector('.mega-cat.is-selected') || catsEl.querySelector('.mega-cat');
        if (active) active.focus();
      }
      return;
    }

    /* Keep Tab focus inside the open panel. */
    if (e.key === 'Tab') {
      const focusables = [...panel.querySelectorAll('a[href], button:not([disabled]), [tabindex="0"]')]
        .filter((el) => el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!panel.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
        return;
      }
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }

    const catBtns = [...catsEl.querySelectorAll('.mega-cat')];
    const activeCat = e.target.closest('.mega-cat');
    if (activeCat && ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)) {
      e.preventDefault();
      const idx = catBtns.indexOf(activeCat);
      const delta = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1;
      const next = catBtns[(idx + delta + catBtns.length) % catBtns.length];
      next.focus();
      selectCategory(next.dataset.category, false);
    }
  });

  window.addEventListener('resize', () => { if (openState) position(); });
  window.addEventListener('scroll', () => { if (openState) position(); }, true);
  window.addEventListener('popstate', () => {
    if (historyPushed) {
      historyPushed = false;
      close();
    }
  });

  buildCategoryButtons();
  markSelected();
  renderItems();
})();
