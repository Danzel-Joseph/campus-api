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

  const out = document.createElement('a');
  out.href = '#';
  out.textContent = 'Log out';
  out.addEventListener('click', async (e) => {
    e.preventDefault();
    await sb.auth.signOut();
    showUserBar();
  });

  bar.append(who, out);
}

searchEl.addEventListener('input', () => loadListings(searchEl.value.trim()));
loadListings('');
showUserBar();