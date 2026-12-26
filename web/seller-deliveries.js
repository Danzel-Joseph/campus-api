const readyEl = document.getElementById('ready-list');
const mineEl = document.getElementById('my-deliveries');
const msgEl = document.getElementById('message');

let sellerId = null;

function say(text, isError) {
  msgEl.textContent = text;
  msgEl.className = isError ? 'error' : 'muted';
}

function buildReady(order) {
  const card = document.createElement('div');
  card.className = 'card order-card';

  const title = document.createElement('div');
  title.className = 'price';
  title.textContent = order.listings ? order.listings.title : 'Item';

  const buyer = order.profiles ? order.profiles.name : 'Unknown buyer';
  const details = document.createElement('div');
  details.className = 'muted';
  details.textContent = 'Buyer: ' + buyer + ' · Quantity: ' + order.quantity;

  const address = document.createElement('div');
  address.className = 'order-total';
  address.textContent = 'Deliver to: ' + order.delivery_address;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = "I'll deliver this myself";

  btn.addEventListener('click', async () => {
    const ok = window.confirm(
      'You will deliver this order yourself and riders will no longer see it. Continue?'
    );
    if (!ok) return;

    btn.disabled = true;
    const { data, error } = await sb.rpc('self_deliver', { p_order_id: order.id });

    if (error) {
      say('Could not take this order: ' + error.message, true);
      btn.disabled = false;
      return;
    }

    say(data
      ? 'It is yours. Find it under My deliveries.'
      : 'This order is no longer available, a rider may have taken it.', !data);
    await loadAll();
  });

  card.append(title, details, address, btn);
  return card;
}

function buildDelivery(order) {
  const card = document.createElement('div');
  card.className = 'card order-card';

  const title = document.createElement('div');
  title.className = 'price';
  title.textContent = order.listings ? order.listings.title : 'Item';

  const buyer = order.profiles ? order.profiles.name : 'Unknown buyer';
  const details = document.createElement('div');
  details.className = 'muted';
  details.textContent = 'Buyer: ' + buyer + ' · Quantity: ' + order.quantity;

  const address = document.createElement('div');
  address.className = 'order-total';
  address.textContent = 'Deliver to: ' + (order.delivery_address || 'No address given');

  const status = document.createElement('span');
  status.className = 'status status-' + order.status;
  status.textContent = order.status.replace('_', ' ');

  card.append(title, details, address, status);

  if (order.status === 'accepted') {
    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.textContent = 'Mark as picked up';

    pickBtn.addEventListener('click', async () => {
      pickBtn.disabled = true;
      const { data, error } = await sb.rpc('mark_picked_up', { p_order_id: order.id });

      if (error) { say('Could not update: ' + error.message, true); pickBtn.disabled = false; return; }
      say(data ? 'Marked as picked up.' : 'That order could not be updated.', !data);
      await loadAll();
    });

    card.append(pickBtn);
  }

  if (order.status === 'picked_up') {
    const codeInput = document.createElement('input');
    codeInput.type = 'text';
    codeInput.inputMode = 'numeric';
    codeInput.maxLength = 4;
    codeInput.placeholder = "Buyer's 4-digit code";
    codeInput.autocomplete = 'off';

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.textContent = 'Confirm delivery';

    doneBtn.addEventListener('click', async () => {
      const code = codeInput.value.trim();
      if (!/^[0-9]{4}$/.test(code)) {
        say('Enter the 4-digit code from the buyer.', true);
        return;
      }

      doneBtn.disabled = true;
      const { data, error } = await sb.rpc('confirm_delivery', {
        p_order_id: order.id,
        p_code: code
      });

      if (error) { say('Could not confirm: ' + error.message, true); doneBtn.disabled = false; return; }

      if (data === 'ok') {
        say('Delivered! The order is complete.', false);
      } else if (data === 'wrong_code') {
        say('Wrong code. Ask the buyer to check their code.', true);
      } else if (data === 'locked') {
        say('Too many wrong tries. This delivery is locked.', true);
      } else {
        say('This delivery cannot be confirmed.', true);
      }
      await loadAll();
    });

    card.append(codeInput, doneBtn);
  }

  return card;
}

async function loadReady() {
  const { data, error } = await sb.from('orders')
    .select('id, quantity, delivery_address, created_at, listings!inner(title, seller_id), profiles!orders_buyer_id_fkey(name)')
    .eq('status', 'accepted')
    .is('rider_id', null)
    .not('delivery_address', 'is', null)
    .eq('listings.seller_id', sellerId)
    .order('created_at', { ascending: true });

  readyEl.textContent = '';

  if (error || !data) { readyEl.textContent = 'Could not load your orders.'; return; }
  if (data.length === 0) { readyEl.textContent = 'No accepted orders are waiting for delivery.'; return; }

  for (const order of data) readyEl.append(buildReady(order));
}

async function loadMine() {
  const cols = 'id, quantity, status, delivery_address, listings(title), profiles!orders_buyer_id_fkey(name)';
  const [activeRes, doneRes] = await Promise.all([
    sb.from('orders')
      .select(cols)
      .eq('rider_id', sellerId)
      .in('status', ['accepted', 'picked_up'])
      .order('created_at', { ascending: true }),
    sb.from('orders')
      .select(cols)
      .eq('rider_id', sellerId)
      .eq('status', 'delivered')
      .order('created_at', { ascending: false })
      .limit(20)
  ]);

  mineEl.textContent = '';

  if (activeRes.error || doneRes.error || !activeRes.data || !doneRes.data) {
    mineEl.textContent = 'Could not load your deliveries.';
    return;
  }

  const all = [...activeRes.data, ...doneRes.data];
  if (all.length === 0) { mineEl.textContent = 'You are not delivering any orders yet.'; return; }

  for (const order of all) mineEl.append(buildDelivery(order));
}

async function loadAll() {
  await Promise.all([loadReady(), loadMine()]);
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
  say('', false);
  await loadAll();
}

init();