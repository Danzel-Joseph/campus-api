const resultsEl = document.getElementById('results');
const searchEl = document.getElementById('search');

const PHOTO_BASE = SB_URL + '/storage/v1/object/public/listing-photos/';

async function loadListings(query) {
  let request = sb.from('listings')
    .select('id, title, price_ghs, stock, photo_url, profiles(name)')
    .order('created_at', { ascending: false });

  if (query) request = request.ilike('title', '%' + query + '%');

  const { data, error } = await request;
  resultsEl.textContent = '';

  if (error) { resultsEl.textContent = 'Could not load items.'; return; }
  if (data.length === 0) { resultsEl.textContent = 'No items found.'; return; }

  for (const item of data) {
    const card = document.createElement('div');
    card.className = 'card';

    if (item.photo_url && item.photo_url.startsWith(PHOTO_BASE)) {
      const photo = document.createElement('img');
      photo.src = item.photo_url;
      photo.alt = item.title;
      photo.loading = 'lazy';
      card.append(photo);
    }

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

async function showUserBar() {
  const bar = document.getElementById('user-bar');
  const { data } = await sb.auth.getSession();
  bar.textContent = '';

  if (!data.session) {
    const link = document.createElement('a');
    link.href = 'login.html';
    link.textContent = 'Log in or sign up';
    bar.append(link);
    return;
  }

  const { data: profile } = await sb.from('profiles')
    .select('name, role').eq('id', data.session.user.id).single();

  const who = document.createElement('span');
  who.textContent = (profile ? profile.name + ' (' + profile.role + ')' : data.session.user.email) + ' · ';
  bar.append(who);

  if (profile && profile.role === 'seller') {
    const sell = document.createElement('a');
    sell.href = 'sell.html';
    sell.textContent = 'Sell an item';
    bar.append(sell, ' · ');
  }

  const out = document.createElement('a');
  out.href = '#';
  out.textContent = 'Log out';
  out.addEventListener('click', async (e) => {
    e.preventDefault();
    await sb.auth.signOut();
    showUserBar();
  });
  bar.append(out);
}

searchEl.addEventListener('input', () => loadListings(searchEl.value.trim()));
loadListings('');
showUserBar();