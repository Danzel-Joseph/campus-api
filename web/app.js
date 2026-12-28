const resultsEl = document.getElementById('results');
const searchEl = document.getElementById('search');
const chipsEl = document.getElementById('chips');
const panelEl = document.getElementById('filter-panel');
const filterBtn = document.getElementById('filter-btn');
const flagEl = filterBtn ? filterBtn.querySelector('.filter-flag') : null;
const countEl = document.getElementById('result-count');
const titleEl = document.getElementById('section-title');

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
      if (priceInput) priceInput.value = saved.maxPrice === null ? '' : String(saved.maxPrice);
    }
    if (['newest', 'price_asc', 'price_desc'].includes(saved.sort)) {
      filters.sort = saved.sort;
      if (sortSelect) sortSelect.value = saved.sort;
    }
  } catch { /* ignore bad saved state */ }
}

function syncChips() {
  chipsEl.querySelectorAll('[data-category]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.category === filters.category));
  });
}

function selectCategory(category) {
  filters.category = category;
  syncChips();
  if (ready) loadListings();
}

function buildChips() {
  chipsEl.textContent = '';

  const all = document.createElement('button');
  all.type = 'button';
  all.className = 'chip';
  all.dataset.category = 'All';
  all.textContent = 'All';
  all.setAttribute('aria-pressed', String(filters.category === 'All'));
  all.addEventListener('click', () => selectCategory('All'));
  chipsEl.append(all);

  for (const name of CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.dataset.category = name;
    btn.textContent = name;
    btn.setAttribute('aria-pressed', String(filters.category === name));
    btn.addEventListener('click', () => selectCategory(name));
    chipsEl.append(btn);
  }
}

function filtersActive() {
  return filters.maxPrice !== null || filters.sort !== 'newest';
}

function syncFilterUI() {
  if (flagEl) flagEl.hidden = !filtersActive();
  if (filterBtn) filterBtn.classList.toggle('has-filters', filtersActive());
}

function buildPanel() {
  panelEl.textContent = '';

  const priceLabel = document.createElement('label');
  priceLabel.textContent = 'Max price (GHS)';
  priceInput = document.createElement('input');
  priceInput.type = 'number';
  priceInput.min = '0';
  priceInput.step = '0.01';
  priceInput.inputMode = 'decimal';
  priceInput.placeholder = 'No limit';
  priceInput.value = filters.maxPrice === null ? '' : String(filters.maxPrice);
  priceLabel.append(priceInput);

  const sortLabel = document.createElement('label');
  sortLabel.textContent = 'Sort by';
  sortSelect = document.createElement('select');
  for (const [value, label] of [
    ['newest', 'Newest'],
    ['price_asc', 'Price: low to high'],
    ['price_desc', 'Price: high to low']
  ]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    sortSelect.append(option);
  }
  sortSelect.value = filters.sort;
  sortLabel.append(sortSelect);

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'secondary';
  clearBtn.textContent = 'Clear filters';
  clearBtn.addEventListener('click', () => {
    filters.maxPrice = null;
    filters.sort = 'newest';
    priceInput.value = '';
    sortSelect.value = 'newest';
    syncFilterUI();
    if (ready) loadListings();
  });

  panelEl.append(priceLabel, sortLabel, clearBtn);

  function apply() {
    const raw = priceInput.value.trim();
    const num = Number(raw);
    filters.maxPrice = raw === '' || !Number.isFinite(num) || num < 0 ? null : num;
    filters.sort = sortSelect.value;
    syncFilterUI();
    if (ready) loadListings();
  }

  priceInput.addEventListener('input', apply);
  sortSelect.addEventListener('change', apply);
}

function togglePanel() {
  if (!panelEl) return;
  const open = panelEl.hidden;
  panelEl.hidden = !open;
  if (filterBtn) filterBtn.setAttribute('aria-expanded', String(open));
  return open;
}

/* Settings in the account dropdown opens the existing price/sort filters. */
window.openMarketSettings = () => {
  if (!panelEl) return;
  panelEl.hidden = false;
  if (filterBtn) filterBtn.setAttribute('aria-expanded', 'true');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  panelEl.scrollIntoView({ block: 'nearest' });
};

function refreshChrome() {
  const searching = searchEl.value.trim() !== '';
  const cat = filters.category !== 'All';
  titleEl.textContent = searching || cat || filtersActive() ? 'Results' : 'Campus finds';
  if (cat) {
    countEl.textContent = filters.category;
  } else {
    countEl.textContent = '';
  }
}

function showSkeleton() {
  resultsEl.textContent = '';
  for (let i = 0; i < 6; i += 1) {
    const card = document.createElement('div');
    card.className = 'card product-card';
    card.innerHTML =
      '<div class="skeleton-photo"></div>' +
      '<div class="product-body">' +
      '  <div class="skeleton-line" style="width: 50%;"></div>' +
      '  <div class="skeleton-line" style="width: 90%;"></div>' +
      '  <div class="skeleton-line" style="width: 60%;"></div>' +
      '</div>';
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
      showMessageState('No items match this search or filter.', 'Clear filters', () => {
        searchEl.value = '';
        filters.category = 'All';
        filters.maxPrice = null;
        filters.sort = 'newest';
        if (priceInput) priceInput.value = '';
        if (sortSelect) sortSelect.value = 'newest';
        syncChips();
        syncFilterUI();
        loadListings();
      });
    } else {
      showMessageState('No items are listed yet. Check back soon.', null, null);
    }
    return;
  }

  resultsEl.textContent = '';
  for (const item of data) {
    resultsEl.append(buildProduct(item, { sessionUser, sessionProfile }));
  }
}

searchEl.addEventListener('input', () => {
  if (!ready) return;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadListings, 250);
});

if (filterBtn) filterBtn.addEventListener('click', togglePanel);

async function init() {
  buildChips();
  buildPanel();
  restoreFilters();
  const urlCategory = new URLSearchParams(window.location.search).get('category');
  if (urlCategory && (CATEGORIES.includes(urlCategory) || urlCategory === 'All')) {
    filters.category = urlCategory;
  }
  syncChips();
  syncFilterUI();

  const session = window.marketSession
    ? await window.marketSession
    : { user: null, profile: null };
  sessionUser = session.user;
  sessionProfile = session.profile;

  ready = true;
  loadListings();
}

init();
