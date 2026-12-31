const ordersEl = document.getElementById('orders-list');
const messageEl = document.getElementById('message');

let sellerId = null;
let sellerCanSelfDeliver = false;

function say(text, isError) {
  messageEl.textContent = text;
  messageEl.className = isError ? 'error' : 'muted';
}

function money(value) {
  return 'GHS ' + Number(value || 0).toFixed(2);
}

async function decide(order, status, acceptBtn, rejectBtn) {
  acceptBtn.disabled = true;
  rejectBtn.disabled = true;
  say(status === 'accepted' ? 'Accepting order...' : 'Rejecting order...', false);

  const { data, error } = await sb.from('orders')
    .update({ status })
    .eq('id', order.id)
    .select();

  if (error) {
    if (/not enough stock/i.test(error.message)) {
      say("Can't accept: there isn't enough stock left for this order.", true);
    } else if (/already been decided/i.test(error.message)) {
      say('This order was already handled. Refreshing...', true);
    } else {
      say('Could not update the order: ' + error.message, true);
    }
    await loadOrders(sellerId);
    return;
  }

  if (!data || data.length === 0) {
    say("That order wasn't updated. You may not own this item.", true);
    acceptBtn.disabled = false;
    rejectBtn.disabled = false;
    return;
  }

  say(
    status === 'accepted'
      ? 'Order accepted. Stock has been updated.'
      : 'Order rejected.',
    false
  );
  await loadOrders(sellerId);
}

const ORDER_BOX_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8 12 3 3 8v8l9 5 9-5V8z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/></svg>';

/* Delivery choice on an accepted order. "Deliver it myself" uses the existing
   self_deliver RPC, so the order then works exactly like a rider delivery:
   the seller marks it picked up and confirms the buyer's 4-digit code on the
   Deliveries page. "Use a rider" leaves the order available for riders, who
   claim it with claim_order (which records delivery_method = 'rider'). */
async function chooseDelivery(order, method, selfRadio, riderRadio) {
  if (method === 'rider') {
    say('A rider will deliver this order. It stays available for riders in Deliveries.', false);
    return;
  }

  if (!sellerCanSelfDeliver) {
    riderRadio.checked = true;
    selfRadio.checked = false;
    say('Self-delivery is turned off in Settings. Turn it on in Settings, then choose "Deliver it myself".', true);
    return;
  }

  selfRadio.disabled = true;
  riderRadio.disabled = true;
  say('Saving your delivery choice...', false);

  const { data, error } = await sb.rpc('self_deliver', { p_order_id: order.id });

  if (error) {
    say(/turned off/i.test(error.message)
      ? 'Self-delivery is turned off in Settings. Turn it on in Settings, then choose "Deliver it myself".'
      : 'Could not choose delivery: ' + error.message, true);
    await loadOrders(sellerId);
    return;
  }

  if (!data) {
    say('A rider has already taken this order.', true);
    await loadOrders(sellerId);
    return;
  }

  say('You chose to deliver this order yourself. Find it under Deliveries.', false);
  await loadOrders(sellerId);
}

function deliveryChoice(order) {
  const wrap = document.createElement('section');
  wrap.className = 'delivery-choice';

  const heading = document.createElement('h3');
  heading.textContent = 'Delivery method';
  const sub = document.createElement('p');
  sub.className = 'delivery-choice-sub';
  sub.textContent = 'Choose how this order will reach the buyer.';
  wrap.append(heading, sub);

  const claimed = Boolean(order.rider_id);
  const selfChosen = order.delivery_method === 'self' || (sellerId && order.rider_id === sellerId);

  function option(value, titleText, subText, checked) {
    const label = document.createElement('label');
    label.className = 'delivery-option';

    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'delivery-choice-' + order.id;
    radio.value = value;
    radio.checked = checked;
    radio.disabled = claimed;
    radio.setAttribute('aria-label', titleText);

    const circle = document.createElement('span');
    circle.className = 'delivery-radio';
    circle.setAttribute('aria-hidden', 'true');

    const texts = document.createElement('span');
    texts.className = 'delivery-option-texts';
    const strong = document.createElement('strong');
    strong.textContent = titleText;
    const small = document.createElement('small');
    small.textContent = subText;
    texts.append(strong, small);

    label.append(radio, circle, texts);
    return { label, radio };
  }

  const self = option('self', 'Deliver it myself', 'You deliver this order.', selfChosen);
  const rider = option('rider', 'Use a rider', 'A rider delivers this order.', !selfChosen);

  self.radio.addEventListener('change', () => {
    if (self.radio.checked) chooseDelivery(order, 'self', self.radio, rider.radio);
  });
  rider.radio.addEventListener('change', () => {
    if (rider.radio.checked) chooseDelivery(order, 'rider', self.radio, rider.radio);
  });

  const options = document.createElement('div');
  options.className = 'delivery-options';
  options.append(self.label, rider.label);
  wrap.append(options);
  return wrap;
}

function buildCard(order) {
  const card = document.createElement('div');
  card.className = 'card order-card seller-order-card';

  const unitPrice = Number(order.unit_price_ghs || 0);
  const total = unitPrice * Number(order.quantity || 0);
  const buyer = order.profiles ? order.profiles.name : 'Unknown buyer';

  const head = document.createElement('div');
  head.className = 'seller-order-head';

  const iconBox = document.createElement('span');
  iconBox.className = 'seller-order-icon';
  iconBox.innerHTML = ORDER_BOX_ICON;

  const titles = document.createElement('div');
  titles.className = 'seller-order-titles';
  const title = document.createElement('div');
  title.className = 'seller-order-title';
  title.textContent = order.listings ? order.listings.title : 'Listing no longer available';
  const subtitle = document.createElement('div');
  subtitle.className = 'seller-order-subtitle muted';
  subtitle.textContent = order.quantity + (order.quantity === 1 ? ' item' : ' items') + ' \u00B7 ' + money(total);
  titles.append(title, subtitle);

  const status = document.createElement('span');
  status.className = 'status status-' + order.status;
  status.textContent = order.status.replace('_', ' ');

  head.append(iconBox, titles, status);
  card.append(head);

  const details = document.createElement('div');
  details.className = 'seller-order-details muted';
  details.textContent =
    'Buyer: ' + buyer +
    ' \u00B7 Unit price: ' + money(unitPrice) +
    ' \u00B7 Total: ' + money(total);
  card.append(details);

  if (order.delivery_address) {
    const where = document.createElement('div');
    where.className = 'muted';
    where.textContent = 'Deliver to: ' + order.delivery_address;
    card.append(where);
  }

  if (order.rider && order.rider.name) {
    const who = document.createElement('div');
    who.className = 'muted';
    const prefix = order.delivery_method === 'self' ? 'You are delivering: ' : 'Rider: ';
    who.textContent = prefix + order.rider.name;
    card.append(who);
  }

  if (order.status === 'accepted' && order.delivery_address) {
    card.append(deliveryChoice(order));
  }

  if (order.status === 'placed') {
    const actions = document.createElement('div');
    actions.className = 'order-actions';

    const acceptBtn = document.createElement('button');
    acceptBtn.type = 'button';
    acceptBtn.textContent = 'Accept';

    const rejectBtn = document.createElement('button');
    rejectBtn.type = 'button';
    rejectBtn.textContent = 'Reject';
    rejectBtn.className = 'danger';

    acceptBtn.addEventListener('click', () => decide(order, 'accepted', acceptBtn, rejectBtn));
    rejectBtn.addEventListener('click', () => decide(order, 'rejected', acceptBtn, rejectBtn));

    actions.append(acceptBtn, rejectBtn);
    card.append(actions);
  }

  if (window.attachOrderContact) window.attachOrderContact(card, order, 'buyer_phone');

  return card;
}

async function loadOrders(userId) {
  ordersEl.textContent = '';

  const { data, error } = await sb.from('orders')
    .select('id, quantity, unit_price_ghs, status, delivery_address, delivery_method, rider_id, created_at, listings!inner(title, seller_id), profiles!orders_buyer_id_fkey(name), rider:profiles!orders_rider_id_fkey(name)')
    .eq('listings.seller_id', userId)
    .order('created_at', { ascending: false });

  if (error) { say('Could not load incoming orders: ' + error.message, true); return; }
  if (!data) { say('Could not load incoming orders.', true); return; }
  if (data.length === 0) {
    ordersEl.textContent = 'No incoming orders yet.';
    return;
  }

  for (const order of data) ordersEl.append(buildCard(order));
}

async function init() {
  const session = window.marketSession
    ? await window.marketSession
    : { user: null, profile: null };

  if (!session.user) {
    window.location.href = 'login.html';
    return;
  }

  if (!session.profile || session.profile.role !== 'seller') {
    window.location.href = 'index.html';
    return;
  }

  sellerId = session.user.id;
  const settings = session.profile.user_settings;
  sellerCanSelfDeliver = Boolean(settings && settings.self_delivery);
  say('', false);
  await loadOrders(sellerId);
}

init();