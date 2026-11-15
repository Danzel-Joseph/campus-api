const resultsEl = document.getElementById('results');
const searchEl = document.getElementById('search');

async function loadListings(query) {
  let request = sb.from('listings')
    .select('id, title, price_ghs, stock, profiles(name)')
    .order('created_at', { ascending: false });

  if (query) request = request.ilike('title', '%' + query + '%');

  const { data, error } = await request;
  resultsEl.textContent = '';

  if (error) { resultsEl.textContent = 'Could not load items.'; return; }
  if (data.length === 0) { resultsEl.textContent = 'No items found.'; return; }

  for (const item of data) {
    const card = document.createElement('div');
    card.className = 'card';

    const title = document.createElement('div');
    title.textContent = item.title;

    const price = document.createElement('div');
    price.className = 'price';
    price.textContent = 'GHS ' + Number(item.price_ghs).toFixed(2);

    const info = document.createElement('div');
    info.className = 'muted';
    info.textContent = 'Seller: ' + item.profiles.name + ' · ' + item.stock + ' left';

    card.append(title, price, info);
    resultsEl.append(card);
  }
}

searchEl.addEventListener('input', () => loadListings(searchEl.value.trim()));
loadListings('');