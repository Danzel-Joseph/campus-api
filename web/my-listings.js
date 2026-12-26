const listEl = document.getElementById('my-list');
const msgEl = document.getElementById('message');

const CATEGORIES = ['Food', 'Drinks', 'Books', 'Electronics', 'Fashion', 'Services', 'Other'];
let myId = null;

function say(text, isError) {
  msgEl.textContent = text;
  msgEl.className = isError ? 'error' : 'muted';
}

function numberField(labelText, value, step, min) {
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

function textField(labelText, value, maxLength) {
  const wrap = document.createElement('div');
  const label = document.createElement('div');
  label.className = 'muted';
  label.textContent = labelText;
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = maxLength;
  input.value = value;
  wrap.append(label, input);
  return { wrap, input };
}

function categoryField(value) {
  const wrap = document.createElement('div');
  const label = document.createElement('div');
  label.className = 'muted';
  label.textContent = 'Category';
  const select = document.createElement('select');
  for (const name of CATEGORIES) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    select.append(option);
  }
  select.value = CATEGORIES.includes(value) ? value : 'Other';
  wrap.append(label, select);
  return { wrap, select };
}

function buildCard(item) {
  const card = document.createElement('div');
  card.className = 'card';

  const heading = document.createElement('div');
  heading.className = 'price';
  heading.textContent = item.title;

  const titleField = textField('Item name', item.title, 80);
  const catField = categoryField(item.category);
  const priceField = numberField('Price (GHS)', item.price_ghs, '0.01', '0.01');
  const stockField = numberField('In stock', item.stock, '1', '0');

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.textContent = 'Save changes';

  const outBtn = document.createElement('button');
  outBtn.type = 'button';
  outBtn.textContent = 'Mark out of stock';
  outBtn.className = 'secondary';

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.textContent = 'Remove item';
  delBtn.className = 'danger';

  saveBtn.addEventListener('click', async () => {
    const newTitle = titleField.input.value.trim();
    const category = catField.select.value;
    const price = Number(priceField.input.value);
    const stock = Number(stockField.input.value);

    if (!newTitle) {
      say('Item name cannot be empty.', true);
      return;
    }
    if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(stock) || stock < 0) {
      say('Enter a price above 0 and a whole-number stock of 0 or more.', true);
      return;
    }

    const { data, error } = await sb.from('listings')
      .update({ title: newTitle, category, price_ghs: price, stock })
      .eq('id', item.id)
      .select();

    if (error) { say('Could not save: ' + error.message, true); return; }
    if (!data || data.length === 0) { say('Nothing was saved. You may not own this item.', true); return; }
    item.title = newTitle;
    item.category = category;
    heading.textContent = newTitle;
    say('Saved "' + newTitle + '".', false);
  });

  outBtn.addEventListener('click', () => {
    stockField.input.value = '0';
    saveBtn.click();
  });

  delBtn.addEventListener('click', async () => {
    if (!confirm('Remove "' + item.title + '" from the market? Past orders keep their record.')) return;

    const { data, error } = await sb.from('listings')
      .update({ is_active: false, stock: 0 })
      .eq('id', item.id)
      .select();

    if (error) { say('Could not remove: ' + error.message, true); return; }
    if (!data || data.length === 0) { say('Nothing was removed. You may not own this item.', true); return; }
    say('Removed "' + item.title + '" from the market.', false);
    loadMine();
  });

  card.append(heading, titleField.wrap, catField.wrap, priceField.wrap, stockField.wrap, saveBtn, outBtn, delBtn);
  return card;
}

async function loadMine() {
  const { data, error } = await sb.from('listings')
    .select('id, title, category, price_ghs, stock')
    .eq('seller_id', myId)
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  listEl.textContent = '';
  if (error || !data) { say('Could not load your items.', true); return; }
  if (data.length === 0) { listEl.textContent = 'You have not posted anything yet.'; return; }

  for (const item of data) listEl.append(buildCard(item));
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

  myId = session.user.id;
  say('', false);
  loadMine();
}

init();
