const resultsEl = document.getElementById('results');
const searchEl = document.getElementById('search');
const chipsEl = document.getElementById('chips');
const panelEl = document.getElementById('filter-panel');
const filterBtn = document.getElementById('filter-btn');
const flagEl = filterBtn.querySelector('.filter-flag');
const countEl = document.getElementById('result-count');
const titleEl = document.getElementById('section-title');
const quickEl = document.getElementById('quick');
const greetingEl = document.getElementById('greeting');
const greetingSubEl = document.getElementById('greeting-sub');

const CATEGORIES = ['Food', 'Drinks', 'Books', 'Electronics', 'Fashion', 'Services', 'Other'];
const FILTERS_KEY = 'cm_market_filters';

let sessionUser = null;
let sessionProfile = null;
let latestRequest = 0;
let ready = false;
let searchTimer = null;
let priceInput = null;
let sortSelect = null;

const filters = { category: 'All', maxPrice: null, sort: 'newest' };

/* ---------- Small icons ---------- */

const SVG_NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  orders: ['M6 3h12v18l-3-2-3 2-3-2-3 2z', 'M9 8h6', 'M9 12h6'],
  sell: ['M12 5v14', 'M5 12h14'],
  items: ['M3 7l9-4 9 4-9 4z', 'M3 7v10l9 4 9-4V7', 'M12 11v10'],
  inbox: ['M3 13l3-8h12l3 8', 'M3 13v6h18v-6', 'M3 13h5l1 3h6l1-3h5'],
  delivery: ['M3 7h11v9H3z', 'M14 10h4l3 3v3h-7', 'M7 19h2', 'M16 19h2'],
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18', 'M12 7v5l3 2'],
  shield: ['M12 3 19 6v5.5c0 4.6-3.2 7.8-7 9.5-3.8-1.7-7-4.9-7-9.5V6l7-3z', 'm9 12 2 2 4-4']
};

function icon(name, size) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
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

/* ---------- Greeting and shortcuts ---------- */

function renderGreeting() {
  const name = sessionProfile && sessionProfile.name
    ? sessionProfile.name.trim().split(/\s+/)[0]
    : '';

  if (name) {
    greetingEl.textContent = 'Hey, ' + name;
    greetingSubEl.textContent = 'What are you looking for today?';
  } else {
    greetingEl.textContent = 'Find it on campus';
    greetingSubEl.textContent = sessionUser
      ? 'Food, books, gadgets and more from students near you.'
      : 'Browse now and log in when you are ready to order.';
  }
}

function quickItems() {
  if (!sessionUser || !sessionProfile) return [];

  const role = sessionProfile.role;
  const pending = role === 'buyer' && sessionProfile.requested_role;

  if (role === 'seller') {
    return [
      ['sell.html', 'Sell an item', 'sell'],
      ['my-listings.html', 'My items', 'items'],
      ['seller-orders.html', 'Orders', 'inbox'],
      ['seller-deliveries.html', 'Deliveries', 'delivery']
    ];
  }
  if (role === 'rider') return [['rider.html', 'Deliveries', 'delivery']];
  if (role === 'admin') return [['admin.html', 'Admin', 'shield']];

  const items = [['my-orders.html', 'My orders', 'orders']];
  if (pending) items.push(['pending.html', 'Approval', 'clock']);
  return items;
}

function renderQuick() {
  quickEl.textContent = '';
  for (const [href, label, iconName] of quickItems()) {
    const link = document.createElement('a');
    link.href = href;

    const box = document.createElement('span');
    box.className = 'quick-ico';
    box.append(icon(iconName, 24));

    const text = document.createElement('span');
    text.textContent = label;

    link.append(box, text);
    quickEl.append(link);
  }
}

/* ---------- Categories and filters ---------- */

function saveFilters() {
  try {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({
      search: searchEl.value,
      category: filters.category,
      maxPrice: filters.maxPrice,
      sort: filters.sort
    }));
  } catch { /* storage may be unavailable */ }
}

function restoreFilters() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(FILTERS_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return;
    if (typeof saved.search === 'string') searchEl.value = saved.search;
    if (CATEGORIES.includes(saved.category) || saved.category === 'All') filters.category = saved.category;
    if (saved.maxPrice === null || (Number.isFinite(Number(saved.maxPrice)) && Number(saved.maxPrice) >= 0)) {
      filters.maxPrice = saved.maxPrice === null ? null : Number(saved.maxPrice);
      priceInput.value = saved.maxPrice === null ? '' : String(saved.maxPrice);
    }
    if (['newest', 'price_asc', 'price_desc'].includes(saved.sort)) {
      filters.sort = saved.sort;
      sortSelect.value = saved.sort;
    }
  } catch { /* ignore bad saved state */ }
}

function syncChips() {
  for (const chip of chipsEl.children) {
    chip.setAttribute('aria-pressed', String(chip.textContent === filters.category));
  }
}

function buildChips() {
  chipsEl.textContent = '';
  for (const name of ['All', ...CATEGORIES]) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = name;
    chip.addEventListener('click', () => {
      filters.category = name;
      syncChips();
      loadListings();
    });
    chipsEl.append(chip);
  }
  syncChips();
}

function buildPanel() {
  const row = document.createElement('div');
  row.className = 'filter-row';

  const priceLabel = document.createElement('label');
  priceLabel.textContent = 'Max price (GHS)';
  priceInput = document.createElement('input');
  priceInput.type = 'number';
  priceInput.min = '0';
  priceInput.step = '1';
  priceInput.placeholder = 'Any';
  priceInput.addEventListener('input', () => {
    const value = Number(priceInput.value);
    filters.maxPrice = priceInput.value !== '' && Number.isFinite(value) && value >= 0 ? value : null;
    loadListings();
  });
  priceLabel.append(priceInput);

  const sortLabel = document.createElement('label');
  sortLabel.textContent = 'Sort by';
  sortSelect = document.createElement('select');
  const sortOptions = [
    ['newest', 'Newest'],
    ['price_asc', 'Price: low to high'],
    ['price_desc', 'Price: high to low']
  ];
  for (const [value, text] of sortOptions) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    sortSelect.append(option);
  }
  sortSelect.addEventListener('change', () => {
    filters.sort = sortSelect.value;
    loadListings();
  });
  sortLabel.append(sortSelect);

  row.append(priceLabel, sortLabel);

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'secondary filter-reset';
  reset.textContent = 'Reset filters';
  reset.addEventListener('click', resetAll);

  panelEl.append(row, reset);
}

function filtersActive() {
  return filters.maxPrice !== null || filters.sort !== 'newest';
}

function refreshChrome() {
  flagEl.hidden = !filtersActive();
  const anyActive = searchEl.value.trim() !== '' || filters.category !== 'All' || filtersActive();
  titleEl.textContent = anyActive ? 'Results' : 'Fresh on campus';
}

function resetAll() {
  searchEl.value = '';
  filters.category = 'All';
  filters.maxPrice = null;
  filters.sort = 'newest';
  priceInput.value = '';
  sortSelect.value = 'newest';
  syncChips();
  loadListings();
}

filterBtn.addEventListener('click', () => {
  const open = panelEl.hidden;
  panelEl.hidden = !open;
  filterBtn.setAttribute('aria-expanded', String(open));
});

/* ---------- Product cards (shared: product-card.js) ---------- */

function showSkeleton() {
  resultsEl.textContent = '';
  for (let i = 0; i < 6; i++) {
    const card = document.createElement('div');
    card.className = 'card product-card';

    const photo = document.createElement('div');
    photo.className = 'skeleton-photo';

    const body = document.createElement('div');
    body.className = 'product-body';
    for (const width of ['50%', '90%', '60%']) {
      const line = document.createElement('div');
      line.className = 'skeleton-line';
      line.style.width = width;
      body.append(line);
    }

    card.append(photo, body);
    resultsEl.append(card);
  }
}

async function loadListings() {
  const myRequest = ++latestRequest;
  const query = searchEl.value.trim();
  saveFilters();
  refreshChrome();
  showSkeleton();

  let request = sb.from('listings')
    .select('id, seller_id, title, price_ghs, stock, photo_url, category, profiles(name)')
    .eq('is_active', true);

  if (query) request = request.ilike('title', '%' + query + '%');
  if (filters.category !== 'All') request = request.eq('category', filters.category);
  if (filters.maxPrice !== null) request = request.lte('price_ghs', filters.maxPrice);

  if (filters.sort === 'price_asc') {
    request = request.order('price_ghs', { ascending: true });
  } else if (filters.sort === 'price_desc') {
    request = request.order('price_ghs', { ascending: false });
  } else {
    request = request.order('created_at', { ascending: false });
  }

  const { data, error } = await request;
  if (myRequest !== latestRequest) return;

  if (error || !data) {
    countEl.textContent = '';
    showMessageState('Could not load items. Check your connection and try again.', 'Try again', loadListings);
    return;
  }

  countEl.textContent = data.length + (data.length === 1 ? ' item' : ' items');

  if (data.length === 0) {
    const filtered = query !== '' || filters.category !== 'All' || filtersActive();
    if (filtered) {
      showMessageState('No items match your search.', 'Clear search and filters', resetAll);
    } else {
      showMessageState('No items for sale yet. Check back soon.');
    }
    return;
  }

  resultsEl.textContent = '';
  for (const item of data) {
    resultsEl.append(buildProduct(item, { sessionUser, sessionProfile }));
  }
}

/* ---------- Start ---------- */

searchEl.addEventListener('input', () => {
  if (!ready) return;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadListings, 250);
});

async function init() {
  document.body.classList.add('market-wide');
  buildChips();
  buildPanel();
  restoreFilters();
  syncChips();

  const session = window.marketSession
    ? await window.marketSession
    : { user: null, profile: null };
  sessionUser = session.user;
  sessionProfile = session.profile;

  renderGreeting();
  renderQuick();

  ready = true;
  await loadListings();
}

init();