const ordersEl = document.getElementById('orders-list');
const messageEl = document.getElementById('message');

let sellerId = null;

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

function buildCard(order) {
  const card = document.createElement('div');
  card.className = 'card order-card';

  const title = document.createElement('div');
  title.className = 'price';
  title.textContent = order.listings ? order.listings.title : 'Listing no longer available';

  const unitPrice = Number(order.unit_price_ghs || 0);
  const total = unitPrice * Number(order.quantity || 0);
  const buyer = order.profiles ? order.profiles.name : 'Unknown buyer';

  const details = document.createElement('div');
  details.className = 'muted';
  details.textContent =
    'Buyer: ' + buyer +
    ' · Quantity: ' + order.quantity +
    ' · Unit price: ' + money(unitPrice);

  const totalEl = document.createElement('div');
  totalEl.className = 'order-total';
  totalEl.textContent = 'Total: ' + money(total);

  const status = document.createElement('span');
  status.className = 'status status-' + order.status;
  status.textContent = order.status.replace('_', ' ');

  card.append(title, details, totalEl, status);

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

  return card;
}

async function loadOrders(userId) {
  ordersEl.textContent = '';

  const { data: mine, error: mineError } = await sb.from('listings')
    .select('id')
    .eq('seller_id', userId);

  if (mineError || !mine) { say('Could not load your listings.', true); return; }
  if (mine.length === 0) {
    ordersEl.textContent = 'You have no listings yet. Post an item to start receiving orders.';
    return;
  }

  const { data, error } = await sb.from('orders')
    .select('id, quantity, unit_price_ghs, status, created_at, listings(title), profiles!orders_buyer_id_fkey(name)')
    .in('listing_id', mine.map((listing) => listing.id))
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
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    window.location.href = 'login.html';
    return;
  }

  const { data: profile } = await sb.from('profiles')
    .select('role').eq('id', session.user.id).maybeSingle();

  if (!profile || profile.role !== 'seller') {
    window.location.href = 'index.html';
    return;
  }

  sellerId = session.user.id;
  say('', false);
  await loadOrders(sellerId);
}

init();