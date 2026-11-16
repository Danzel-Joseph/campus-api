const ordersEl = document.getElementById('orders-list');
const messageEl = document.getElementById('message');

function say(text, isError) {
  messageEl.textContent = text;
  messageEl.className = isError ? 'error' : 'muted';
}

function money(value) {
  return 'GHS ' + Number(value || 0).toFixed(2);
}

function readCode(order) {
  const entry = Array.isArray(order.order_codes) ? order.order_codes[0] : order.order_codes;
  return entry && entry.code ? entry.code : null;
}

function buildCard(order) {
  const card = document.createElement('div');
  card.className = 'card order-card';

  const title = document.createElement('div');
  title.className = 'price';
  title.textContent = order.listings ? order.listings.title : 'Item no longer available';

  const unitPrice = Number(order.unit_price_ghs || 0);
  const total = unitPrice * Number(order.quantity || 0);

  const details = document.createElement('div');
  details.className = 'muted';
  details.textContent = 'Quantity: ' + order.quantity + ' · Unit price: ' + money(unitPrice);

  const totalEl = document.createElement('div');
  totalEl.className = 'order-total';
  totalEl.textContent = 'Total: ' + money(total);

  const status = document.createElement('span');
  status.className = 'status status-' + order.status;
  status.textContent = order.status.replace('_', ' ');

  card.append(title, details, totalEl);

  if (order.delivery_address) {
    const where = document.createElement('div');
    where.className = 'muted';
    where.textContent = 'Deliver to: ' + order.delivery_address;
    card.append(where);
  }

  if (order.rider && order.rider.name) {
    const rider = document.createElement('div');
    rider.className = 'muted';
    rider.textContent = 'Rider: ' + order.rider.name;
    card.append(rider);
  }

  card.append(status);

  const code = readCode(order);
  if (code && (order.status === 'accepted' || order.status === 'picked_up')) {
    const box = document.createElement('div');
    box.className = 'delivery-code';

    const label = document.createElement('div');
    label.className = 'muted';
    label.textContent = 'Your delivery code. Give it to the rider only when your item arrives.';

    const digits = document.createElement('strong');
    digits.textContent = code;

    box.append(label, digits);
    card.append(box);
  }

  return card;
}

async function init() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    window.location.href = 'login.html';
    return;
  }

  const { data: profile } = await sb.from('profiles')
    .select('role').eq('id', session.user.id).maybeSingle();

  if (!profile || profile.role !== 'buyer') {
    window.location.href = 'index.html';
    return;
  }

  say('', false);

  const { data, error } = await sb.from('orders')
    .select('id, quantity, unit_price_ghs, status, delivery_address, created_at, listings(title), rider:profiles!orders_rider_id_fkey(name), order_codes(code)')
    .eq('buyer_id', session.user.id)
    .order('created_at', { ascending: false });

  ordersEl.textContent = '';
  if (error) { say('Could not load your orders: ' + error.message, true); return; }
  if (!data) { say('Could not load your orders.', true); return; }
  if (data.length === 0) {
    ordersEl.textContent = "You haven't placed any orders yet.";
    return;
  }

  for (const order of data) ordersEl.append(buildCard(order));
}

init();