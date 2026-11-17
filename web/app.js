const resultsEl = document.getElementById('results');
const searchEl = document.getElementById('search');

const PHOTO_BASE = SB_URL + '/storage/v1/object/public/listing-photos/';
const CATEGORIES = ['Food', 'Drinks', 'Books', 'Electronics', 'Fashion', 'Services', 'Other'];

let sessionUser = null;
let sessionProfile = null;
let countEl = null;
let latestRequest = 0;

const filters = { category: 'All', maxPrice: null, sort: 'newest' };

function showOrderMessage(el, text, isError) {
  el.textContent = text;
  el.className = isError ? 'error order-message' : 'muted order-message';
}

function buildFilters() {
  const bar = document.createElement('div');
  bar.className = 'filters';

  const chips = document.createElement('div');
  chips.className = 'chips';
  for (const name of ['All', ...CATEGORIES]) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = name;
    chip.setAttribute('aria-pressed', String(name === filters.category));
    chip.addEventListener('click', () => {
      filters.category = name;
      for (const other of chips.children) {
        other.setAttribute('aria-pressed', String(other.textContent === name));
      }
      loadListings();
    });
    chips.append(chip);
  }

  const row = document.createElement('div');
  row.className = 'filter-row';

  const priceLabel = document.createElement('label');
  priceLabel.textContent = 'Max price (GHS)';
  const priceInput = document.createElement('input');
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
  const sortSelect = document.createElement('select');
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

  countEl = document.createElement('p');
  countEl.className = 'muted result-count';

  bar.append(chips, row, countEl);
  return bar;
}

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

    qty.value = '1';
    showOrderMessage(status, 'Order placed! Track it in My orders.', false);
  });

  wrap.append(address, qty, btn, payNote, status);
  return wrap;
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
    box.append(photo);
  } else {
    const empty = document.createElement('div');
    empty.className = 'product-photo-empty';
    empty.textContent = item.title.trim().charAt(0).toUpperCase();
    box.append(empty);
  }

  if (item.category) {
    const tag = document.createElement('span');
    tag.className = 'tag tag-over';
    tag.textContent = item.category;
    box.append(tag);
  }

  return box;
}

function buildProduct(item) {
  const card = document.createElement('div');
  card.className = 'card product-card';
  card.append(productPhoto(item));

  const body = document.createElement('div');
  body.className = 'product-body';

  const title = document.createElement('div');
  title.className = 'product-title';
  title.textContent = item.title;

  const price = document.createElement('div');
  price.className = 'price product-price';
  price.textContent = 'GHS ' + Number(item.price_ghs).toFixed(2);

  const info = document.createElement('div');
  info.className = 'muted product-meta';
  const seller = item.profiles ? item.profiles.name : 'Unknown seller';
  info.textContent = seller;

  body.append(title, price, info);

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

  if (item.stock <= 0) {
    const soldOut = document.createElement('div');
    soldOut.className = 'muted product-meta';
    soldOut.textContent = 'Sold out';
    body.append(soldOut);
  } else if (sessionProfile && sessionProfile.role === 'buyer') {
    const controls = orderControls(item);
    controls.hidden = true;

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'product-order-btn';
    toggle.textContent = 'Order';
    toggle.addEventListener('click', () => {
      controls.hidden = !controls.hidden;
      card.classList.toggle('expanded', !controls.hidden);
      toggle.textContent = controls.hidden ? 'Order' : 'Close';
    });

    body.append(toggle, controls);
  } else if (!sessionProfile) {
    const hint = document.createElement('p');
    hint.className = 'muted product-meta';
    const link = document.createElement('a');
    link.href = 'login.html';
    link.textContent = 'Log in';
    hint.append(link, ' to order');
    body.append(hint);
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
    for (const width of ['90%', '60%', '40%']) {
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
  showSkeleton();

  let request = sb.from('listings')
    .select('id, title, price_ghs, stock, photo_url, category, profiles(name)')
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

  resultsEl.textContent = '';

  if (error || !data) {
    countEl.textContent = '';
    resultsEl.textContent = 'Could not load items.';
    return;
  }

  countEl.textContent = data.length + (data.length === 1 ? ' item' : ' items');

  if (data.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';

    const message = document.createElement('p');
    message.textContent = 'No items match your search.';

    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'secondary';
    reset.textContent = 'Clear search and filters';
    reset.addEventListener('click', () => {
      searchEl.value = '';
      filters.category = 'All';
      filters.maxPrice = null;
      filters.sort = 'newest';
      const bar = document.querySelector('.filters');
      if (bar) bar.remove();
      resultsEl.parentNode.insertBefore(buildFilters(), resultsEl);
      loadListings();
    });

    empty.append(message, reset);
    resultsEl.append(empty);
    return;
  }

  for (const item of data) resultsEl.append(buildProduct(item));
}

async function init() {
  const session = window.marketSession
    ? await window.marketSession
    : { user: null, profile: null };
  sessionUser = session.user;
  sessionProfile = session.profile;

  document.body.classList.add('market-wide');
  resultsEl.parentNode.insertBefore(buildFilters(), resultsEl);
  await loadListings();
}

searchEl.addEventListener('input', loadListings);

init();