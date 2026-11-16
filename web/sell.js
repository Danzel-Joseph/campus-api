const sellForm = document.getElementById('sell-form');
const sellMessage = document.getElementById('message');
const postBtn = document.getElementById('post-btn');

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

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
  const file = document.getElementById('photo').files[0];

  if (!title) { say('Please enter the item name.', true); return; }
  if (!Number.isFinite(price) || price <= 0) { say('Enter a price above 0.', true); return; }
  if (!Number.isInteger(stock) || stock < 1) { say('Enter a stock of 1 or more.', true); return; }

  if (file) {
    if (!PHOTO_TYPES[file.type]) { say('Photo must be a JPG, PNG or WebP image.', true); return; }
    if (file.size > MAX_PHOTO_BYTES) { say('Photo is too big. Keep it under 2 MB.', true); return; }
  }

  postBtn.disabled = true;
  say(file ? 'Uploading photo...' : 'Posting...', false);

  let photoUrl = null;
  if (file) {
    const path = sellerId + '/' + Date.now() + '.' + PHOTO_TYPES[file.type];
    const { error: uploadError } = await sb.storage
      .from('listing-photos')
      .upload(path, file, { contentType: file.type });

    if (uploadError) {
      postBtn.disabled = false;
      say('Photo upload failed: ' + uploadError.message, true);
      return;
    }
    photoUrl = sb.storage.from('listing-photos').getPublicUrl(path).data.publicUrl;
  }

  const { error } = await sb.from('listings')
    .insert({ seller_id: sellerId, title, price_ghs: price, stock, photo_url: photoUrl });

  postBtn.disabled = false;
  if (error) { say('Could not post: ' + error.message, true); return; }

  sellForm.reset();
  say('Posted! Go back to the market to see it.', false);
});

checkSeller();