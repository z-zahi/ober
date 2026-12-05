-- Ober: tables, row level security and the profile trigger.
-- Run once in the Supabase dashboard (SQL Editor) or with `supabase db push`.
-- Accounts and passwords live in Supabase Auth (auth.users); these tables hold the rider's data.

-- ---------------------------------------------------------------------------------------------
-- Profiles: one row per account, created by the trigger below when someone signs up.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) <= 80),
  email text not null,
  phone text not null,
  payment_method text not null default 'Cash' check (payment_method in ('Cash', 'Card', 'Wallet')),
  -- File name of the profile photo on the rider's phone, or null.
  photo text
);

-- ---------------------------------------------------------------------------------------------
-- Rides booked by a rider. The fare is checked against the ride option, so a client cannot
-- book OberX for less than EGP 120.
create table public.rides (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pickup text not null check (char_length(pickup) between 3 and 200),
  destination text not null check (char_length(destination) between 3 and 200),
  car_type text not null,
  price integer not null,
  payment_method text not null check (payment_method in ('Cash', 'Card', 'Wallet')),
  booked_at timestamptz not null default now(),
  scheduled_at timestamptz not null,
  status text not null default 'Scheduled' check (status in ('Scheduled', 'Completed', 'Cancelled')),
  constraint fare_matches_option check (
    (car_type = 'OberX' and price = 120) or (car_type = 'OberXL' and price = 200)
  )
);
create index rides_by_rider on public.rides (rider_id, booked_at desc);

-- ---------------------------------------------------------------------------------------------
-- Saved places (Home, University, ...) shown as shortcuts on Home.
create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 30),
  address text not null check (char_length(address) between 3 and 200),
  created_at timestamptz not null default now()
);
create index saved_places_by_user on public.saved_places (user_id, created_at);

-- ---------------------------------------------------------------------------------------------
-- Row level security: a signed-in rider reads and changes only their own rows.
-- Without a policy nothing is allowed, so rides cannot be deleted and profiles cannot be inserted
-- from the app.
alter table public.profiles enable row level security;
alter table public.rides enable row level security;
alter table public.saved_places enable row level security;

create policy "Riders read their own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Riders update their own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Riders read their own rides" on public.rides
  for select to authenticated using ((select auth.uid()) = rider_id);
create policy "Riders book rides for themselves" on public.rides
  for insert to authenticated with check ((select auth.uid()) = rider_id);
create policy "Riders change their own rides" on public.rides
  for update to authenticated using ((select auth.uid()) = rider_id) with check ((select auth.uid()) = rider_id);

create policy "Riders read their own places" on public.saved_places
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Riders save places for themselves" on public.saved_places
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Riders remove their own places" on public.saved_places
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Table and column privileges: nothing for signed-out visitors, and only the columns the app
-- changes for signed-in riders (a ride's status, never its fare or rider).
revoke all on public.profiles, public.rides, public.saved_places from anon, authenticated;
grant select on public.profiles, public.rides, public.saved_places to authenticated;
grant update (full_name, phone, payment_method, photo) on public.profiles to authenticated;
grant insert (pickup, destination, car_type, price, payment_method, scheduled_at) on public.rides to authenticated;
grant update (status) on public.rides to authenticated;
grant insert (label, address) on public.saved_places to authenticated;
grant delete on public.saved_places to authenticated;

-- ---------------------------------------------------------------------------------------------
-- A profile is created with every new account, from the name and phone given at sign-up,
-- and its email follows the account's email.
create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    coalesce(new.raw_user_meta_data ->> 'phone', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create function public.copy_email_to_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.copy_email_to_profile();
