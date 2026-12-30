/* Cart stored in localStorage as [{id, quantity}] only — never browser prices. */

(function () {
  const KEY = 'cm_cart';
  const PHOTO_BASE = SB_URL + '/storage/v1/object/public/listing-photos/';

  function read() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      const clean = [];
      for (const entry of raw) {
        const id = Number(entry && entry.id);
        const quantity = Number(entry && entry.quantity);
        if (Number.isInteger(id) && id > 0 && Number.isInteger(quantity) && quantity > 0) {
          if (!clean.some((x) => x.id === id)) clean.push({ id, quantity });
        }
      }
      return clean;
    } catch {
      return [];
    }
  }

  function write(entries) {
    try {
      localStorage.setItem(KEY, JSON.stringify(entries));
    } catch { /* storage may be unavailable */ }
    window.dispatchEvent(new Event('cm:cart-changed'));
  }

  function add(item, amount) {
    const qty = Number.isInteger(amount) && amount > 0 ? amount : 1;
    const entries = read();
    const existing = entries.find((x) => x.id === item.id);
    const max = item.stock > 0 ? item.stock : qty;
    if (existing) {
      existing.quantity = Math.min(existing.quantity + qty, max);
    } else {
      entries.push({ id: item.id, quantity: Math.min(qty, max) });
    }
    write(entries);
    const saved = entries.find((x) => x.id === item.id);
    return saved ? saved.quantity : 0;
  }

  function setQuantity(id, quantity, stock) {
    const entries = read();
    const entry = entries.find((x) => x.id === id);
    if (!entry) return;
    const max = Number.isInteger(stock) && stock >= 0 ? stock : 99;
    if (quantity <= 0 || max <= 0) {
      write(entries.filter((x) => x.id !== id));
      return;
    }
    entry.quantity = Math.min(Math.max(1, Math.floor(quantity)), max);
    write(entries);
  }

  function remove(id) {
    write(read().filter((x) => x.id !== id));
  }

  function clear() {
    write([]);
  }

  function count() {
    return read().reduce((sum, x) => sum + x.quantity, 0);
  }

  /* ---------- Drawer ---------- */

  const backdrop = document.createElement('div');
  backdrop.className = 'cart-backdrop';
  backdrop.hidden = true;

  const drawer = document.createElement('aside');
  drawer.id = 'cart-drawer';
  drawer.className = 'cart-drawer';
  drawer.setAttribute('aria-label', 'Your cart');
  drawer.hidden = true;
  drawer.innerHTML =
    '<div class="cart-drawer-head">' +
    '  <h2>Your cart</h2>' +
    '  <button type="button" class="cart-close icon-btn" aria-label="Close cart">&times;</button>' +
    '</div>' +
    '<div id="cart-body" class="cart-body" aria-live="polite"></div>' +
    '<div id="cart-foot" class="cart-foot" hidden>' +
    '  <p id="cart-total" class="cart-total"></p>' +
    '  <p class="muted cart-pay-note">Pay on delivery: cash or Mobile Money when your item arrives.</p>' +
    '  <label id="cart-address-label" class="cart-address-label" for="cart-address">Delivery location</label>' +
    '  <input id="cart-address" type="text" maxlength="200" autocomplete="off" placeholder="Hall, room number or landmark">' +
    '  <button type="button" id="cart-checkout" class="cart-checkout">Place order</button>' +
    '  <button type="button" id="cart-login-btn" class="cart-checkout cart-login-btn" hidden>Log in to place order</button>' +
    '  <p id="cart-status" class="muted order-message" aria-live="polite"></p>' +
    '</div>';

  document.body.append(backdrop, drawer);

  const bodyEl = drawer.querySelector('#cart-body');
  const footEl = drawer.querySelector('#cart-foot');
  const totalEl = drawer.querySelector('#cart-total');
  const addressLabel = drawer.querySelector('#cart-address-label');
  const addressEl = drawer.querySelector('#cart-address');
  const checkoutBtn = drawer.querySelector('#cart-checkout');
  const loginBtn = drawer.querySelector('#cart-login-btn');
  const statusEl = drawer.querySelector('#cart-status');

  let liveItems = [];
  let addressPrefilled = false;
  let placing = false;

  function prefillAddress(force) {
    const session = window.marketAuth ? window.marketAuth.getState() : { user: null };
    const settings = session.user && session.profile ? session.profile.user_settings : null;
    const saved = settings && settings.default_delivery_address ? settings.default_delivery_address : '';
    if (!saved) return;
    if (force || (!addressPrefilled && !addressEl.value.trim())) {
      addressEl.value = saved;
      addressPrefilled = true;
    }
  }

  function syncAuthUI() {
    const session = window.marketAuth ? window.marketAuth.getState() : { user: null };
    const signedIn = Boolean(session.user);
    addressLabel.hidden = !signedIn;
    addressEl.hidden = !signedIn;
    checkoutBtn.hidden = !signedIn;
    loginBtn.hidden = signedIn;
    if (signedIn) prefillAddress(false);
    else {
      addressEl.value = '';
      addressPrefilled = false;
    }
  }

  function goToLogin() {
    try {
      sessionStorage.removeItem('cm_return_to_settings');
      sessionStorage.setItem('cm_return_to_cart', window.location.pathname + window.location.search);
    } catch { /* storage may be unavailable */ }
    close();
    window.location.href = 'login.html';
  }

  function showMessage(text, isError) {
    statusEl.textContent = text;
    statusEl.className = isError ? 'error order-message' : 'muted order-message';
  }

  function close() {
    drawer.hidden = true;
    backdrop.hidden = true;
    document.body.classList.remove('cart-open');
    const btn = document.getElementById('cart-btn');
    if (btn) btn.focus();
  }

  let loadSeq = 0;

  async function loadLive() {
    const seq = ++loadSeq;
    const entries = read();
    if (entries.length === 0) {
      liveItems = [];
      render();
      return;
    }

    bodyEl.textContent = 'Updating cart prices…';

    const ids = entries.map((x) => x.id);
    let query = sb.from('listings')
      .select('id, seller_id, title, price_ghs, stock, photo_url, category, is_active, profiles(name)')
      .in('id', ids)
      .eq('is_active', true);

    const { data, error } = await query;
    if (seq !== loadSeq) return; /* a newer refresh superseded this one */
    if (error) {
      liveItems = [];
      bodyEl.textContent = '';
      render();
      showMessage('Could not load cart items. Check your connection and try again.', true);
      return;
    }

    const byId = new Map((data || []).map((row) => [Number(row.id), row]));
    const updated = [];
    for (const entry of entries) {
      const row = byId.get(entry.id);
      if (!row || row.stock <= 0) continue;
      updated.push({ id: row.id, quantity: Math.min(entry.quantity, row.stock), row });
    }
    const changed = updated.length !== entries.length ||
      updated.some((x) => x.quantity !== entries.find((e) => e.id === x.id).quantity);
    if (changed) write(updated.map((x) => ({ id: x.id, quantity: x.quantity })));

    liveItems = updated;
    render();
  }

  function render() {
    const entries = read();
    bodyEl.textContent = '';

    if (entries.length === 0) {
      footEl.hidden = true;
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      const p = document.createElement('p');
      p.textContent = 'Your cart is empty. Add items from the market.';
      empty.append(p);
      bodyEl.append(empty);
      return;
    }

    const byId = new Map(liveItems.map((x) => [x.id, x.row]));

    for (const entry of entries) {
      const row = byId.get(entry.id);
      const line = document.createElement('div');
      line.className = 'cart-line';

      const photoBox = document.createElement('div');
      photoBox.className = 'cart-line-photo';
      if (row && row.photo_url && row.photo_url.startsWith(PHOTO_BASE)) {
        const img = document.createElement('img');
        img.src = row.photo_url;
        img.alt = '';
        photoBox.append(img);
      } else {
        const letter = document.createElement('span');
        letter.textContent = (row && row.title ? row.title : '?').trim().charAt(0).toUpperCase() || '?';
        photoBox.append(letter);
      }

      const info = document.createElement('div');
      info.className = 'cart-line-info';
      const title = document.createElement('div');
      title.className = 'cart-line-title';
      title.textContent = row ? row.title : 'Loading item…';
      const price = document.createElement('div');
      price.className = 'cart-line-price';
      price.textContent = row ? 'GHS ' + Number(row.price_ghs).toFixed(2) : 'Checking live price…';
      const seller = document.createElement('div');
      seller.className = 'muted cart-line-meta';
      seller.textContent = row && row.profiles ? 'Sold by ' + row.profiles.name : '';
      info.append(title, price, seller);

      const controls = document.createElement('div');
      controls.className = 'cart-line-controls';

      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'secondary cart-qty-btn';
      minus.textContent = '−';
      minus.setAttribute('aria-label', 'Decrease quantity of ' + (row ? row.title : 'item'));
      minus.addEventListener('click', () => {
        setQuantity(entry.id, entry.quantity - 1, row ? row.stock : undefined);
        refresh();
      });

      const qty = document.createElement('span');
      qty.className = 'cart-qty';
      qty.textContent = String(entry.quantity);

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'secondary cart-qty-btn';
      plus.textContent = '+';
      plus.setAttribute('aria-label', 'Increase quantity of ' + (row ? row.title : 'item'));
      plus.disabled = !row || entry.quantity >= row.stock;
      plus.addEventListener('click', () => {
        setQuantity(entry.id, entry.quantity + 1, row ? row.stock : undefined);
        refresh();
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'cart-remove-btn';
      removeBtn.textContent = 'Remove';
      removeBtn.setAttribute('aria-label', 'Remove ' + (row ? row.title : 'item') + ' from cart');
      removeBtn.addEventListener('click', () => {
        remove(entry.id);
        refresh();
      });

      controls.append(minus, qty, plus, removeBtn);
      line.append(photoBox, info, controls);
      bodyEl.append(line);
    }

    const total = liveItems.reduce((sum, x) => sum + Number(x.row.price_ghs) * x.quantity, 0);
    const allLive = liveItems.length === entries.length;
    totalEl.textContent = allLive
      ? 'Total: GHS ' + total.toFixed(2)
      : 'Total: checking live prices…';
    footEl.hidden = !allLive;
    checkoutBtn.disabled = !allLive;
  }

  async function refresh() {
    render();
    await loadLive();
  }

  async function open() {
    drawer.hidden = false;
    backdrop.hidden = false;
    document.body.classList.add('cart-open');
    showMessage('', false);
    drawer.querySelector('.cart-close').focus();
    await refresh();
  }

  async function checkout() {
    if (placing) return;
    placing = true;
    checkoutBtn.disabled = true;
    showMessage('Placing order…', false);

    let finalMessage = '';
    let finalIsError = false;
    let needsRefresh = false;

    try {
      const session = window.marketSession
        ? await window.marketSession
        : { user: null, profile: null };

      if (!session.user) {
        goToLogin();
        return;
      }

      if (session.profile && session.profile.role !== 'buyer') {
        finalMessage = 'Only buyer accounts can place orders.';
        finalIsError = true;
      } else {
        const place = addressEl.value.trim();
        const entries = read();

        if (place.length < 3) {
          finalMessage = 'Please enter where we should deliver (at least 3 characters).';
          finalIsError = true;
          addressEl.focus();
        } else if (entries.length > 0) {
          /* Always re-check live prices and stock right before ordering. */
          const ids = entries.map((x) => x.id);
          const { data, error } = await sb.from('listings')
            .select('id, price_ghs, stock, is_active')
            .in('id', ids)
            .eq('is_active', true);

          if (error || !data) {
            finalMessage = 'Could not check current prices. Please try again.';
            finalIsError = true;
          } else {
            const byId = new Map(data.map((row) => [Number(row.id), row]));
            const unavailable = entries.some((entry) => {
              const row = byId.get(entry.id);
              return !row || row.stock < entry.quantity;
            });

            if (unavailable) {
              finalMessage = 'An item in your cart is out of stock or no longer available. Cart updated.';
              finalIsError = true;
              needsRefresh = true;
            } else {
              /* One order per cart line, using the existing order process and pay-on-delivery.
                 Prices are set by the database trigger from the live listing, never from the browser. */
              for (const entry of entries) {
                const { error: insertError } = await sb.from('orders').insert({
                  buyer_id: session.user.id,
                  listing_id: entry.id,
                  quantity: entry.quantity,
                  delivery_address: place
                });
                if (insertError) {
                  finalMessage = 'Could not place order: ' + insertError.message;
                  finalIsError = true;
                  needsRefresh = true;
                  break;
                }
              }

              if (!finalMessage) {
                clear();
                liveItems = [];
                render();
                addressEl.value = '';
                prefillAddress(true);
                finalMessage = 'Order placed! Track it in My orders.';
              }
            }
          }
        }
      }

      if (needsRefresh) await refresh();
      showMessage(finalMessage, finalIsError);
    } finally {
      placing = false;
      checkoutBtn.disabled = !liveItems.length || liveItems.length !== read().length;
    }
  }

  drawer.querySelector('.cart-close').addEventListener('click', close);
  backdrop.addEventListener('click', close);
  checkoutBtn.addEventListener('click', checkout);
  loginBtn.addEventListener('click', goToLogin);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !drawer.hidden) close();
  });

  window.addEventListener('cm:auth-changed', (e) => {
    syncAuthUI();
    if (!e.detail.user) {
      close();
      liveItems = [];
      render();
    }
  });

  window.campusCart = {
    read,
    add,
    remove,
    setQuantity,
    clear,
    count,
    open,
    close,
    refresh
  };

  /* Tell the header to show the restored badge count on page load. */
  window.dispatchEvent(new Event('cm:cart-changed'));
  syncAuthUI();

  /* Return to the cart after signing in from the cart drawer. */
  window.marketSession.then(({ user }) => {
    syncAuthUI();
    if (user && window.location.hash === '#cart') {
      history.replaceState(null, '', window.location.pathname + window.location.search);
      open();
    }
  });
})();
