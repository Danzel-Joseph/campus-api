const listEl = document.getElementById('my-list');
const msgEl = document.getElementById('message');

let myId = null;

function say(text, isError) {
  msgEl.textContent = text;
  msgEl.className = isError ? 'error' : 'muted';
}

function field(labelText, value, step, min) {
  const wrap = document.createElement('div');
  const label = document.createElement('div');
  label.className = 'muted';
  label.textContent = labelText;
  const input = document.createElement('input');
  input.type = 'number';
  input.step = step;
  input.min = min;
  input.value = value;
  wrap.append(label, input);
  return { wrap, input };
}

function buildCard(item) {
  const card = document.createElement('div');
  card.className = 'card';

  const title = document.createElement('div');
  title.className = 'price';
  title.textContent = item.title;

  const priceField = field('Price (GHS)', item.price_ghs, '0.01', '0.01');
  const stockField = field('In stock', item.stock, '1', '0');

  const saveBtn = document.createElement('button');
  saveBtn.textContent = 'Save changes';

  const outBtn = document.createElement('button');
  outBtn.textContent = 'Mark out of stock';

  const delBtn = document.createElement('button');
  delBtn.textContent = 'Delete item';
  delBtn.className = 'danger';

  saveBtn.addEventListener('click', async () => {
    const price = Number(priceField.input.value);
    const stock = parseInt(stockField.input.value, 10);

    if (!(price > 0) || !Number.isInteger(stock) || stock < 0) {
      say('Enter a price above 0 and a stock of 0 or more.', true);
      return;
    }

    const { data, error } = await sb.from('listings')
      .update({ price_ghs: price, stock })
      .eq('id', item.id)
      .select();

    if (error) { say('Could not save: ' + error.message, true); return; }
    if (data.length === 0) { say('Nothing was saved. You may not own this item.', true); return; }
    say('Saved "' + item.title + '".', false);
  });

  outBtn.addEventListener('click', () => {
    stockField.input.value = '0';
    saveBtn.click();
  });

  delBtn.addEventListener('click', async () => {
    if (!confirm('Delete "' + item.title + '"? This cannot be undone.')) return;

    const { data, error } = await sb.from('listings')
      .delete()
      .eq('id', item.id)
      .select();

    if (error) { say('Could not delete: ' + error.message, true); return; }
    if (data.length === 0) { say('Nothing was deleted. You may not own this item.', true); return; }
    say('Deleted "' + item.title + '".', false);
    loadMine();
  });

  card.append(title, priceField.wrap, stockField.wrap, saveBtn, outBtn, delBtn);
  return card;
}

async function loadMine() {
  const { data, error } = await sb.from('listings')
    .select('id, title, price_ghs, stock')
    .eq('seller_id', myId)
    .order('created_at', { ascending: false });

  listEl.textContent = '';
  if (error) { say('Could not load your items.', true); return; }
  if (data.length === 0) { listEl.textContent = 'You have not posted anything yet.'; return; }

  for (const item of data) listEl.append(buildCard(item));
}

async function init() {
  const { data } = await sb.auth.getSession();
  if (!data.session) {
    window.location.href = 'login.html';
    return;
  }

  const { data: profile } = await sb.from('profiles')
    .select('role').eq('id', data.session.user.id).single();

  if (!profile || profile.role !== 'seller') {
    say('Only sellers have items to manage.', true);
    return;
  }

  myId = data.session.user.id;
  say('', false);
  loadMine();
}

init();