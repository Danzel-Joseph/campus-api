/* Seller page: all active items listed by one seller, clicked item first. */

const resultsEl = document.getElementById('results');
const sellerNameEl = document.getElementById('seller-name');
const sellerCountEl = document.getElementById('seller-count');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function goBackToMarket() {
  window.location.href = 'index.html';
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  const sellerId = params.get('seller') || '';
  const featuredId = Number(params.get('item'));

  if (!UUID_RE.test(sellerId)) {
    sellerNameEl.textContent = 'Seller not found';
    showMessageState('Open a product in the market to see the seller’s items.', 'Back to market', goBackToMarket);
    return;
  }

  const session = window.marketSession
    ? await window.marketSession
    : { user: null, profile: null };

  const { data, error } = await sb.from('listings')
    .select('id, seller_id, title, price_ghs, stock, photo_url, category, profiles(name)')
    .eq('seller_id', sellerId)
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (error || !data) {
    sellerNameEl.textContent = 'Seller';
    showMessageState('Could not load this seller’s items. Check your connection and try again.', 'Back to market', goBackToMarket);
    return;
  }

  const ordered = data.slice().sort((a, b) => {
    if (a.id === featuredId) return -1;
    if (b.id === featuredId) return 1;
    return 0;
  });

  const name = ordered[0] && ordered[0].profiles ? ordered[0].profiles.name : 'Seller';
  sellerNameEl.textContent = 'Items from ' + name;
  sellerCountEl.textContent = ordered.length + (ordered.length === 1 ? ' item' : ' items');

  resultsEl.textContent = '';

  if (ordered.length === 0) {
    showMessageState('This seller has no active items right now.', 'Back to market', goBackToMarket);
    return;
  }

  for (const item of ordered) {
    resultsEl.append(buildProduct(item, {
      sessionUser: session.user,
      sessionProfile: session.profile
    }));
  }
}

init();
