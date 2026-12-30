# Campus Marketplace

I’m building this so students and traders on campus have one place to buy and sell. You can post an item or service, order from someone else, and get it delivered by a rider or by the seller.

## What it does

- You can sign up and have your own profile.
- Anyone can browse listings, even without an account.
- Sellers post listings. Buyers can’t.
- Buyers place orders, and the database handles the pricing.
- When an order is accepted, the stock goes down.
- For delivery, the buyer gets a 4-digit code and the rider types it in to confirm.
- Sellers can also deliver their own items, because a rider isn’t always available. This uses the same code, with 5 tries.

## What I used

I used Supabase for the database (PostgreSQL) and for sign-up and login. Row-level security rules control who can see and change what. The web app is written in JavaScript.

Before this, I built an earlier backend with Node.js, Express and SQL Server.

## Running your own copy

1. Create a project at [supabase.com](https://supabase.com).
2. Open the SQL Editor.
3. Run the files in the `db/` folder one at a time, in number order (`001` through `014`).
4. Copy `web/supabase.example.js` to `web/supabase.js` (or update `web/supabase.js`) with your project URL and public publishable/`anon` key.

If you already have an existing database from before these fixes, run `db/012_fixes_and_storage.sql`, `db/013_listing_reports_and_admin.sql` and `db/014_settings.sql`. To use the moderation page (`web/admin.html`), set your own account's `role` to `admin` in the Supabase Table Editor.

Keep the `service_role` key out of the code.

## What’s next

I want to add a live delivery map with an arrival alert, and later replace Supabase with my own backend.

## About me

I’m Danzel Agbeko, a Computer Science student at the University of Cape Coast.
