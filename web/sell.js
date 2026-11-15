const sellForm = document.getElementById('sell-form');
const sellMessage = document.getElementById('message');
const postBtn = document.getElementById('post-btn');

let sellerId = null;

function say(text, isError) {
  sellMessage.textContent = text;
  sellMessage.className = isError ? 'error' : 'muted';
}

async function checkSeller() {
  const { data } = await sb.auth.getSession();
  if (!data.session) {
    window.location.href = 'login.html';
    return;
  }

  const { data: profile } = await sb.from('profiles')
    .select('role').eq('id', data.session.user.id).single();

  if (!profile || profile.role !== 'seller') {
    say('Only sellers can post items. Log in with a seller account.', true);
    return;
  }

  sellerId = data.session.user.id;
  sellForm.hidden = false;
  say('', false);
}

sellForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = document.getElementById('title').value.trim();
  const price = Number(document.getElementById('price').value);
  const stock = parseInt(document.getElementById('stock').value, 10);

  if (!title) { say('Please enter the item name.', true); return; }

  postBtn.disabled = true;
  say('Posting...', false);

  const { error } = await sb.from('listings')
    .insert({ seller_id: sellerId, title, price_ghs: price, stock });

  postBtn.disabled = false;
  if (error) { say('Could not post: ' + error.message, true); return; }

  sellForm.reset();
  say('Posted! Go back to the market to see it.', false);
});

checkSeller();