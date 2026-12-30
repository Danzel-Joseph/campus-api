const sellForm = document.getElementById('sell-form');
const sellMessage = document.getElementById('message');
const postBtn = document.getElementById('post-btn');

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const CATEGORIES = ['Food', 'Drinks', 'Books', 'Electronics', 'Fashion', 'Services', 'Other'];

let sellerId = null;

function say(text, isError) {
  sellMessage.textContent = text;
  sellMessage.className = isError ? 'error' : 'muted';
}

async function checkSeller() {
  const session = window.marketSession
    ? await window.marketSession
    : { user: null, profile: null };

  if (!session.user) {
    window.location.href = 'login.html';
    return;
  }

  if (!session.profile || session.profile.role !== 'seller') {
    say('Only sellers can post items. Log in with a seller account.', true);
    return;
  }

  sellerId = session.user.id;
  sellForm.hidden = false;
  const settings = session.profile.user_settings;
  say(settings && settings.shop_closed
    ? 'Your shop is closed in Settings, so buyers cannot place new orders.'
    : '', false);
}

sellForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = document.getElementById('title').value.trim();
  const category = document.getElementById('category').value;
  const price = Number(document.getElementById('price').value);
  const stock = Number(document.getElementById('stock').value);
  const file = document.getElementById('photo').files[0];
  const safetyConfirm = document.getElementById('safety-confirm');

  if (!title) { say('Please enter the item name.', true); return; }
  if (!CATEGORIES.includes(category)) { say('Please choose a valid category.', true); return; }
  if (!Number.isFinite(price) || price <= 0) { say('Enter a price above 0.', true); return; }
  if (!Number.isInteger(stock) || stock < 1) { say('Enter a whole-number stock of 1 or more.', true); return; }
  if (!safetyConfirm || !safetyConfirm.checked) {
    say('Please confirm this listing is for goods or services, never a person.', true);
    return;
  }

  if (file) {
    if (!PHOTO_TYPES[file.type]) { say('Photo must be a JPG, PNG or WebP image.', true); return; }
    if (file.size > MAX_PHOTO_BYTES) { say('Photo is too big. Keep it under 2 MB.', true); return; }
  }

  postBtn.disabled = true;
  say(file ? 'Uploading photo...' : 'Posting...', false);

  let photoPath = null;
  let photoUrl = null;
  if (file) {
    photoPath = sellerId + '/' + Date.now() + '.' + PHOTO_TYPES[file.type];
    const { error: uploadError } = await sb.storage
      .from('listing-photos')
      .upload(photoPath, file, { contentType: file.type });

    if (uploadError) {
      postBtn.disabled = false;
      say('Photo upload failed: ' + uploadError.message, true);
      return;
    }
    photoUrl = sb.storage.from('listing-photos').getPublicUrl(photoPath).data.publicUrl;
  }

  const { error } = await sb.from('listings')
    .insert({ seller_id: sellerId, title, category, price_ghs: price, stock, photo_url: photoUrl });

  postBtn.disabled = false;
  if (error) {
    if (photoPath) {
      await sb.storage.from('listing-photos').remove([photoPath]);
    }
    say('Could not post: ' + error.message, true);
    return;
  }

  sellForm.reset();
  say('Posted! Go back to the market to see it.', false);
});

checkSeller();
