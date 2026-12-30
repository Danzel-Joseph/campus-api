const ordersEl = document.getElementById('orders-list');
const messageEl = document.getElementById('message');

const STEPS = [
  { key: 'placed', label: 'Placed' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'picked_up', label: 'On the way' },
  { key: 'delivered', label: 'Delivered' }
];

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

function buildProgress(order) {
  const wrap = document.createElement('div');
  wrap.className = 'progress';

  if (order.status === 'rejected' || order.status === 'cancelled') {
    const ended = document.createElement('div');
    ended.className = 'progress-rejected';
    ended.textContent = order.status === 'cancelled'
      ? 'You cancelled this order.'
      : 'The seller could not accept this order.';
    wrap.append(ended);
    return wrap;
  }

  const current = order.status === 'delivered'
    ? STEPS.length
    : STEPS.findIndex(step => step.key === order.status);

  STEPS.forEach((step, i) => {
    const el = document.createElement('div');
    el.className = 'progress-step' + (i < current ? ' done' : '') + (i === current ? ' current' : '');

    const dot = document.createElement('span');
    dot.className = 'progress-dot';
    dot.textContent = i < current ? '✓' : String(i + 1);

    const label = document.createElement('span');
    label.className = 'progress-label';
    label.textContent = step.label;

    el.append(dot, label);
    wrap.append(el);
  });

  return wrap;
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

  if (order.status !== 'rejected' && order.status !== 'cancelled') {
    const payment = document.createElement('div');
    payment.className = 'muted';
    payment.textContent = 'Payment: pay on delivery';
    card.append(payment);
  }

  if (order.delivery_address) {
    const where = document.createElement('div');
    where.className = 'muted';
    where.textContent = 'Deliver to: ' + order.delivery_address;
    card.append(where);
  }

  if (order.rider && order.rider.name) {
    const who = document.createElement('div');
    who.className = 'muted';
    const prefix = order.delivery_method === 'self' ? 'Seller delivers: ' : 'Rider: ';
    who.textContent = prefix + order.rider.name;
    card.append(who);
  }

  card.append(status);
  card.append(buildProgress(order));

  if (order.status === 'placed') {
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'secondary';
    cancelBtn.textContent = 'Cancel order';
    cancelBtn.addEventListener('click', async () => {
      if (!confirm('Cancel this order?')) return;
      cancelBtn.disabled = true;
      const { data, error } = await sb.rpc('cancel_order', { p_order_id: order.id });
      if (error) {
        say('Could not cancel order: ' + error.message, true);
        cancelBtn.disabled = false;
        return;
      }
      say(data ? 'Order cancelled.' : 'This order can no longer be cancelled.', !data);
      await loadOrders();
    });
    card.append(cancelBtn);
  }

  const code = readCode(order);
  if (code && (order.status === 'accepted' || order.status === 'picked_up')) {
    const box = document.createElement('div');
    box.className = 'delivery-code';

    const label = document.createElement('div');
    label.className = 'muted';
    label.textContent = 'Your delivery code. Give it only to the person delivering, and only when your item is in your hands.';

    const digits = document.createElement('strong');
    digits.textContent = code;

    box.append(label, digits);
    card.append(box);
  }

  if (window.attachOrderContact) window.attachOrderContact(card, order, 'seller_phone');

  return card;
}

let buyerId = null;

async function loadOrders() {
  const { data, error } = await sb.from('orders')
    .select('id, quantity, unit_price_ghs, status, delivery_method, delivery_address, created_at, listings(title), rider:profiles!orders_rider_id_fkey(name), order_codes(code)')
    .eq('buyer_id', buyerId)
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

async function init() {
  const session = window.marketSession
    ? await window.marketSession
    : { user: null, profile: null };

  if (!session.user) {
    window.location.href = 'login.html';
    return;
  }

  if (!session.profile || session.profile.role !== 'buyer') {
    window.location.href = 'index.html';
    return;
  }

  buyerId = session.user.id;
  say('', false);
  await loadOrders();
}

init();