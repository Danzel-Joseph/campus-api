const resultsEl = document.getElementById('results');
const searchEl = document.getElementById('search');
const chipsEl = document.getElementById('chips');
const panelEl = document.getElementById('filter-panel');
const filterBtn = document.getElementById('filter-btn');
const filterCountEl = document.getElementById('filter-count');
const backdropEl = document.getElementById('filter-backdrop');
const appliedRowEl = document.getElementById('applied-filters');
const appliedChipsEl = document.getElementById('applied-chips');
const countEl = document.getElementById('result-count');
const titleEl = document.getElementById('section-title');

const CATEGORIES = ['Food', 'Drinks', 'Books', 'Electronics', 'Fashion', 'Services', 'Other'];
const FILTERS_KEY = 'cm_market_filters';

let sessionUser = null;
let sessionProfile = null;
let latestRequest = 0;
let ready = false;
let searchTimer = null;
/* The panel edits a draft copy; applied filters change only on "Show results". */
let draft = null;
let panelRefs = null;

const filters = { category: 'All', minPrice: null, maxPrice: null, sort: 'newest' };

function saveFilters() {
  try {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({
      search: searchEl.value,
      category: filters.category,
      minPrice: filters.minPrice,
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
    if (saved.minPrice === null || (Number.isFinite(Number(saved.minPrice)) && Number(saved.minPrice) >= 0)) {
      filters.minPrice = saved.minPrice === null ? null : Number(saved.minPrice);
    }
    if (saved.maxPrice === null || (Number.isFinite(Number(saved.maxPrice)) && Number(saved.maxPrice) >= 0)) {
      filters.maxPrice = saved.maxPrice === null ? null : Number(saved.maxPrice);
    }
    if (filters.minPrice !== null && filters.maxPrice !== null && filters.minPrice > filters.maxPrice) {
      filters.maxPrice = null;
    }
    if (['newest', 'price_asc', 'price_desc'].includes(saved.sort)) {
      filters.sort = saved.sort;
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

const SLIDER_MAX = 2500;
const QUICK_PRICES = [
  { min: 0, max: 50, label: 'Under 50' },
  { min: 50, max: 200, label: '50–200' },
  { min: 200, max: 1000, label: '200–1000' },
  { min: 1000, max: null, label: 'Over 1000' }
];
const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' },
  { value: 'price_asc', label: 'Price: low to high', icon: '<path d="M8 4v13M4 13l4 4 4-4"/><path d="M16 20V7M12 11l4-4 4 4"/>' },
  { value: 'price_desc', label: 'Price: high to low', icon: '<path d="M8 20V7M4 11l4-4 4 4"/><path d="M16 4v13M12 13l4 4 4-4"/>' }
];

function priceActiveOf(state) {
  return state.minPrice !== null || state.maxPrice !== null;
}

function draftInvalid() {
  return draft && draft.minPrice !== null && draft.maxPrice !== null && draft.minPrice > draft.maxPrice;
}

function activeCountOf(state) {
  const priceOk = priceActiveOf(state) && !(state.minPrice !== null && state.maxPrice !== null && state.minPrice > state.maxPrice);
  return (priceOk ? 1 : 0) + (state.sort !== 'newest' ? 1 : 0);
}

function filtersActive() {
  return priceActiveOf(filters) || filters.sort !== 'newest';
}

function priceChipLabel() {
  if (filters.minPrice !== null && filters.maxPrice !== null) return 'GHS ' + filters.minPrice + '–' + filters.maxPrice;
  if (filters.minPrice !== null) return 'GHS ' + filters.minPrice + '+';
  return 'GHS up to ' + filters.maxPrice;
}

function syncFilterUI() {
  const count = activeCountOf(filters);
  if (filterCountEl) {
    filterCountEl.hidden = count === 0;
    filterCountEl.textContent = String(count);
  }
  if (filterBtn) filterBtn.classList.toggle('has-filters', count > 0);

  if (!appliedRowEl || !appliedChipsEl) return;
  appliedRowEl.hidden = count === 0;
  appliedChipsEl.textContent = '';

  function addAppliedChip(label, removeLabel, onRemove) {
    const chip = document.createElement('div');
    chip.className = 'applied-chip';
    const text = document.createElement('span');
    text.textContent = label;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'applied-chip-remove';
    remove.setAttribute('aria-label', removeLabel);
    remove.textContent = '×';
    remove.addEventListener('click', onRemove);
    chip.append(text, remove);
    appliedChipsEl.append(chip);
  }

  if (priceActiveOf(filters)) {
    addAppliedChip(priceChipLabel(), 'Remove price filter', () => {
      filters.minPrice = null;
      filters.maxPrice = null;
      syncFilterUI();
      if (ready) loadListings();
    });
  }
  if (filters.sort !== 'newest') {
    const sortLabel = SORT_OPTIONS.find((o) => o.value === filters.sort);
    addAppliedChip(sortLabel ? sortLabel.label : filters.sort, 'Remove sort filter', () => {
      filters.sort = 'newest';
      syncFilterUI();
      if (ready) loadListings();
    });
  }
}

function sliderPosition(value, isMax) {
  if (value === null) return isMax ? SLIDER_MAX : 0;
  return Math.max(0, Math.min(SLIDER_MAX, Math.round(value / 10) * 10));
}

function syncDraftUI() {
  if (!draft || !panelRefs) return;
  const invalid = draftInvalid();

  panelRefs.minRange.value = String(sliderPosition(draft.minPrice, false));
  panelRefs.maxRange.value = String(sliderPosition(draft.maxPrice, true));
  const minPos = sliderPosition(draft.minPrice, false);
  const maxPos = sliderPosition(draft.maxPrice, true);
  panelRefs.trackFill.style.left = (minPos / SLIDER_MAX * 100) + '%';
  panelRefs.trackFill.style.width = Math.max(0, (maxPos - minPos) / SLIDER_MAX * 100) + '%';

  if (document.activeElement !== panelRefs.minInput) {
    panelRefs.minInput.value = draft.minPrice === null ? '0' : String(draft.minPrice);
  }
  if (document.activeElement !== panelRefs.maxInput) {
    panelRefs.maxInput.value = draft.maxPrice === null ? '' : String(draft.maxPrice);
  }
  panelRefs.minBox.classList.toggle('is-invalid', invalid);
  panelRefs.maxBox.classList.toggle('is-invalid', invalid);
  panelRefs.errorEl.hidden = !invalid;
  panelRefs.applyBtn.disabled = invalid;

  const hasPrice = priceActiveOf(draft) && !invalid;
  panelRefs.rangeKindEl.hidden = !hasPrice;

  for (const btn of panelRefs.quickBtns) {
    const preset = QUICK_PRICES[Number(btn.dataset.quickIndex)];
    const selected = (draft.minPrice || 0) === preset.min && draft.maxPrice === preset.max;
    btn.setAttribute('aria-pressed', String(selected));
  }
  for (const btn of panelRefs.sortBtns) {
    btn.setAttribute('aria-pressed', String(btn.dataset.sort === draft.sort));
  }

  const count = activeCountOf(draft);
  panelRefs.activeCountEl.textContent = count + ' active';
  panelRefs.activeCountEl.classList.toggle('is-active', count > 0);
}

function parsePriceBox(raw) {
  const text = raw.trim();
  if (text === '') return null;
  const num = Number(text);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.floor(num);
}

function buildPanel() {
  panelEl.innerHTML =
    '<div class="filter-sheet-handle" aria-hidden="true"></div>' +
    '<div class="filter-head">' +
    '  <div class="filter-title-wrap"><h2 class="filter-title">Filters</h2>' +
    '  <span class="filter-active-count" id="filter-active-count">0 active</span></div>' +
    '  <button type="button" class="filter-close" id="filter-close" aria-label="Close filters">' +
    '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>' +
    '  </button>' +
    '</div>' +
    '<div class="filter-body">' +
    '  <div class="filter-section-head"><h3>Price (GHS)</h3><span class="filter-range-kind" id="filter-range-kind" hidden>Custom range</span></div>' +
    '  <div class="filter-slider">' +
    '    <div class="filter-track"><div class="filter-track-fill" id="filter-track-fill"></div></div>' +
    '    <input type="range" id="price-min-range" min="0" max="2500" step="10" value="0" aria-label="Minimum price slider">' +
    '    <input type="range" id="price-max-range" min="0" max="2500" step="10" value="2500" aria-label="Maximum price slider">' +
    '  </div>' +
    '  <div class="filter-scale" aria-hidden="true"><span>0</span><span>200</span><span>1,000</span><span>2,500+</span></div>' +
    '  <div class="filter-price-row">' +
    '    <div class="filter-price-field"><label for="price-min">Min</label>' +
    '      <div class="filter-price-box" id="price-min-box"><span>GHS</span><input id="price-min" type="number" min="0" step="1" inputmode="numeric" placeholder="0" aria-label="Minimum price in GHS"></div></div>' +
    '    <div class="filter-price-field"><label for="price-max">Max</label>' +
    '      <div class="filter-price-box" id="price-max-box"><span>GHS</span><input id="price-max" type="number" min="0" step="1" inputmode="numeric" placeholder="No limit" aria-label="Maximum price in GHS"></div></div>' +
    '  </div>' +
    '  <p class="filter-range-error" id="filter-range-error" role="alert" hidden>⚠ Min must be less than or equal to Max.</p>' +
    '  <div class="filter-quick" role="group" aria-label="Quick price ranges"></div>' +
    '  <h3 class="filter-sort-title">Sort by</h3>' +
    '  <div class="filter-sort-row" role="group" aria-label="Sort by"></div>' +
    '</div>' +
    '<div class="filter-foot">' +
    '  <button type="button" class="filter-clear-btn" id="filter-clear">Clear all</button>' +
    '  <button type="button" class="filter-apply-btn" id="filter-apply">Show results</button>' +
    '</div>';

  panelRefs = {
    activeCountEl: panelEl.querySelector('#filter-active-count'),
    closeBtn: panelEl.querySelector('#filter-close'),
    rangeKindEl: panelEl.querySelector('#filter-range-kind'),
    trackFill: panelEl.querySelector('#filter-track-fill'),
    minRange: panelEl.querySelector('#price-min-range'),
    maxRange: panelEl.querySelector('#price-max-range'),
    minInput: panelEl.querySelector('#price-min'),
    maxInput: panelEl.querySelector('#price-max'),
    minBox: panelEl.querySelector('#price-min-box'),
    maxBox: panelEl.querySelector('#price-max-box'),
    errorEl: panelEl.querySelector('#filter-range-error'),
    applyBtn: panelEl.querySelector('#filter-apply'),
    quickBtns: [],
    sortBtns: []
  };

  const quickRow = panelEl.querySelector('.filter-quick');
  QUICK_PRICES.forEach((preset, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'filter-quick-chip';
    btn.dataset.quickIndex = String(index);
    btn.textContent = preset.label;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => {
      const selected = (draft.minPrice || 0) === preset.min && draft.maxPrice === preset.max;
      if (selected) {
        draft.minPrice = null;
        draft.maxPrice = null;
      } else {
        draft.minPrice = preset.min === 0 ? null : preset.min;
        draft.maxPrice = preset.max;
      }
      syncDraftUI();
    });
    quickRow.append(btn);
    panelRefs.quickBtns.push(btn);
  });

  const sortRow = panelEl.querySelector('.filter-sort-row');
  for (const option of SORT_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'filter-sort-chip';
    btn.dataset.sort = option.value;
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + option.icon + '</svg><span></span>';
    btn.querySelector('span').textContent = option.label;
    btn.addEventListener('click', () => {
      draft.sort = option.value;
      syncDraftUI();
    });
    sortRow.append(btn);
    panelRefs.sortBtns.push(btn);
  }

  panelRefs.minRange.addEventListener('input', () => {
    const value = Number(panelRefs.minRange.value);
    draft.minPrice = value === 0 ? null : value;
    syncDraftUI();
  });
  panelRefs.maxRange.addEventListener('input', () => {
    const value = Number(panelRefs.maxRange.value);
    draft.maxPrice = value >= SLIDER_MAX ? null : value;
    syncDraftUI();
  });
  panelRefs.minInput.addEventListener('input', () => {
    draft.minPrice = parsePriceBox(panelRefs.minInput.value);
    syncDraftUI();
  });
  panelRefs.maxInput.addEventListener('input', () => {
    draft.maxPrice = parsePriceBox(panelRefs.maxInput.value);
    syncDraftUI();
  });

  panelEl.querySelector('#filter-clear').addEventListener('click', () => {
    draft = { minPrice: null, maxPrice: null, sort: 'newest' };
    syncDraftUI();
  });

  panelRefs.applyBtn.addEventListener('click', () => {
    if (draftInvalid()) return;
    filters.minPrice = draft.minPrice;
    filters.maxPrice = draft.maxPrice;
    filters.sort = draft.sort;
    closePanel();
    syncFilterUI();
    if (ready) loadListings();
  });

  panelRefs.closeBtn.addEventListener('click', () => closePanel());
}

function openPanel() {
  if (!panelEl) return;
  draft = { minPrice: filters.minPrice, maxPrice: filters.maxPrice, sort: filters.sort };
  syncDraftUI();
  panelEl.hidden = false;
  if (backdropEl) backdropEl.hidden = false;
  if (filterBtn) filterBtn.setAttribute('aria-expanded', 'true');
  document.body.classList.add('filter-open');
  if (panelRefs) panelRefs.closeBtn.focus();
}

function closePanel() {
  if (!panelEl) return;
  panelEl.hidden = true;
  if (backdropEl) backdropEl.hidden = true;
  if (filterBtn) {
    filterBtn.setAttribute('aria-expanded', 'false');
    filterBtn.focus();
  }
  document.body.classList.remove('filter-open');
}

function togglePanel() {
  if (!panelEl) return;
  if (panelEl.hidden) openPanel();
  else closePanel();
}

if (backdropEl) backdropEl.addEventListener('click', closePanel);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && panelEl && !panelEl.hidden) closePanel();
});
document.addEventListener('pointerdown', (e) => {
  if (!panelEl || panelEl.hidden) return;
  if (panelEl.contains(e.target) || (filterBtn && filterBtn.contains(e.target))) return;
  closePanel();
});

function clearAllFilters() {
  searchEl.value = '';
  filters.category = 'All';
  filters.minPrice = null;
  filters.maxPrice = null;
  filters.sort = 'newest';
  syncChips();
  syncFilterUI();
  if (ready) loadListings();
}

function showNoResults(query) {
  resultsEl.textContent = '';
  const wrap = document.createElement('div');
  wrap.className = 'no-results';
  const icon = document.createElement('div');
  icon.className = 'no-results-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  const heading = document.createElement('h3');
  heading.textContent = 'No results';
  const message = document.createElement('p');
  message.textContent = query
    ? 'No items match your search. Try a wider price range or clear your filters.'
    : 'Try a wider price range or clear your filters.';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'no-results-clear';
  btn.textContent = 'Clear filters';
  btn.addEventListener('click', clearAllFilters);
  wrap.append(icon, heading, message, btn);
  resultsEl.append(wrap);
}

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

/* Escape LIKE wildcards so searching "%" or "_" looks for those characters literally. */
function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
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

  if (query) request = request.ilike('title', '%' + escapeLike(query) + '%');
  if (filters.category !== 'All') request = request.eq('category', filters.category);
  if (filters.minPrice !== null) request = request.gte('price_ghs', filters.minPrice);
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
      showNoResults(query);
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
