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

const PHOTO_BASE = SB_URL + '/storage/v1/object/public/listing-photos/';
const CATEGORIES = ['Food', 'Drinks', 'Books', 'Electronics', 'Fashion', 'Services', 'Other'];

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
  login: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8', 'M4 21c0-4 4-6 8-6s8 2 8 6'],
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
  if (!sessionUser) return [['login.html', 'Log in', 'login']];
  if (!sessionProfile) return [];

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

function showOrderMessage(el, text, isError) {
  el.textContent = text;
  el.className = isError ? 'error order-message' : 'muted order-message';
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

/* ---------- Ordering (unchanged behaviour) ---------- */

function orderControls(item) {
  const wrap = document.createElement('div');
  wrap.className = 'order-controls';

  const address = document.createElement('input');
  address.type = 'text';
  address.className = 'order-address';
  address.placeholder = 'Delivery location (hall, room number or landmark)';
  address.maxLength = 200;
  address.autocomplete = 'off';
  address.setAttribute('aria-label', 'Delivery location for ' + item.title);

  const qty = document.createElement('input');
  qty.type = 'number';
  qty.min = '1';
  qty.max = String(item.stock);
  qty.step = '1';
  qty.value = '1';
  qty.setAttribute('aria-label', 'Quantity for ' + item.title);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Place order';

  const totalEl = document.createElement('p');
  totalEl.className = 'order-total order-message';
  function updateTotal() {
    const q = Number(qty.value);
    const valid = Number.isInteger(q) && q >= 1 ? q : 1;
    totalEl.textContent = 'Total: GHS ' + (Number(item.price_ghs) * valid).toFixed(2);
  }
  updateTotal();
  qty.addEventListener('input', updateTotal);

  const payNote = document.createElement('p');
  payNote.className = 'muted order-message';
  payNote.textContent = 'Pay on delivery: cash or Mobile Money when your item arrives.';

  const status = document.createElement('p');
  status.className = 'muted order-message';

  btn.addEventListener('click', async () => {
    const quantity = Number(qty.value);
    const place = address.value.trim();

    if (place.length < 3) {
      showOrderMessage(status, 'Please enter where we should deliver (at least 3 characters).', true);
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > item.stock) {
      showOrderMessage(status, 'Choose a quantity between 1 and ' + item.stock + '.', true);
      return;
    }

    btn.disabled = true;
    showOrderMessage(status, 'Placing order...', false);

    const { error } = await sb.from('orders').insert({
      buyer_id: sessionUser.id,
      listing_id: item.id,
      quantity,
      delivery_address: place
    });

    btn.disabled = false;

    if (error) {
      if (/not enough stock/i.test(error.message)) {
        showOrderMessage(status, 'Sorry, only ' + item.stock + ' left. Reduce the quantity.', true);
      } else {
        showOrderMessage(status, 'Could not place order: ' + error.message, true);
      }
      return;
    }

    address.value = '';
    qty.value = '1';
    updateTotal();
    showOrderMessage(status, 'Order placed! Track it in My orders.', false);
  });

  wrap.append(address, qty, btn, totalEl, payNote, status);
  return wrap;
}

/* ---------- Product cards ---------- */

const REPORT_REASONS = [
  ['person', 'Listing shows or sells a person'],
  ['prohibited', 'Prohibited or unsafe item'],
  ['scam', 'Scam or misleading price'],
  ['misleading', 'Wrong description or photo'],
  ['other', 'Other']
];

function reportControls(item, onDone) {
  const wrap = document.createElement('div');
  wrap.className = 'report-controls';

  const label = document.createElement('label');
  label.className = 'muted';
  label.textContent = 'Why are you reporting this listing?';

  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Reason for reporting ' + item.title);
  for (const [value, text] of REPORT_REASONS) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    select.append(option);
  }
  label.append(select);

  const details = document.createElement('textarea');
  details.rows = 2;
  details.maxLength = 300;
  details.placeholder = 'Optional note for the admin';
  details.setAttribute('aria-label', 'Extra details for reporting ' + item.title);

  const buttons = document.createElement('div');
  buttons.className = 'report-actions';

  const sendBtn = document.createElement('button');
  sendBtn.type = 'button';
  sendBtn.className = 'danger';
  sendBtn.textContent = 'Send report';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'secondary';
  cancelBtn.textContent = 'Cancel';

  const status = document.createElement('p');
  status.className = 'muted order-message';

  sendBtn.addEventListener('click', async () => {
    sendBtn.disabled = true;
    showOrderMessage(status, 'Sending report...', false);

    const note = details.value.trim();
    const { error } = await sb.from('listing_reports').insert({
      listing_id: item.id,
      reporter_id: sessionUser.id,
      reason: select.value,
      details: note || null
    });

    if (error) {
      sendBtn.disabled = false;
      if (error.code === '23505') {
        showOrderMessage(status, 'You already reported this listing.', false);
        onDone(true);
      } else {
        showOrderMessage(status, 'Could not send report: ' + error.message, true);
      }
      return;
    }

    details.value = '';
    showOrderMessage(status, 'Report sent. An admin will review it.', false);
    onDone(true);
  });

  cancelBtn.addEventListener('click', () => onDone(false));

  buttons.append(sendBtn, cancelBtn);
  wrap.append(label, details, buttons, status);
  return wrap;
}

function showPhotoPlaceholder(box, item) {
  box.textContent = '';
  box.classList.add('is-empty');
  const empty = document.createElement('div');
  empty.className = 'product-photo-empty';
  empty.textContent = (item.title || '?').trim().charAt(0).toUpperCase() || '?';
  box.append(empty);
}

function productPhoto(item) {
  const box = document.createElement('div');
  box.className = 'product-photo-box';

  if (item.photo_url && item.photo_url.startsWith(PHOTO_BASE)) {
    const photo = document.createElement('img');
    photo.className = 'product-photo';
    photo.src = item.photo_url;
    photo.alt = item.title;
    photo.loading = 'lazy';
    photo.addEventListener('error', () => showPhotoPlaceholder(box, item), { once: true });
    box.append(photo);
  } else {
    showPhotoPlaceholder(box, item);
  }

  return box;
}

function buildProduct(item) {
  const card = document.createElement('article');
  card.className = 'card product-card';
  card.append(productPhoto(item));

  const body = document.createElement('div');
  body.className = 'product-body';

  const price = document.createElement('div');
  price.className = 'price product-price';
  price.textContent = 'GHS ' + Number(item.price_ghs).toFixed(2);

  const title = document.createElement('div');
  title.className = 'product-title';
  title.textContent = item.title;

  const info = document.createElement('div');
  info.className = 'muted product-meta';
  const seller = item.profiles ? item.profiles.name : 'Unknown seller';
  info.textContent = item.category ? item.category + ' \u00B7 ' + seller : seller;

  body.append(price, title, info);

  if (item.stock > 0 && item.stock <= 3) {
    const low = document.createElement('div');
    low.className = 'stock-low';
    low.textContent = 'Only ' + item.stock + ' left';
    body.append(low);
  }

  const pod = document.createElement('div');
  pod.className = 'pod';
  pod.textContent = 'Pay on delivery';
  body.append(pod);

  const action = document.createElement('div');
  action.className = 'product-action';

  let orderControlsEl = null;
  let orderToggleEl = null;

  if (item.stock <= 0) {
    const soldOut = document.createElement('div');
    soldOut.className = 'muted product-meta';
    soldOut.textContent = 'Sold out';
    action.append(soldOut);
    body.append(action);
  } else if (sessionProfile && sessionProfile.role === 'buyer') {
    orderControlsEl = orderControls(item);
    orderControlsEl.hidden = true;

    orderToggleEl = document.createElement('button');
    orderToggleEl.type = 'button';
    orderToggleEl.className = 'product-order-btn';
    orderToggleEl.textContent = 'Order';
    orderToggleEl.addEventListener('click', () => {
      if (reportControlsEl && !reportControlsEl.hidden) {
        reportControlsEl.hidden = true;
        reportBtn.textContent = reportSubmitted ? 'Reported' : 'Report listing';
      }
      orderControlsEl.hidden = !orderControlsEl.hidden;
      card.classList.toggle('expanded', !orderControlsEl.hidden);
      orderToggleEl.textContent = orderControlsEl.hidden ? 'Order' : 'Close';
    });

    action.append(orderToggleEl);
    body.append(action, orderControlsEl);
  } else if (!sessionProfile) {
    const hint = document.createElement('p');
    hint.className = 'muted product-meta';
    const link = document.createElement('a');
    link.href = 'login.html';
    link.textContent = 'Log in';
    hint.append(link, ' to order');
    action.append(hint);
    body.append(action);
  } else {
    body.append(action);
  }

  let reportControlsEl = null;
  let reportBtn = null;
  let reportSubmitted = false;

  if (sessionUser && item.seller_id !== sessionUser.id) {
    reportBtn = document.createElement('button');
    reportBtn.type = 'button';
    reportBtn.className = 'report-btn';
    reportBtn.textContent = 'Report listing';

    reportControlsEl = reportControls(item, (submitted) => {
      if (submitted) {
        reportSubmitted = true;
        reportBtn.disabled = true;
        reportBtn.textContent = 'Reported';
      } else {
        reportControlsEl.hidden = true;
        card.classList.remove('expanded');
        reportBtn.textContent = 'Report listing';
      }
    });
    reportControlsEl.hidden = true;

    reportBtn.addEventListener('click', () => {
      if (orderControlsEl && !orderControlsEl.hidden) {
        orderControlsEl.hidden = true;
        orderToggleEl.textContent = 'Order';
      }
      reportControlsEl.hidden = !reportControlsEl.hidden;
      card.classList.toggle('expanded', !reportControlsEl.hidden);
      reportBtn.textContent = reportControlsEl.hidden ? 'Report listing' : 'Close report';
    });

    action.append(reportBtn);
    body.append(reportControlsEl);
  }

  card.append(body);
  return card;
}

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

function showMessageState(text, buttonText, onClick) {
  const empty = document.createElement('div');
  empty.className = 'empty-state';

  const message = document.createElement('p');
  message.textContent = text;
  empty.append(message);

  if (buttonText) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'secondary';
    btn.textContent = buttonText;
    btn.addEventListener('click', onClick);
    empty.append(btn);
  }

  resultsEl.textContent = '';
  resultsEl.append(empty);
}

async function loadListings() {
  const myRequest = ++latestRequest;
  const query = searchEl.value.trim();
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
  for (const item of data) resultsEl.append(buildProduct(item));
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