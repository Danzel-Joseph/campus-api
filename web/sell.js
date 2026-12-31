const sellForm = document.getElementById('sell-form');
const sellLayout = document.getElementById('sell-layout');
const sellMessage = document.getElementById('message');
const postBtn = document.getElementById('post-btn');
const titleEl = document.getElementById('title');
const categoryEl = document.getElementById('category');
const priceEl = document.getElementById('price');
const stockEl = document.getElementById('stock');
const safetyEl = document.getElementById('safety-confirm');
const photoInput = document.getElementById('photo');
const dropzone = document.getElementById('photo-dropzone');
const photoActionBtn = document.getElementById('photo-action-btn');
const photoEmptyEl = document.getElementById('photo-empty');
const photoUploadingEl = document.getElementById('photo-uploading');
const photoUploadingDetail = document.getElementById('photo-uploading-detail');
const photoReadyEl = document.getElementById('photo-ready');
const photoThumb = document.getElementById('photo-thumb');
const photoReadyName = document.getElementById('photo-ready-name');
const photoProgress = document.getElementById('photo-progress');
const photoProgressFill = document.getElementById('photo-progress-fill');
const photoErrorEl = document.getElementById('photo-error');
const photoErrorText = document.getElementById('photo-error-text');
const photoErrorSub = document.getElementById('photo-error-sub');
const previewPhoto = document.getElementById('preview-photo');
const previewPrice = document.getElementById('preview-price');
const previewTitle = document.getElementById('preview-title');
const previewMeta = document.getElementById('preview-meta');
const publishedCard = document.getElementById('published-card');
const publishedText = document.getElementById('published-text');
const publishedPrice = document.getElementById('published-price');
const publishedStock = document.getElementById('published-stock');

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const CATEGORIES = ['Food', 'Drinks', 'Books', 'Electronics', 'Fashion', 'Services', 'Other'];

let sellerId = null;
let selectedFile = null;
let photoObjectUrl = null;
let publishing = false;

function say(text, isError) {
  sellMessage.textContent = text;
  sellMessage.className = isError ? 'error sell-message' : 'muted sell-message';
  sellMessage.hidden = !text;
}

function setFieldError(input, errorId, text) {
  const el = document.getElementById(errorId);
  if (text) {
    input.setAttribute('aria-invalid', 'true');
    el.textContent = text;
    el.hidden = false;
  } else {
    input.removeAttribute('aria-invalid');
    el.textContent = '';
    el.hidden = true;
  }
}

function money(value) {
  return 'GHS ' + Number(value || 0).toFixed(2);
}

function updatePreview() {
  const price = Number(priceEl.value);
  previewPrice.textContent = money(Number.isFinite(price) && price > 0 ? price : 0);

  const name = titleEl.value.trim();
  previewTitle.textContent = name || 'Item name';
  previewMeta.textContent = categoryEl.value + ' \u00B7 You';

  if (!selectedFile || !photoObjectUrl) {
    const initial = document.getElementById('preview-initial');
    if (initial) initial.textContent = (name.charAt(0) || '?').toUpperCase();
  }
}

function renderPreviewPhoto() {
  previewPhoto.textContent = '';
  if (selectedFile && photoObjectUrl) {
    const img = document.createElement('img');
    img.className = 'preview-photo-img';
    img.src = photoObjectUrl;
    img.alt = '';
    previewPhoto.append(img);
  } else {
    const span = document.createElement('span');
    span.id = 'preview-initial';
    const name = titleEl.value.trim();
    span.textContent = (name.charAt(0) || '?').toUpperCase();
    previewPhoto.append(span);
  }
}

function renderPhotoState(state, pct) {
  photoEmptyEl.hidden = state !== 'empty';
  photoReadyEl.hidden = state !== 'ready';
  photoUploadingEl.hidden = state !== 'uploading';
  dropzone.classList.toggle('is-uploading', state === 'uploading');
  photoActionBtn.hidden = state === 'uploading';
  photoActionBtn.textContent = state === 'ready' ? 'Replace' : 'Browse files';

  if (state === 'uploading') {
    const percent = Math.max(0, Math.min(100, Math.round(pct || 0)));
    photoUploadingDetail.textContent = (selectedFile ? selectedFile.name : 'photo') + ' \u00B7 ' + percent + '%';
    photoProgress.hidden = false;
    photoProgressFill.style.width = percent + '%';
  } else {
    photoProgress.hidden = true;
    photoProgressFill.style.width = '0%';
  }
}

function setPhotoError(title, sub) {
  photoErrorText.textContent = title;
  photoErrorSub.textContent = sub || '';
  photoErrorSub.hidden = !sub;
  photoErrorEl.hidden = false;
  dropzone.classList.add('is-invalid');
}

function clearPhotoError() {
  photoErrorEl.hidden = true;
  photoErrorText.textContent = '';
  photoErrorSub.textContent = '';
  dropzone.classList.remove('is-invalid');
}

function photoProblem(file) {
  if (!PHOTO_TYPES[file.type]) {
    return ['Photo must be a JPG, PNG or WebP.', 'Choose a JPG, PNG or WebP image.'];
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return ['Photo is over 2 MB.', 'Choose a smaller JPG, PNG or WebP.'];
  }
  return null;
}

function clearSelectedPhoto() {
  selectedFile = null;
  if (photoObjectUrl) {
    URL.revokeObjectURL(photoObjectUrl);
    photoObjectUrl = null;
  }
  photoThumb.removeAttribute('src');
  if (photoInput) photoInput.value = '';
  renderPreviewPhoto();
}

function selectPhoto(file) {
  if (!file || publishing) return;

  const problem = photoProblem(file);
  if (problem) {
    clearSelectedPhoto();
    renderPhotoState('empty');
    setPhotoError(problem[0], problem[1]);
    updatePreview();
    return;
  }

  clearPhotoError();
  if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
  selectedFile = file;
  photoObjectUrl = URL.createObjectURL(file);
  photoThumb.src = photoObjectUrl;
  photoReadyName.textContent = file.name;
  try {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    photoInput.files = transfer.files;
  } catch { /* the selected file is kept in memory either way */ }

  renderPreviewPhoto();
  renderPhotoState('ready');
  updatePreview();
}

function openPhotoPicker() {
  if (publishing) return;
  photoInput.click();
}

dropzone.addEventListener('click', () => {
  if (!publishing) openPhotoPicker();
});

dropzone.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && !publishing) {
    e.preventDefault();
    openPhotoPicker();
  }
});

let dragDepth = 0;
dropzone.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth += 1;
  dropzone.classList.add('is-dragging');
});
dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
});
dropzone.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropzone.classList.remove('is-dragging');
});
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  dropzone.classList.remove('is-dragging');
  const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  selectPhoto(file);
});

photoInput.addEventListener('change', () => {
  selectPhoto(photoInput.files && photoInput.files[0]);
});

titleEl.addEventListener('input', () => {
  setFieldError(titleEl, 'title-error', '');
  updatePreview();
});
categoryEl.addEventListener('change', () => {
  updatePreview();
});
priceEl.addEventListener('input', () => {
  setFieldError(priceEl, 'price-error', '');
  updatePreview();
});
stockEl.addEventListener('input', () => {
  setFieldError(stockEl, 'stock-error', '');
});
safetyEl.addEventListener('change', () => {
  setFieldError(safetyEl, 'safety-error', '');
});

/* Real upload progress: the Supabase storage REST endpoint via XMLHttpRequest,
   so the seller can watch the percentage and Publish stays disabled. */
function uploadPhotoWithProgress(file, onProgress) {
  return sb.auth.getSession().then(({ data }) => {
    const token = data && data.session && data.session.access_token;
    if (!token) {
      throw new Error('Your session expired. Please log in again.');
    }
    const photoPath = sellerId + '/' + Date.now() + '.' + PHOTO_TYPES[file.type];
    const url = SB_URL + '/storage/v1/object/listing-photos/'
      + photoPath.split('/').map(encodeURIComponent).join('/');

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      xhr.setRequestHeader('apikey', SB_KEY);
      xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      xhr.setRequestHeader('Content-Type', file.type);
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          const photoUrl = sb.storage.from('listing-photos').getPublicUrl(photoPath).data.publicUrl;
          resolve({ photoPath, photoUrl });
        } else {
          let message = 'Photo upload failed (' + xhr.status + ').';
          try {
            const body = JSON.parse(xhr.responseText);
            if (body && body.message) message = 'Photo upload failed: ' + body.message;
          } catch { /* keep the status message */ }
          reject(new Error(message));
        }
      };
      xhr.onerror = () => reject(new Error('Photo upload failed. Check your connection and try again.'));
      xhr.send(file);
    });
  });
}

sellForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (publishing) return;

  const title = titleEl.value.trim();
  const category = categoryEl.value;
  const price = Number(priceEl.value);
  const stock = Number(stockEl.value);

  if (!title) {
    setFieldError(titleEl, 'title-error', 'Please enter the item name.');
    titleEl.focus();
    return;
  }
  setFieldError(titleEl, 'title-error', '');

  if (!CATEGORIES.includes(category)) {
    say('Please choose a valid category.', true);
    categoryEl.focus();
    return;
  }

  if (!Number.isFinite(price) || price <= 0) {
    setFieldError(priceEl, 'price-error', 'Enter a price greater than GHS 0.');
    priceEl.focus();
    return;
  }
  setFieldError(priceEl, 'price-error', '');

  if (!Number.isInteger(stock) || stock < 1) {
    setFieldError(stockEl, 'stock-error', 'Enter a whole-number stock of 1 or more.');
    stockEl.focus();
    return;
  }
  setFieldError(stockEl, 'stock-error', '');

  if (!safetyEl.checked) {
    setFieldError(safetyEl, 'safety-error', 'Please confirm this listing is for goods or services.');
    safetyEl.focus();
    return;
  }
  setFieldError(safetyEl, 'safety-error', '');

  if (selectedFile) {
    const problem = photoProblem(selectedFile);
    if (problem) {
      setPhotoError(problem[0], problem[1]);
      return;
    }
  }

  publishing = true;
  postBtn.disabled = true;
  say('', false);

  let photoPath = null;
  let photoUrl = null;

  try {
    if (selectedFile) {
      renderPhotoState('uploading', 0);
      const uploaded = await uploadPhotoWithProgress(selectedFile, (pct) => {
        renderPhotoState('uploading', pct);
      });
      photoPath = uploaded.photoPath;
      photoUrl = uploaded.photoUrl;
      renderPhotoState('ready');
    }

    const { error } = await sb.from('listings')
      .insert({ seller_id: sellerId, title, category, price_ghs: price, stock, photo_url: photoUrl });

    if (error) {
      if (photoPath) {
        await sb.storage.from('listing-photos').remove([photoPath]);
      }
      publishing = false;
      postBtn.disabled = false;
      renderPhotoState(selectedFile ? 'ready' : 'empty');
      say('Could not publish: ' + error.message, true);
      return;
    }
  } catch (err) {
    publishing = false;
    postBtn.disabled = false;
    renderPhotoState(selectedFile ? 'ready' : 'empty');
    setPhotoError(err.message, 'Please try again.');
    say(err.message, true);
    return;
  }

  document.getElementById('sell-heading').hidden = true;
  sellLayout.hidden = true;
  say('', false);
  publishedText.textContent = title + ' is now visible in the marketplace.';
  publishedPrice.textContent = money(price);
  publishedStock.textContent = stock + ' in stock';
  publishedCard.hidden = false;
  publishedCard.focus();
});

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
  sellLayout.hidden = false;
  renderPhotoState('empty');
  updatePreview();
  const settings = session.profile.user_settings;
  say(settings && settings.shop_closed
    ? 'Your shop is closed in Settings, so buyers cannot place new orders.'
    : '', false);
}

checkSeller();
