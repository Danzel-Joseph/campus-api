/* Shared product card rendering for the market page and seller page. */

const PHOTO_BASE = SB_URL + '/storage/v1/object/public/listing-photos/';

function showOrderMessage(el, text, isError) {
  el.textContent = text;
  el.className = isError ? 'error order-message' : 'muted order-message';
}

function sellerPageUrl(item) {
  return 'seller.html?seller=' + encodeURIComponent(item.seller_id)
    + '&item=' + encodeURIComponent(item.id);
}

/* ---------- Ordering ---------- */

function orderControls(item, sessionUser) {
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

/* ---------- Reporting ---------- */

const REPORT_REASONS = [
  ['person', 'Listing shows or sells a person'],
  ['prohibited', 'Prohibited or unsafe item'],
  ['scam', 'Scam or misleading price'],
  ['misleading', 'Wrong description or photo'],
  ['other', 'Other']
];

function reportControls(item, sessionUser, onDone) {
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

/* ---------- Product cards ---------- */

function showMessageState(text, buttonText, onClick) {
  const empty = document.createElement('div');
  empty.className = 'empty-state';

  const parts = text.split(String.fromCharCode(10));
  const message = document.createElement('p');
  message.className = parts.length > 1 ? 'empty-state-title' : 'empty-state-sub';
  message.textContent = parts[0];
  empty.append(message);
  if (parts.length > 1) {
    const sub = document.createElement('p');
    sub.className = 'empty-state-sub';
    sub.textContent = parts.slice(1).join(' ');
    empty.append(sub);
  }

  if (buttonText) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'secondary';
    btn.textContent = buttonText;
    btn.addEventListener('click', onClick);
    empty.append(btn);
  }

  const target = document.getElementById('results');
  target.textContent = '';
  target.append(empty);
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

function buildProduct(item, ctx) {
  const card = document.createElement('article');
  card.className = 'card product-card is-clickable';
  card.append(productPhoto(item));

  const sellerHref = sellerPageUrl(item);
  card.addEventListener('click', (e) => {
    if (e.target.closest('button, input, select, textarea, a, label')) return;
    window.location.href = sellerHref;
  });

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
  if (item.category) info.textContent = item.category + ' \u00B7 ';
  const sellerLink = document.createElement('a');
  sellerLink.className = 'seller-link';
  sellerLink.href = sellerHref;
  sellerLink.textContent = seller;
  info.append(sellerLink);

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

  if (item.stock > 0) {
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'add-to-cart-btn';
    addBtn.textContent = 'Add to cart';
    addBtn.addEventListener('click', () => {
      if (!window.campusCart) return;
      const inCart = window.campusCart.add(item, 1);
      addBtn.textContent = inCart >= item.stock ? 'Max in cart' : 'Added to cart';
      setTimeout(() => { addBtn.textContent = 'Add to cart'; }, 1200);
    });
    action.append(addBtn);
  }

  let orderControlsEl = null;
  let orderToggleEl = null;

  if (item.stock <= 0) {
    const soldOut = document.createElement('div');
    soldOut.className = 'muted product-meta sold-out';
    soldOut.textContent = 'Sold out';
    action.append(soldOut);
    body.append(action);
  } else if (ctx.sessionProfile && ctx.sessionProfile.role === 'buyer') {
    orderControlsEl = orderControls(item, ctx.sessionUser);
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
  } else if (!ctx.sessionProfile) {
    const link = document.createElement('a');
    link.className = 'login-to-order';
    link.href = 'login.html';
    link.textContent = 'Log in to order';
    action.append(link);
    body.append(action);
  } else {
    body.append(action);
  }

  let reportControlsEl = null;
  let reportBtn = null;
  let reportSubmitted = false;

  if (ctx.sessionUser && item.seller_id !== ctx.sessionUser.id) {
    reportBtn = document.createElement('button');
    reportBtn.type = 'button';
    reportBtn.className = 'report-btn';
    reportBtn.textContent = 'Report listing';

    reportControlsEl = reportControls(item, ctx.sessionUser, (submitted) => {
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

