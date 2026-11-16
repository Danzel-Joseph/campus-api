const resultsEl = document.getElementById('results');
const searchEl = document.getElementById('search');

const PHOTO_BASE = SB_URL + '/storage/v1/object/public/listing-photos/';

let sessionUser = null;
let sessionProfile = null;

function showOrderMessage(el, text, isError) {
  el.textContent = text;
  el.className = isError ? 'error order-message' : 'muted order-message';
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
  btn.textContent = 'Order';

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

  wrap.append(address, qty, btn, status);
  return wrap;
}

async function loadListings(query) {
  let request = sb.from('listings')
    .select('id, title, price_ghs, stock, photo_url, profiles(name)')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (query) request = request.ilike('title', '%' + query + '%');

  const { data, error } = await request;
  resultsEl.textContent = '';

  if (error || !data) { resultsEl.textContent = 'Could not load items.'; return; }
  if (data.length === 0) { resultsEl.textContent = 'No items found.'; return; }

  for (const item of data) {
    const card = document.createElement('div');
    card.className = 'card';

    if (item.photo_url && item.photo_url.startsWith(PHOTO_BASE)) {
      const photo = document.createElement('img');
      photo.src = item.photo_url;
      photo.alt = item.title;
      photo.loading = 'lazy';
      card.append(photo);
    }

    const title = document.createElement('div');
    title.textContent = item.title;

    const price = document.createElement('div');
    price.className = 'price';
    price.textContent = 'GHS ' + Number(item.price_ghs).toFixed(2);

    const info = document.createElement('div');
    info.className = 'muted';
    const seller = item.profiles ? item.profiles.name : 'Unknown seller';
    info.textContent = 'Seller: ' + seller + ' · ' + (item.stock ?? 0) + ' left';

    card.append(title, price, info);

    if (sessionProfile && sessionProfile.role === 'buyer' && item.stock > 0) {
      card.append(orderControls(item));
    } else if (!sessionProfile && item.stock > 0) {
      const hint = document.createElement('p');
      hint.className = 'muted';
      const link = document.createElement('a');
      link.href = 'login.html';
      link.textContent = 'Log in';
      hint.append(link, ' to order this item.');
      card.append(hint);
    }

    resultsEl.append(card);
  }
}

async function init() {
  const session = window.marketSession
    ? await window.marketSession
    : { user: null, profile: null };
  sessionUser = session.user;
  sessionProfile = session.profile;
  await loadListings(searchEl.value.trim());
}

searchEl.addEventListener('input', () => loadListings(searchEl.value.trim()));

init();