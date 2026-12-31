#!/usr/bin/env node
/*
 * Demo data seeder for Campus Market (Phase A/B).
 *
 * Usage (run locally in PowerShell from the repo root):
 *   node scripts/demo/seed-demo.js --dry-run --limit 5
 *   node scripts/demo/seed-demo.js --email you@example.com --limit 5
 *   node scripts/demo/seed-demo.js --email you@example.com --all
 *
 * - Uses the site's existing publishable key (parsed from web/supabase.js)
 *   plus a normal login as the Demo Store seller account. No service-role
 *   key, no .env file, nothing secret is written to disk.
 * - The password is asked with a hidden prompt. If there is no interactive
 *   terminal, set DEMO_PASSWORD in this terminal session only (never in a
 *   file, never in chat).
 * - Idempotent: listings that already exist for this seller (same title)
 *   are skipped, and images always upload to the same deterministic path
 *   {sellerId}/demo/{slug}.{ext} with upsert enabled.
 * - Row Level Security stays on: inserts/uploads only pass for a profile
 *   whose role is 'seller' and whose display name is 'Demo Store'.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const REPO_ROOT = path.join(__dirname, '..', '..');
const MANIFEST_PATH = path.join(__dirname, 'demo-listings.json');
const ALLOWED_CATEGORIES = ['Food', 'Drinks', 'Books', 'Electronics', 'Fashion', 'Services', 'Other'];
const ALLOWED_IMAGE_HOSTS = new Set(['images.unsplash.com', 'images.pexels.com', 'upload.wikimedia.org']);
const MAX_BYTES = 2 * 1024 * 1024;
const MIME_BY_EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const EXT_BY_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/* ---------------- args / config ---------------- */

function parseArgs(argv) {
  const args = { dryRun: false, all: false, limit: null, email: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--all') args.all = true;
    else if (a === '--limit') args.limit = Number(argv[++i]);
    else if (a.startsWith('--limit=')) args.limit = Number(a.slice('--limit='.length));
    else if (a === '--email') args.email = argv[++i] || null;
    else if (a.startsWith('--email=')) args.email = a.slice('--email='.length);
    else if (a === '--help' || a === '-h') args.help = true;
    else throw new Error('Unknown argument: ' + a);
  }
  if (args.limit !== null && (!Number.isInteger(args.limit) || args.limit < 1)) {
    throw new Error('--limit needs a positive whole number.');
  }
  if (args.all && args.limit !== null) throw new Error('Use either --all or --limit, not both.');
  return args;
}

function loadSiteConfig() {
  const text = fs.readFileSync(path.join(REPO_ROOT, 'web', 'supabase.js'), 'utf8');
  const urlMatch = text.match(/const SB_URL = '([^']+)'/);
  const keyMatch = text.match(/const SB_KEY = '([^']+)'/);
  if (!urlMatch || !keyMatch) throw new Error('Could not read SB_URL/SB_KEY from web/supabase.js.');
  return { url: urlMatch[1].replace(/\/+$/, ''), key: keyMatch[1] };
}

/* ---------------- prompts (password never saved) ---------------- */

function promptLine(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve((answer || '').trim());
    });
  });
}

function promptPassword(question) {
  if (process.env.DEMO_PASSWORD) return Promise.resolve(process.env.DEMO_PASSWORD);
  if (!process.stdin.isTTY) {
    return Promise.reject(new Error(
      'No interactive terminal for the hidden password prompt. In your own terminal session only, set DEMO_PASSWORD, e.g. PowerShell: $env:DEMO_PASSWORD = "your password" -- then run again. Never put it in a file or commit it.'
    ));
  }
  return new Promise((resolve) => {
    process.stdout.write(question);
    const bytes = [];
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    function cleanup() {
      try { stdin.setRawMode(false); } catch { /* already off */ }
      stdin.pause();
      stdin.removeListener('data', onData);
    }
    function onData(chunk) {
      for (const byte of chunk) {
        if (byte === 3) { // Ctrl-C
          cleanup();
          process.stdout.write('\nCancelled.\n');
          process.exit(130);
        } else if (byte === 13 || byte === 10) { // Enter
          cleanup();
          process.stdout.write('\n');
          resolve(Buffer.from(bytes).toString('utf8'));
          return;
        } else if (byte === 127 || byte === 8) { // Backspace
          if (bytes.pop() !== undefined) process.stdout.write('\b \b');
        } else if (byte >= 32) {
          bytes.push(byte);
          process.stdout.write('*');
        }
      }
    }
    stdin.on('data', onData);
  });
}

/* ---------------- manifest validation ---------------- */

function slugify(title) {
  return title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'listing';
}

function validateManifest(manifest) {
  const problems = [];
  const listings = manifest.listings;
  if (!Array.isArray(listings) || listings.length === 0) problems.push('Manifest has no listings.');
  const titles = new Set();
  const slugs = new Set();
  listings.forEach((item, index) => {
    const where = 'Entry ' + (index + 1) + ' ("' + (item.title || '?') + '")';
    if (!item.title || !item.title.trim()) problems.push(where + ': missing title.');
    if (item.title && item.title.trim().length > 80) problems.push(where + ': title over 80 chars.');
    if (item.title) {
      const key = item.title.trim().toLowerCase();
      if (titles.has(key)) problems.push(where + ': duplicate title.');
      titles.add(key);
      const slug = slugify(item.title);
      if (slugs.has(slug)) problems.push(where + ': duplicate slug "' + slug + '".');
      slugs.add(slug);
    }
    if (!ALLOWED_CATEGORIES.includes(item.category)) problems.push(where + ': bad category "' + item.category + '".');
    if (!Number.isFinite(item.price_ghs) || item.price_ghs <= 0) problems.push(where + ': price must be above 0.');
    if (!Number.isInteger(item.stock) || item.stock < 0) problems.push(where + ': stock must be a whole number >= 0.');
  });
  return problems;
}

function selectEntries(manifest, args) {
  if (args.all) return manifest.listings.slice();
  if (args.limit !== null) return manifest.listings.slice(0, args.limit);
  return manifest.listings.slice(0, 5);
}

/* ---------------- REST helpers (no extra dependencies) ---------------- */

async function readJsonResponse(response, label) {
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!response.ok) {
    const detail = (body && (body.message || body.msg || body.error_description)) || text.slice(0, 200);
    throw new Error(label + ' failed (' + response.status + ')' + (detail ? ': ' + detail : ''));
  }
  return body;
}

function detectImageMime(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

async function downloadCheckedImage(imageUrl) {
  const parsed = new URL(imageUrl);
  if (!ALLOWED_IMAGE_HOSTS.has(parsed.hostname)) {
    throw new Error('Image host not allow-listed: ' + parsed.hostname);
  }
  const response = await fetch(imageUrl, { redirect: 'follow' });
  if (!response.ok) throw new Error('Image download failed (' + response.status + ').');
  const buffer = Buffer.from(await response.arrayBuffer());
  const declared = (response.headers.get('content-type') || '').split(';')[0].trim();
  const detected = detectImageMime(buffer);
  if (!detected) throw new Error('Downloaded file is not a JPEG/PNG/WebP image.');
  if (declared && declared !== detected) throw new Error('Image type mismatch (declared ' + declared + ', detected ' + detected + ').');
  if (buffer.length === 0) throw new Error('Downloaded image is empty.');
  if (buffer.length > MAX_BYTES) throw new Error('Image is over 2 MB (' + (buffer.length / 1024 / 1024).toFixed(2) + ' MB).');
  return { buffer, mime: detected, ext: EXT_BY_MIME[detected] };
}

/* ---------------- main ---------------- */

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node scripts/demo/seed-demo.js [--dry-run] [--limit N | --all] [--email you@example.com]');
    return;
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const problems = validateManifest(manifest);
  if (problems.length) {
    console.error('Manifest problems:\n- ' + problems.join('\n- '));
    process.exitCode = 1;
    return;
  }

  const selected = selectEntries(manifest, args);
  const missingSource = selected.filter((item) => !item.imageUrl);
  if (missingSource.length) {
    console.error('Selected listings without an image source (' + missingSource.length + '): ' +
      missingSource.slice(0, 5).map((i) => i.title).join(', ') + (missingSource.length > 5 ? ', ...' : ''));
    console.error('Fill imageUrl/source fields in demo-listings.json first (Phase B), or use --limit for the sourced batch.');
    process.exitCode = 1;
    return;
  }

  console.log('Selected ' + selected.length + ' listing(s)' + (args.dryRun ? ' [dry run: no login, upload or insert]' : '') + '.');

  if (args.dryRun) {
    let ok = 0;
    const failures = [];
    for (const item of selected) {
      try {
        const image = await downloadCheckedImage(item.imageUrl);
        ok += 1;
        console.log('  OK  ' + item.title + ' -> ' + image.mime + ', ' + Math.round(image.buffer.length / 1024) + ' KB');
      } catch (err) {
        failures.push(item.title + ': ' + err.message);
        console.log('  FAIL ' + item.title + ': ' + err.message);
      }
    }
    console.log('Dry run summary: ' + ok + ' image(s) OK, ' + failures.length + ' failed.');
    if (failures.length) process.exitCode = 1;
    return;
  }

  const config = loadSiteConfig();
  const email = args.email || (await promptLine('Demo Store account email: '));
  if (!email) throw new Error('Email is required.');
  const password = await promptPassword('Password (hidden, typed by you): ');
  if (!password) throw new Error('Password is required.');

  const anonHeaders = { apikey: config.key, 'Content-Type': 'application/json' };

  const loginResponse = await fetch(config.url + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: anonHeaders,
    body: JSON.stringify({ email, password })
  });
  const login = await readJsonResponse(loginResponse, 'Login');
  const token = login.access_token;
  const userId = login.user && login.user.id;
  if (!token || !userId) throw new Error('Login did not return a session.');
  const authHeaders = { ...anonHeaders, Authorization: 'Bearer ' + token };

  const profileResponse = await fetch(
    config.url + '/rest/v1/profiles?id=eq.' + encodeURIComponent(userId) + '&select=name,role,requested_role',
    { headers: authHeaders }
  );
  const profiles = await readJsonResponse(profileResponse, 'Profile check');
  const profile = profiles && profiles[0];
  if (!profile) throw new Error('No profile found for this account. Log in on the site once so the profile is created, then run again.');
  if (profile.name !== 'Demo Store') {
    throw new Error('Profile name is "' + profile.name + '", not "Demo Store". Change it in Settings first, then run again.');
  }
  if (profile.role !== 'seller') {
    throw new Error('Profile role is "' + profile.role + '", not "seller". Approve the seller role in the Supabase dashboard (Table Editor -> profiles -> this row -> role = seller), then run again.');
  }
  console.log('Logged in as Demo Store (' + userId + ').');

  const existingResponse = await fetch(
    config.url + '/rest/v1/listings?seller_id=eq.' + encodeURIComponent(userId) + '&select=title,photo_url&limit=1000',
    { headers: authHeaders }
  );
  const existing = await readJsonResponse(existingResponse, 'Existing listings check');
  const existingTitles = new Set((existing || []).map((row) => String(row.title || '').trim().toLowerCase()));

  let succeeded = 0;
  let skipped = 0;
  const failures = [];

  for (const item of selected) {
    const titleKey = item.title.trim().toLowerCase();
    if (existingTitles.has(titleKey)) {
      skipped += 1;
      console.log('  SKIP (already exists) ' + item.title);
      continue;
    }

    let storagePath = null;
    try {
      const image = await downloadCheckedImage(item.imageUrl);
      storagePath = userId + '/demo/' + slugify(item.title) + '.' + image.ext;
      const expectedExt = item.imageExt ? MIME_BY_EXT[item.imageExt.replace('.', '')] : null;
      if (expectedExt && expectedExt !== image.mime) {
        throw new Error('Manifest imageExt does not match the downloaded image (' + image.mime + ').');
      }

      const uploadUrl = config.url + '/storage/v1/object/listing-photos/' +
        storagePath.split('/').map(encodeURIComponent).join('/');
      const uploadResponse = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          apikey: config.key,
          Authorization: 'Bearer ' + token,
          'Content-Type': image.mime,
          'x-upsert': 'true'
        },
        body: image.buffer
      });
      await readJsonResponse(uploadResponse, 'Storage upload');

      const photoUrl = config.url + '/storage/v1/object/public/listing-photos/' +
        storagePath.split('/').map(encodeURIComponent).join('/');
      const insertResponse = await fetch(config.url + '/rest/v1/listings', {
        method: 'POST',
        headers: { ...authHeaders, Prefer: 'return=representation' },
        body: JSON.stringify({
          seller_id: userId,
          title: item.title.trim(),
          category: item.category,
          price_ghs: item.price_ghs,
          stock: item.stock,
          photo_url: photoUrl
        })
      });
      await readJsonResponse(insertResponse, 'Listing insert');
      existingTitles.add(titleKey);
      succeeded += 1;
      console.log('  OK  ' + item.title + ' (' + Math.round(image.buffer.length / 1024) + ' KB uploaded)');
    } catch (err) {
      failures.push(item.title + ': ' + err.message);
      console.log('  FAIL ' + item.title + ': ' + err.message);
      if (storagePath) {
        try {
          await fetch(config.url + '/storage/v1/object/listing-photos/' +
            storagePath.split('/').map(encodeURIComponent).join('/'), {
            method: 'DELETE',
            headers: { apikey: config.key, Authorization: 'Bearer ' + token }
          });
        } catch { /* orphan cleanup is best-effort; deterministic path gets upserted next run */ }
      }
    }
  }

  console.log('Seed summary: ' + succeeded + ' succeeded, ' + skipped + ' skipped (already existed), ' + failures.length + ' failed.');
  if (failures.length) {
    console.log('Failures:\n- ' + failures.join('\n- '));
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Seed failed: ' + err.message);
  process.exitCode = 1;
});
