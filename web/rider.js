const jobsEl = document.getElementById('jobs-list');
const mineEl = document.getElementById('my-deliveries');
const msgEl = document.getElementById('message');

let riderId = null;

function say(text, isError) {
  msgEl.textContent = text;
  msgEl.className = isError ? 'error' : 'muted';
}

function when(iso) {
  return new Date(iso).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
}

function buildJob(job) {
  const card = document.createElement('div');
  card.className = 'card';

  const title = document.createElement('div');
  title.className = 'price';
  title.textContent = job.title;

  const details = document.createElement('div');
  details.className = 'muted';
  details.textContent = 'Quantity: ' + job.quantity + ' · Pick up from: ' + job.seller_name;

  card.append(title, details);

  if (job.delivery_address) {
    const where = document.createElement('div');
    where.className = 'order-total';
    where.textContent = 'Deliver to: ' + job.delivery_address;
    card.append(where);
  }

  const time = document.createElement('div');
  time.className = 'muted';
  time.textContent = 'Ordered ' + when(job.created_at);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Take this delivery';

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const { data, error } = await sb.rpc('claim_order', { p_order_id: job.order_id });

    if (error) {
      say('Could not take this delivery: ' + error.message, true);
      btn.disabled = false;
      return;
    }

    say(data
      ? 'It is yours! See the details under My deliveries.'
      : 'Too late, another rider took this one.', !data);
    await loadAll();
  });

  card.append(time, btn);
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
        say('Delivered! Well done.', false);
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

  if (window.attachOrderContact) window.attachOrderContact(card, order, 'both');

  return card;
}

async function loadJobs() {
  const { data, error } = await sb.rpc('available_jobs');
  jobsEl.textContent = '';

  if (error || !data) { jobsEl.textContent = 'Could not load deliveries.'; return; }
  if (data.length === 0) { jobsEl.textContent = 'No deliveries waiting right now.'; return; }

  for (const job of data) jobsEl.append(buildJob(job));
}

async function loadMine() {
  const cols = 'id, quantity, status, delivery_address, listings(title), profiles!orders_buyer_id_fkey(name)';
  const [activeRes, doneRes] = await Promise.all([
    sb.from('orders')
      .select(cols)
      .eq('rider_id', riderId)
      .in('status', ['accepted', 'picked_up'])
      .order('created_at', { ascending: true }),
    sb.from('orders')
      .select(cols)
      .eq('rider_id', riderId)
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
  if (all.length === 0) { mineEl.textContent = 'You have not taken any deliveries yet.'; return; }

  for (const order of all) mineEl.append(buildDelivery(order));
}

async function loadAll() {
  await Promise.all([loadJobs(), loadMine()]);
}

async function init() {
  const session = window.marketSession
    ? await window.marketSession
    : { user: null, profile: null };

  if (!session.user) {
    window.location.href = 'login.html';
    return;
  }

  if (!session.profile || session.profile.role !== 'rider') {
    window.location.href = 'index.html';
    return;
  }

  riderId = session.user.id;
  const settings = session.profile.user_settings;
  say(settings && settings.rider_available === false
    ? 'You are marked unavailable in Settings, so new deliveries are paused.'
    : '', false);
  await loadAll();
}

init();