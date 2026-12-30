/* Settings page: only signed-in users, and only their own row via RLS.
   Laptop shows a sidebar with one panel at a time; phones show a section
   list first, then one section screen. The section lives in the URL hash
   (#account, #privacy, ...) so the browser Back button works too. */

(function () {
  const SECTIONS = ['account', 'password', 'privacy', 'delivery', 'appearance', 'help', 'delete'];
  const THEME_LABELS = { black: 'Black', navy: 'Navy', forest: 'Forest', plum: 'Plum', light: 'Light' };

  const messageEl = document.getElementById('message');
  const contentEl = document.getElementById('settings-content');
  const badgeEl = document.getElementById('verified-badge');

  const nameEl = document.getElementById('settings-name');
  const phoneEl = document.getElementById('settings-phone');
  const showPhoneEl = document.getElementById('settings-show-phone');
  const deliveryEl = document.getElementById('settings-delivery');
  const selfDeliveryEl = document.getElementById('settings-self-delivery');
  const shopClosedEl = document.getElementById('settings-shop-closed');
  const riderAvailableEl = document.getElementById('settings-rider-available');

  const newPassEl = document.getElementById('new-password');
  const confirmPassEl = document.getElementById('confirm-password');
  const problemEl = document.getElementById('problem-message');
  const reportsEl = document.getElementById('my-reports');

  const deleteOpenEl = document.getElementById('delete-open');
  const deleteModalEl = document.getElementById('delete-confirm');
  const deleteConfirmBtn = document.getElementById('delete-confirm-btn');
  const deleteCancelEl = document.getElementById('delete-cancel');
  const deleteSectionWarningEl = document.getElementById('delete-pending-warning');
  const deleteModalWarningEl = document.getElementById('delete-modal-warning');
  const deleteFeedbackEl = document.getElementById('delete-feedback');

  const feedbackEls = {
    account: document.getElementById('account-feedback'),
    password: document.getElementById('password-feedback'),
    privacy: document.getElementById('privacy-feedback'),
    delivery: document.getElementById('delivery-feedback'),
    seller: document.getElementById('seller-feedback'),
    rider: document.getElementById('rider-feedback'),
    help: document.getElementById('help-feedback')
  };

  let currentUser = null;
  let pendingOrder = false;
  let selectedSection = 'account';

  function say(text, isError) {
    messageEl.textContent = text;
    messageEl.className = 'settings-message ' + (isError ? 'error' : 'muted');
  }

  /* ---------- Field and action states (see "Field and action states.png") ---------- */

  function showFeedback(el, text, state) {
    if (!el) return;
    el.textContent = text || '';
    el.className = 'form-feedback' + (state ? ' ' + state : '');
  }

  function showFieldError(input, errorEl, text) {
    input.classList.add('is-invalid');
    input.setAttribute('aria-invalid', 'true');
    if (errorEl) {
      if (text) errorEl.textContent = text;
      errorEl.hidden = false;
    }
  }

  function clearFieldError(input, errorEl) {
    input.classList.remove('is-invalid');
    input.removeAttribute('aria-invalid');
    if (errorEl) errorEl.hidden = true;
  }

  function markSaved(btn, feedbackEl, text) {
    showFeedback(feedbackEl, text, 'saved');
    if (!btn) return;
    if (!btn.dataset.originalText) btn.dataset.originalText = btn.textContent;
    clearTimeout(btn._savedTimer);
    btn.classList.add('is-saved');
    btn.textContent = '✓ Saved';
    btn._savedTimer = setTimeout(() => {
      btn.classList.remove('is-saved');
      btn.textContent = btn.dataset.originalText;
    }, 2600);
  }

  function friendlyError(error) {
    const text = error && error.message ? error.message : 'Something went wrong. Please try again.';
    if (/user_settings/.test(text) || /42P01/.test(text)) {
      return 'Settings are not set up in the database yet. Please run db/014_settings.sql in the Supabase SQL Editor.';
    }
    return text;
  }

  /* ---------- Section routing (sidebar / phone list, hash in the URL) ---------- */

  const navItems = [...document.querySelectorAll('[data-settings-section]')];
  const panels = [...document.querySelectorAll('[data-settings-panel]')];

  function renderSettingsRoute() {
    const hash = window.location.hash.replace('#', '');
    let detail = false;
    if (SECTIONS.includes(hash)) {
      selectedSection = hash;
      detail = true;
    }
    document.body.classList.toggle('settings-mobile-detail', detail);
    document.body.classList.toggle('settings-mobile-list', !detail);
    for (const panel of panels) {
      panel.hidden = panel.dataset.settingsPanel !== selectedSection;
    }
    for (const item of navItems) {
      const active = item.dataset.settingsSection === selectedSection;
      item.classList.toggle('is-active', active);
      if (active) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    }
  }

  for (const item of navItems) {
    item.addEventListener('click', () => {
      const section = item.dataset.settingsSection;
      if (window.location.hash === '#' + section) {
        renderSettingsRoute();
      } else {
        window.location.hash = section; /* pushState-style entry: browser Back returns here */
      }
    });
  }

  document.getElementById('settings-back').addEventListener('click', () => {
    window.history.pushState(null, '', window.location.pathname + window.location.search);
    renderSettingsRoute();
    const first = document.querySelector('[data-settings-section="account"]');
    if (first) first.focus({ preventScroll: true });
  });

  window.addEventListener('hashchange', renderSettingsRoute);
  window.addEventListener('popstate', renderSettingsRoute);
  renderSettingsRoute();

  /* ---------- Appearance themes ---------- */

  const themeOptions = [...document.querySelectorAll('[data-theme-choice]')];
  const themePreviewNameEl = document.getElementById('theme-preview-name');
  const themePreviewBoxEl = document.getElementById('theme-preview-box');

  function syncThemeUI() {
    const current = window.campusTheme ? window.campusTheme.get() : 'black';
    for (const btn of themeOptions) {
      btn.setAttribute('aria-checked', String(btn.dataset.themeChoice === current));
    }
    if (themePreviewNameEl) themePreviewNameEl.textContent = THEME_LABELS[current] || 'Black';
    if (themePreviewBoxEl) {
      themePreviewBoxEl.dataset.previewTheme = current;
      themePreviewBoxEl.className = 'theme-preview theme-preview-' + current;
    }
  }

  for (const btn of themeOptions) {
    btn.addEventListener('click', () => {
      if (window.campusTheme) window.campusTheme.set(btn.dataset.themeChoice);
      syncThemeUI();
    });
  }
  window.addEventListener('storage', (e) => {
    if (e.key === 'cm_theme') syncThemeUI();
  });
  syncThemeUI();

  /* ---------- Saving settings (one queued save at a time, RLS-scoped) ---------- */

  function currentState() {
    return window.marketAuth ? window.marketAuth.getState() : { user: currentUser, profile: null };
  }

  function publishProfile(profilePatch, settingsPatch) {
    const state = currentState();
    if (!state.profile) return;
    if (profilePatch) Object.assign(state.profile, profilePatch);
    if (settingsPatch) {
      state.profile.user_settings = Object.assign({}, state.profile.user_settings, settingsPatch);
    }
    window.dispatchEvent(new CustomEvent('cm:auth-changed', {
      detail: { user: state.user, profile: state.profile, event: 'USER_UPDATED' }
    }));
  }

  /* Save one or more settings fields, one at a time, so quick toggles never
     overwrite each other. RLS allows only the signed-in user's own row. */
  let saveQueue = Promise.resolve();

  function saveSettings(patch) {
    const run = async () => {
      const state = currentState();
      if (!state.user) return { error: new Error('Please log in again.') };

      const existing = state.profile && state.profile.user_settings ? state.profile.user_settings : {};
      const row = Object.assign({
        user_id: state.user.id,
        phone: null,
        show_phone_after_accept: true,
        default_delivery_address: null,
        self_delivery: false,
        shop_closed: false,
        rider_available: true
      }, existing, patch);
      row.user_id = state.user.id; /* never trust a stale or foreign id */
      row.updated_at = new Date().toISOString();

      const { data, error } = await sb.from('user_settings')
        .upsert(row, { onConflict: 'user_id' })
        .select()
        .maybeSingle();

      if (error) return { error };
      if (data) publishProfile(null, data);
      else publishProfile(null, patch);
      return { data: data || row };
    };
    const next = saveQueue.then(run, run);
    saveQueue = next.catch(() => {});
    return next;
  }

  function fillForm(profile) {
    const settings = (profile && profile.user_settings) || {};
    nameEl.value = (profile && profile.name) || '';
    phoneEl.value = settings.phone || '';
    /* The switch must show the saved choice from the database. */
    showPhoneEl.checked = settings.show_phone_after_accept !== false;
    deliveryEl.value = settings.default_delivery_address || '';
    selfDeliveryEl.checked = Boolean(settings.self_delivery);
    shopClosedEl.checked = Boolean(settings.shop_closed);
    riderAvailableEl.checked = settings.rider_available !== false;

    const role = profile ? profile.role : null;
    const deliveryIntroEl = document.getElementById('delivery-intro');
    if (deliveryIntroEl) {
      deliveryIntroEl.textContent = role === 'seller'
        ? 'Choose how your sold orders are delivered.'
        : role === 'rider'
          ? 'Choose when you are available for delivery jobs.'
          : 'Choose where you usually receive campus orders.';
    }
    document.getElementById('section-buyer').hidden = role !== 'buyer';
    document.getElementById('section-seller').hidden = role !== 'seller';
    document.getElementById('section-rider').hidden = role !== 'rider';
    document.getElementById('section-delivery-other').hidden =
      role === 'buyer' || role === 'seller' || role === 'rider';
  }

  async function loadReports() {
    const { data, error } = await sb.from('support_reports')
      .select('id, message, status, created_at')
      .order('created_at', { ascending: false })
      .limit(10);

    reportsEl.textContent = '';
    if (error) {
      if (/support_reports/.test(error.message || '') || /42P01/.test(error.message || '')) {
        reportsEl.textContent = 'Reporting is not set up in the database yet. Please run db/014_settings.sql.';
      }
      return;
    }
    if (!data || !data.length) {
      reportsEl.textContent = 'No reports yet.';
      return;
    }
    for (const report of data) {
      const row = document.createElement('div');
      row.className = 'settings-report';
      const text = document.createElement('span');
      text.textContent = report.message;
      const meta = document.createElement('small');
      meta.className = 'muted';
      meta.textContent = (report.status === 'resolved' ? 'Resolved' : 'Sent') +
        ' · ' + new Date(report.created_at).toLocaleDateString();
      row.append(text, meta);
      reportsEl.append(row);
    }
  }

  async function toggleSave(input, patchFn, feedbackEl) {
    input.disabled = true;
    const result = await saveSettings(patchFn(input.checked));
    input.disabled = false;
    if (result.error) {
      input.checked = !input.checked; /* put the switch back if saving failed */
      showFeedback(feedbackEl, 'Could not save settings: ' + friendlyError(result.error), 'error');
      say('Could not save settings: ' + friendlyError(result.error), true);
    } else {
      showFeedback(feedbackEl, 'Settings saved.', 'saved');
      say('Settings saved.', false);
    }
  }

  /* ---------- Account details ---------- */

  const nameErrorEl = document.getElementById('name-error');
  const phoneErrorEl = document.getElementById('phone-error');
  const phoneHintEl = document.getElementById('phone-hint');

  for (const [input, errorEl] of [
    [nameEl, nameErrorEl],
    [newPassEl, document.getElementById('new-password-error')],
    [confirmPassEl, document.getElementById('confirm-password-error')],
    [deliveryEl, document.getElementById('delivery-error')],
    [problemEl, document.getElementById('problem-error')]
  ]) {
    input.addEventListener('input', () => clearFieldError(input, errorEl));
  }
  phoneEl.addEventListener('input', () => {
    clearFieldError(phoneEl, phoneErrorEl);
    phoneHintEl.hidden = false;
  });

  document.getElementById('save-details').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const name = nameEl.value.trim();
    const phone = phoneEl.value.trim() || null;

    clearFieldError(nameEl, nameErrorEl);
    clearFieldError(phoneEl, phoneErrorEl);
    phoneHintEl.hidden = false;

    if (name.length < 2) {
      showFieldError(nameEl, nameErrorEl);
      phoneHintEl.hidden = false;
      showFeedback(feedbackEls.account, 'Please enter a display name of at least 2 characters.', 'error');
      say('Please enter a display name of at least 2 characters.', true);
      nameEl.focus();
      return;
    }
    if (phone && (phone.length < 6 || phone.length > 30)) {
      showFieldError(phoneEl, phoneErrorEl);
      phoneHintEl.hidden = true;
      showFeedback(feedbackEls.account, 'Enter a valid phone number.', 'error');
      say('Please enter a phone number between 6 and 30 characters, or leave it blank.', true);
      phoneEl.focus();
      return;
    }

    btn.disabled = true;
    showFeedback(feedbackEls.account, 'Saving details...', '');

    /* Never include role here: the database only permits updating the name column. */
    const { data: profile, error: nameError } = await sb.from('profiles')
      .update({ name })
      .eq('id', currentUser.id)
      .select('name, role, requested_role')
      .maybeSingle();

    if (nameError) {
      btn.disabled = false;
      showFieldError(nameEl, nameErrorEl, 'Could not save your name: ' + friendlyError(nameError));
      showFeedback(feedbackEls.account, 'Could not save your name: ' + friendlyError(nameError), 'error');
      say('Could not save your name: ' + friendlyError(nameError), true);
      return;
    }

    const result = await saveSettings({ phone });
    btn.disabled = false;
    if (result.error) {
      showFieldError(phoneEl, phoneErrorEl, 'Could not save phone number: ' + friendlyError(result.error));
      phoneHintEl.hidden = true;
      showFeedback(feedbackEls.account, 'Name saved, but phone could not be saved: ' + friendlyError(result.error), 'error');
      say('Name saved, but phone could not be saved: ' + friendlyError(result.error), true);
      return;
    }
    if (profile) publishProfile({ name: profile.name });
    say('Details saved.', false);
    markSaved(btn, feedbackEls.account, 'Details saved.');
  });

  /* ---------- Change password ---------- */

  const newPassErrorEl = document.getElementById('new-password-error');
  const confirmPassErrorEl = document.getElementById('confirm-password-error');

  document.getElementById('change-password').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const password = newPassEl.value;
    const confirm = confirmPassEl.value;

    clearFieldError(newPassEl, newPassErrorEl);
    clearFieldError(confirmPassEl, confirmPassErrorEl);

    if (password.length < 6) {
      showFieldError(newPassEl, newPassErrorEl);
      showFeedback(feedbackEls.password, 'Your new password must be at least 6 characters.', 'error');
      say('Your new password must be at least 6 characters.', true);
      newPassEl.focus();
      return;
    }
    if (password !== confirm) {
      showFieldError(confirmPassEl, confirmPassErrorEl);
      showFeedback(feedbackEls.password, 'The two passwords do not match.', 'error');
      say('The two passwords do not match.', true);
      confirmPassEl.focus();
      return;
    }

    btn.disabled = true;
    showFeedback(feedbackEls.password, 'Updating password...', '');
    const { error } = await sb.auth.updateUser({ password });
    btn.disabled = false;
    if (error) {
      showFeedback(feedbackEls.password, 'Could not change password: ' + friendlyError(error), 'error');
      say('Could not change password: ' + friendlyError(error), true);
      return;
    }
    newPassEl.value = '';
    confirmPassEl.value = '';
    say('Password changed.', false);
    markSaved(btn, feedbackEls.password, 'Password changed.');
  });

  /* ---------- Privacy, buyer, seller and rider switches ---------- */

  showPhoneEl.addEventListener('change', () => {
    toggleSave(showPhoneEl, (checked) => ({ show_phone_after_accept: checked }), feedbackEls.privacy);
  });
  selfDeliveryEl.addEventListener('change', () => {
    toggleSave(selfDeliveryEl, (checked) => ({ self_delivery: checked }), feedbackEls.seller);
  });
  shopClosedEl.addEventListener('change', () => {
    toggleSave(shopClosedEl, (checked) => ({ shop_closed: checked }), feedbackEls.seller);
  });
  riderAvailableEl.addEventListener('change', () => {
    toggleSave(riderAvailableEl, (checked) => ({ rider_available: checked }), feedbackEls.rider);
  });

  const deliveryErrorEl = document.getElementById('delivery-error');

  document.getElementById('save-buyer').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const address = deliveryEl.value.trim();
    const valid = !address || (address.length >= 3 && address.length <= 200);
    clearFieldError(deliveryEl, deliveryErrorEl);
    if (!valid) {
      showFieldError(deliveryEl, deliveryErrorEl);
      showFeedback(feedbackEls.delivery, 'Please enter a delivery location between 3 and 200 characters, or leave it blank.', 'error');
      say('Please enter a delivery location between 3 and 200 characters, or leave it blank.', true);
      deliveryEl.focus();
      return;
    }
    btn.disabled = true;
    showFeedback(feedbackEls.delivery, 'Saving delivery location...', '');
    const result = await saveSettings({ default_delivery_address: address || null });
    btn.disabled = false;
    if (result.error) {
      showFeedback(feedbackEls.delivery, 'Could not save delivery location: ' + friendlyError(result.error), 'error');
      say('Could not save delivery location: ' + friendlyError(result.error), true);
    } else {
      say('Default delivery location saved. It will be filled in at checkout.', false);
      markSaved(btn, feedbackEls.delivery, 'Default delivery location saved.');
    }
  });

  /* ---------- Help and report a problem ---------- */

  const problemErrorEl = document.getElementById('problem-error');

  document.getElementById('send-problem').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const message = problemEl.value.trim();
    clearFieldError(problemEl, problemErrorEl);
    if (message.length < 5) {
      showFieldError(problemEl, problemErrorEl);
      showFeedback(feedbackEls.help, 'Please describe the problem in at least 5 characters.', 'error');
      say('Please describe the problem in at least 5 characters.', true);
      problemEl.focus();
      return;
    }
    btn.disabled = true;
    showFeedback(feedbackEls.help, 'Sending report...', '');
    const { error } = await sb.from('support_reports').insert({ message });
    btn.disabled = false;
    if (error) {
      showFieldError(problemEl, problemErrorEl, 'Could not send report: ' + friendlyError(error));
      showFeedback(feedbackEls.help, 'Could not send report: ' + friendlyError(error), 'error');
      say('Could not send report: ' + friendlyError(error), true);
      return;
    }
    problemEl.value = '';
    say('Report sent. Thank you.', false);
    markSaved(btn, feedbackEls.help, 'Report sent. Thank you.');
    await loadReports();
  });

  /* ---------- Delete account (blocked while an order is pending) ---------- */

  function applyPendingWarning() {
    if (deleteSectionWarningEl) deleteSectionWarningEl.hidden = !pendingOrder;
    if (deleteModalWarningEl) deleteModalWarningEl.hidden = !pendingOrder;
    /* The section button still opens the confirmation, which shows the
       warning; the modal's Delete button is the one blocked. */
    deleteConfirmBtn.disabled = pendingOrder;
  }

  async function loadPendingOrder() {
    try {
      const { data, error } = await sb.from('orders')
        .select('id, buyer_id, rider_id, listing_id')
        .in('status', ['placed', 'accepted', 'picked_up']);
      if (error || !data) return;
      pendingOrder = data.some((o) => o.buyer_id === currentUser.id || o.rider_id === currentUser.id);
      if (!pendingOrder) {
        const { data: listings } = await sb.from('listings').select('id').eq('seller_id', currentUser.id);
        const ownIds = new Set((listings || []).map((row) => Number(row.id)));
        pendingOrder = data.some((o) => ownIds.has(Number(o.listing_id)));
      }
    } catch { /* if the check fails, the database still blocks deletion */ }
    applyPendingWarning();
  }

  function closeDeleteModal() {
    deleteModalEl.hidden = true;
  }

  deleteOpenEl.addEventListener('click', () => {
    showFeedback(deleteFeedbackEl, '', '');
    deleteModalEl.hidden = false;
    deleteCancelEl.focus();
  });

  deleteCancelEl.addEventListener('click', () => {
    closeDeleteModal();
    deleteOpenEl.focus();
  });

  deleteModalEl.addEventListener('click', (e) => {
    if (e.target === deleteModalEl) closeDeleteModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !deleteModalEl.hidden) closeDeleteModal();
  });

  deleteConfirmBtn.addEventListener('click', async () => {
    if (pendingOrder) return;
    deleteConfirmBtn.disabled = true;
    const { error } = await sb.rpc('delete_my_account');
    if (error) {
      deleteConfirmBtn.disabled = false;
      closeDeleteModal();
      showFeedback(deleteFeedbackEl, 'Could not delete your account: ' + friendlyError(error), 'error');
      say('Could not delete your account: ' + friendlyError(error), true);
      return;
    }
    try {
      sessionStorage.setItem('cm_auth_logout', '1');
      sessionStorage.removeItem('cm_return_to_settings');
    } catch { /* storage may be unavailable */ }
    await sb.auth.signOut();
    window.location.href = 'index.html';
  });

  /* ---------- Login gate ---------- */

  window.marketSession.then(async ({ user, profile }) => {
    if (!user) {
      try { sessionStorage.setItem('cm_return_to_settings', '1'); } catch { /* storage may be unavailable */ }
      window.location.href = 'login.html';
      return;
    }

    currentUser = user;
    badgeEl.hidden = false;
    contentEl.hidden = false;
    fillForm(profile);
    renderSettingsRoute();
    say('Signed in and verified. Only you can view or change these settings.', false);
    await loadPendingOrder();
    await loadReports();
  });
})();
