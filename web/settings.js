/* Settings page: only signed-in users, and only their own row via RLS. */

(function () {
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
  const deleteConfirmEl = document.getElementById('delete-confirm');
  const deleteCheckEl = document.getElementById('delete-check');
  const deleteConfirmBtn = document.getElementById('delete-confirm-btn');
  const deleteCancelEl = document.getElementById('delete-cancel');

  let currentUser = null;

  function say(text, isError) {
    messageEl.textContent = text;
    messageEl.className = 'settings-message ' + (isError ? 'error' : 'muted');
  }

  function friendlyError(error) {
    const text = error && error.message ? error.message : 'Something went wrong. Please try again.';
    if (/user_settings/.test(text) || /42P01/.test(text)) {
      return 'Settings are not set up in the database yet. Please run db/014_settings.sql in the Supabase SQL Editor.';
    }
    return text;
  }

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
    showPhoneEl.checked = settings.show_phone_after_accept !== false;
    deliveryEl.value = settings.default_delivery_address || '';
    selfDeliveryEl.checked = Boolean(settings.self_delivery);
    shopClosedEl.checked = Boolean(settings.shop_closed);
    riderAvailableEl.checked = settings.rider_available !== false;

    const role = profile ? profile.role : null;
    document.getElementById('section-buyer').hidden = role !== 'buyer';
    document.getElementById('section-seller').hidden = role !== 'seller';
    document.getElementById('section-rider').hidden = role !== 'rider';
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

  async function toggleSave(input, patchFn) {
    input.disabled = true;
    const result = await saveSettings(patchFn(input.checked));
    input.disabled = false;
    if (result.error) {
      input.checked = !input.checked; /* put the switch back if saving failed */
      say('Could not save settings: ' + friendlyError(result.error), true);
    } else {
      say('Settings saved.', false);
    }
  }

  /* ---------- Account details ---------- */

  document.getElementById('save-details').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const name = nameEl.value.trim();
    const phone = phoneEl.value.trim() || null;

    if (name.length < 2) {
      say('Please enter a display name of at least 2 characters.', true);
      return;
    }
    if (phone && (phone.length < 6 || phone.length > 30)) {
      say('Please enter a phone number between 6 and 30 characters, or leave it blank.', true);
      return;
    }

    btn.disabled = true;
    say('Saving details...', false);

    /* Never include role here: the database only permits updating the name column. */
    const { data: profile, error: nameError } = await sb.from('profiles')
      .update({ name })
      .eq('id', currentUser.id)
      .select('name, role, requested_role')
      .maybeSingle();

    if (nameError) {
      btn.disabled = false;
      say('Could not save your name: ' + friendlyError(nameError), true);
      return;
    }

    const result = await saveSettings({ phone });
    btn.disabled = false;
    if (result.error) {
      say('Name saved, but phone could not be saved: ' + friendlyError(result.error), true);
      return;
    }
    if (profile) publishProfile({ name: profile.name });
    say('Details saved.', false);
  });

  /* ---------- Change password ---------- */

  document.getElementById('change-password').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const password = newPassEl.value;
    const confirm = confirmPassEl.value;

    if (password.length < 6) {
      say('Your new password must be at least 6 characters.', true);
      return;
    }
    if (password !== confirm) {
      say('The two passwords do not match.', true);
      return;
    }

    btn.disabled = true;
    say('Updating password...', false);
    const { error } = await sb.auth.updateUser({ password });
    btn.disabled = false;
    if (error) {
      say('Could not change password: ' + friendlyError(error), true);
      return;
    }
    newPassEl.value = '';
    confirmPassEl.value = '';
    say('Password changed.', false);
  });

  /* ---------- Privacy, buyer, seller and rider switches ---------- */

  showPhoneEl.addEventListener('change', () => {
    toggleSave(showPhoneEl, (checked) => ({ show_phone_after_accept: checked }));
  });
  selfDeliveryEl.addEventListener('change', () => {
    toggleSave(selfDeliveryEl, (checked) => ({ self_delivery: checked }));
  });
  shopClosedEl.addEventListener('change', () => {
    toggleSave(shopClosedEl, (checked) => ({ shop_closed: checked }));
  });
  riderAvailableEl.addEventListener('change', () => {
    toggleSave(riderAvailableEl, (checked) => ({ rider_available: checked }));
  });

  document.getElementById('save-buyer').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const address = deliveryEl.value.trim();
    const valid = !address || (address.length >= 3 && address.length <= 200);
    if (!valid) {
      say('Please enter a delivery location between 3 and 200 characters, or leave it blank.', true);
      return;
    }
    btn.disabled = true;
    say('Saving delivery location...', false);
    const result = await saveSettings({ default_delivery_address: address || null });
    btn.disabled = false;
    if (result.error) {
      say('Could not save delivery location: ' + friendlyError(result.error), true);
    } else {
      say('Default delivery location saved. It will be filled in at checkout.', false);
    }
  });

  /* ---------- Help and report a problem ---------- */

  document.getElementById('send-problem').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const message = problemEl.value.trim();
    if (message.length < 5) {
      say('Please describe the problem in at least 5 characters.', true);
      return;
    }
    btn.disabled = true;
    say('Sending report...', false);
    const { error } = await sb.from('support_reports').insert({ message });
    btn.disabled = false;
    if (error) {
      say('Could not send report: ' + friendlyError(error), true);
      return;
    }
    problemEl.value = '';
    say('Report sent. Thank you.', false);
    await loadReports();
  });

  /* ---------- Delete account ---------- */

  deleteOpenEl.addEventListener('click', () => {
    deleteConfirmEl.hidden = false;
    deleteCheckEl.checked = false;
    deleteConfirmBtn.disabled = true;
    deleteOpenEl.hidden = true;
  });

  deleteCancelEl.addEventListener('click', () => {
    deleteConfirmEl.hidden = true;
    deleteOpenEl.hidden = false;
  });

  deleteCheckEl.addEventListener('change', () => {
    deleteConfirmBtn.disabled = !deleteCheckEl.checked;
  });

  deleteConfirmBtn.addEventListener('click', async () => {
    if (!deleteCheckEl.checked) return;
    deleteConfirmBtn.disabled = true;
    say('Deleting your account...', false);
    const { error } = await sb.rpc('delete_my_account');
    if (error) {
      deleteConfirmBtn.disabled = false;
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
    say('Signed in and verified. Only you can view or change these settings.', false);
    await loadReports();
  });
})();
