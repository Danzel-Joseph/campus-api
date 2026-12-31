# Demo data scripts

Creates 100 demo listings for the **Demo Store** seller account (18 Food,
12 Drinks, 15 Books, 17 Electronics, 15 Fashion, 11 Services, 12 Other).
Start with the first 5, check them on the site, then add the other 95.

## Before seeding (one-time, done by you)

1. Log in with the existing account you chose. In **Settings**, make sure
   the display name is exactly `Demo Store`.
2. The account’s profile role must be `seller`. If it is still `buyer`,
   approve it in the Supabase dashboard:
   **Table Editor → profiles → your row → role = seller** (you can also
   clear `requested_role`). The seed script stops with instructions if
   the role or name is wrong.
3. Row Level Security stays on. The scripts use only the site’s publishable
   key plus your normal login — no service-role key, no `.env` values.

## Seed

Run from the repo root in PowerShell. You type the password yourself at a
hidden prompt; it is never saved in code, chat, or files.

```powershell
# 1) Check the manifest and image downloads only (no login, nothing created)
node scripts/demo/seed-demo.js --dry-run --limit 5

# 2) Create the first 5 listings + upload their images
node scripts/demo/seed-demo.js --email YOUR_EMAIL --limit 5
```

Re-running step 2 is safe: listings that already exist for Demo Store are
skipped, and images always upload to the same path
(`{sellerId}/demo/{slug}.jpg`, upsert on), so no duplicates are created.

After the full 100 are sourced (Phase B), finish with:

```powershell
node scripts/demo/seed-demo.js --email YOUR_EMAIL --all
```

The script prints a summary: succeeded / skipped (already existed) / failed.

## Cleanup

Deletes **only** Demo Store listings whose photos live under `{sellerId}/demo/`
plus those storage images. The account itself is kept, and any non-demo
listings on the account are untouched.

```powershell
# Dry run first: lists exactly what would be deleted
node scripts/demo/cleanup-demo.js --email YOUR_EMAIL

# Really delete
node scripts/demo/cleanup-demo.js --email YOUR_EMAIL --confirm
```

## Files

- `demo-listings.json` — the 100 listings (title, category, GHS price, stock,
  image source/licence fields; Phase B entries get image fields as they are sourced).
- `IMAGE-SOURCES.md` — photographer, source page and licence for every image used.
- `seed-demo.js` / `cleanup-demo.js` — the two scripts above (Node built-ins only).
