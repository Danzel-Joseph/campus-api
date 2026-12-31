#!/usr/bin/env node
/*
 * Demo data cleanup for Campus Market.
 *
 * Usage (run locally in PowerShell from the repo root):
 *   node scripts/demo/cleanup-demo.js --email you@example.com            (dry run: list only)
 *   node scripts/demo/cleanup-demo.js --email you@example.com --confirm  (actually delete)
 *
 * Deletes ONLY demo data belonging to the logged-in Demo Store account:
 *   - listing rows whose photo_url contains /{sellerId}/demo/
 *   - storage objects under {sellerId}/demo/ in the listing-photos bucket
 * The account itself is kept, and any other listings on the account
 * (for example real listings outside the demo/ folder) are untouched.
 * Row Level Security stays on; no service-role key is needed.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const REPO_ROOT = path.join(__dirname, '..', '..');

function parseArgs(argv) {
  const args = { confirm: false, email: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--confirm') args.confirm = true;
    else if (a === '--email') args.email = argv[++i] || null;
    else if (a.startsWith('--email=')) args.email = a.slice('--email='.length);
    else if (a === '--help' || a === '-h') args.help = true;
    else throw new Error('Unknown argument: ' + a);
  }
  return args;
}

function loadSiteConfig() {
  const text = fs.readFileSync(path.join(REPO_ROOT, 'web', 'supabase.js'), 'utf8');
  const urlMatch = text.match(/const SB_URL = '([^']+)'/);
  const keyMatch = text.match(/const SB_KEY = '([^']+)'/);
  if (!urlMatch || !keyMatch) throw new Error('Could not read SB_URL/SB_KEY from web/supabase.js.');
  return { url: urlMatch[1].replace(/\/+$/, ''), key: keyMatch[1] };
}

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
        if (byte === 3) {
          cleanup();
          process.stdout.write('\nCancelled.\n');
          process.exit(130);
        } else if (byte === 13 || byte === 10) {
          cleanup();
          process.stdout.write('\n');
          resolve(Buffer.from(bytes).toString('utf8'));
          return;
        } else if (byte === 127 || byte === 8) {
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

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node scripts/demo/cleanup-demo.js --email you@example.com [--confirm]');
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
  const demoMarker = '/' + userId + '/demo/';

  console.log('Logged in (' + userId + '). Demo marker: ...' + demoMarker + '(dry-run=' + !args.confirm + ')');

  const like = encodeURIComponent('*' + demoMarker + '*');
  const listingsResponse = await fetch(
    config.url + '/rest/v1/listings?seller_id=eq.' + encodeURIComponent(userId) +
    '&photo_url=like.' + like + '&select=id,title,photo_url&limit=1000',
    { headers: authHeaders }
  );
  const listings = await readJsonResponse(listingsResponse, 'Find demo listings') || [];

  const unsafe = listings.filter((row) => !String(row.photo_url || '').includes(demoMarker));
  if (unsafe.length) {
    throw new Error('Safety stop: ' + unsafe.length + ' matched listing(s) do not contain the demo marker; nothing deleted.');
  }

  let objects = [];
  const listResponse = await fetch(config.url + '/storage/v1/object/list/listing-photos', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ prefix: userId + '/demo/', limit: 1000, offset: 0, sortBy: { column: 'name', order: 'asc' } })
  });
  objects = await readJsonResponse(listResponse, 'List demo images') || [];
  const prefixes = objects.map((obj) => userId + '/demo/' + obj.name).filter((name) => !name.endsWith('/'));

  console.log('Demo listings found: ' + listings.length);
  for (const row of listings) console.log('  - ' + row.title + ' (id ' + row.id + ')');
  console.log('Demo images found: ' + prefixes.length);
  for (const name of prefixes.slice(0, 120)) console.log('  - ' + name);
  if (prefixes.length > 120) console.log('  ... and ' + (prefixes.length - 120) + ' more');

  if (!args.confirm) {
    console.log('Dry run only. Re-run with --confirm to delete exactly the items above.');
    return;
  }

  let deletedListings = 0;
  for (let i = 0; i < listings.length; i += 100) {
    const chunk = listings.slice(i, i + 100);
    const ids = chunk.map((row) => row.id).join(',');
    const del = await fetch(config.url + '/rest/v1/listings?id=in.(' + ids + ')', {
      method: 'DELETE',
      headers: { ...authHeaders, Prefer: 'return=representation' }
    });
    const removed = await readJsonResponse(del, 'Delete demo listings');
    deletedListings += Array.isArray(removed) ? removed.length : chunk.length;
  }

  let deletedImages = 0;
  for (let i = 0; i < prefixes.length; i += 100) {
    const chunk = prefixes.slice(i, i + 100);
    const del = await fetch(config.url + '/storage/v1/object/listing-photos', {
      method: 'DELETE',
      headers: authHeaders,
      body: JSON.stringify({ prefixes: chunk })
    });
    await readJsonResponse(del, 'Delete demo images');
    deletedImages += chunk.length;
  }

  const verifyResponse = await fetch(
    config.url + '/rest/v1/listings?seller_id=eq.' + encodeURIComponent(userId) +
    '&photo_url=like.' + like + '&select=id&limit=1000',
    { headers: authHeaders }
  );
  const remaining = await readJsonResponse(verifyResponse, 'Verify cleanup') || [];

  console.log('Cleanup summary: ' + deletedListings + ' listing(s) deleted, ' + deletedImages + ' image(s) deleted, ' + remaining.length + ' demo listing(s) remaining.');
  if (remaining.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error('Cleanup failed: ' + err.message);
  process.exitCode = 1;
});
