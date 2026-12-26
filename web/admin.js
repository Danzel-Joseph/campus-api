const openEl = document.getElementById('open-reports');
const resolvedEl = document.getElementById('resolved-reports');
const msgEl = document.getElementById('message');

const PHOTO_BASE = SB_URL + '/storage/v1/object/public/listing-photos/';
const REASON_LABELS = {
  person: 'Shows or sells a person',
  prohibited: 'Prohibited or unsafe item',
  scam: 'Scam or misleading price',
  misleading: 'Wrong description or photo',
  other: 'Other'
};

function say(text, isError) {
  msgEl.textContent = text;
  msgEl.className = isError ? 'error' : 'muted';
}

function when(iso) {
  return new Date(iso).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
}

function buildThumb(listing) {
  const box = document.createElement('div');
  box.className = 'report-thumb';

  function fallback() {
    box.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'product-photo-empty';
    empty.textContent = (listing && listing.title ? listing.title : '?').trim().charAt(0).toUpperCase() || '?';
    box.append(empty);
  }

  if (listing && listing.photo_url && listing.photo_url.startsWith(PHOTO_BASE)) {
    const img = document.createElement('img');
    img.src = listing.photo_url;
    img.alt = listing.title || 'Reported listing';
    img.addEventListener('error', fallback, { once: true });
    box.append(img);
  } else {
    fallback();
  }

  return box;
}

function buildReportCard(report) {
  const card = document.createElement('article');
  card.className = 'card report-card';

  const listing = report.listings;
  const head = document.createElement('div');
  head.className = 'report-head';
  head.append(buildThumb(listing));

  const info = document.createElement('div');
  info.className = 'report-info';

  const title = document.createElement('div');
  title.className = 'price';
  title.textContent = listing ? listing.title : 'Listing removed';

  const seller = listing && listing.profiles ? listing.profiles.name : 'Unknown seller';
  const meta = document.createElement('div');
  meta.className = 'muted';
  meta.textContent = listing
    ? 'GHS ' + Number(listing.price_ghs).toFixed(2) + ' · Seller: ' + seller + (listing.is_active ? ' · Visible' : ' · Hidden')
    : 'No longer in database';

  const reason = document.createElement('div');
  reason.textContent = 'Reason: ' + (REASON_LABELS[report.reason] || report.reason);

  const reporter = report.reporter ? report.reporter.name : 'Unknown user';
  const by = document.createElement('div');
  by.className = 'muted';
  by.textContent = 'Reported by ' + reporter + ' · ' + when(report.created_at);

  const status = document.createElement('span');
  status.className = 'status status-' + report.status;
  status.textContent = report.status;

  info.append(title, meta, reason, by, status);

  if (report.details) {
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = 'Note: "' + report.details + '"';
    info.append(note);
  }

  head.append(info);
  card.append(head);

  if (report.status === 'open' && listing) {
    const actions = document.createElement('div');
    actions.className = 'report-actions-admin';

    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.textContent = listing.is_active ? 'Hide listing' : 'Mark actioned';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'danger';
    delBtn.textContent = 'Delete listing';

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'secondary';
    dismissBtn.textContent = 'Dismiss report';

    function setBusy(busy) {
      hideBtn.disabled = busy;
      delBtn.disabled = busy;
      dismissBtn.disabled = busy;
    }

    hideBtn.addEventListener('click', async () => {
      setBusy(true);
      const { data, error } = await sb.rpc('admin_hide_listing', { p_listing_id: listing.id });
      if (error) {
        say('Could not hide listing: ' + error.message, true);
        setBusy(false);
        return;
      }
      say(data ? 'Listing hidden and open reports marked actioned.' : 'Listing was not found.', !data);
      await loadReports();
    });

    delBtn.addEventListener('click', async () => {
      if (!confirm('Permanently delete "' + listing.title + '"? This cannot be undone.')) return;
      setBusy(true);
      const { data, error } = await sb.rpc('admin_delete_listing', { p_listing_id: listing.id });
      if (error) {
        say('Could not delete listing: ' + error.message, true);
        setBusy(false);
        return;
      }
      if (data && listing.photo_url && listing.photo_url.startsWith(PHOTO_BASE)) {
        const photoPath = listing.photo_url.slice(PHOTO_BASE.length);
        await sb.storage.from('listing-photos').remove([photoPath]);
      }
      say(data ? 'Listing deleted permanently.' : 'Listing was not found.', !data);
      await loadReports();
    });

    dismissBtn.addEventListener('click', async () => {
      setBusy(true);
      const { data, error } = await sb.rpc('admin_dismiss_report', { p_report_id: report.id });
      if (error) {
        say('Could not dismiss report: ' + error.message, true);
        setBusy(false);
        return;
      }
      say(data ? 'Report dismissed. Listing stays visible.' : 'Report was already handled.', !data);
      await loadReports();
    });

    actions.append(hideBtn, delBtn, dismissBtn);
    card.append(actions);
  }

  return card;
}

async function loadReports() {
  const cols = 'id, reason, details, status, created_at, listings(id, title, price_ghs, photo_url, is_active, seller_id, profiles(name)), reporter:profiles!listing_reports_reporter_id_fkey(name)';

  const [openRes, resolvedRes] = await Promise.all([
    sb.from('listing_reports')
      .select(cols)
      .eq('status', 'open')
      .order('created_at', { ascending: false }),
    sb.from('listing_reports')
      .select(cols)
      .in('status', ['actioned', 'dismissed'])
      .order('created_at', { ascending: false })
      .limit(20)
  ]);

  openEl.textContent = '';
  resolvedEl.textContent = '';

  if (openRes.error || resolvedRes.error) {
    say('Could not load reports: ' + (openRes.error || resolvedRes.error).message, true);
    return;
  }

  if (!openRes.data || openRes.data.length === 0) {
    openEl.textContent = 'No open reports right now.';
  } else {
    for (const report of openRes.data) openEl.append(buildReportCard(report));
  }

  if (!resolvedRes.data || resolvedRes.data.length === 0) {
    resolvedEl.textContent = 'No resolved reports yet.';
  } else {
    for (const report of resolvedRes.data) resolvedEl.append(buildReportCard(report));
  }
}

async function init() {
  const session = window.marketSession
    ? await window.marketSession
    : { user: null, profile: null };

  if (!session.user) {
    window.location.href = 'login.html';
    return;
  }

  if (!session.profile || session.profile.role !== 'admin') {
    window.location.href = 'index.html';
    return;
  }

  say('', false);
  await loadReports();
}

init();
