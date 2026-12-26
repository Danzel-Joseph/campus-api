-- PROFILES
create policy "Anyone can view profiles"
  on public.profiles for select
  using (true);

create policy "Users can create their own profile"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

-- LISTINGS
create policy "Anyone can view listings"
  on public.listings for select
  using (true);

create policy "Sellers can post their own listings"
  on public.listings for insert
  to authenticated
  with check (
    seller_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'seller'
    )
  );

create policy "Sellers can edit their own listings"
  on public.listings for update
  to authenticated
  using (seller_id = (select auth.uid()))
  with check (
    seller_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'seller'
    )
  );

create policy "Sellers can delete their own listings"
  on public.listings for delete
  to authenticated
  using (seller_id = (select auth.uid()));