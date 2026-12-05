-- Demo data for the account ali@ober.app (password ober123), which is created first through the app's
-- Sign Up screen or supabase.auth.signUp, so Supabase Auth hashes its password.
-- Run in the SQL Editor. It replaces the demo rider's trips and places, so it can be run again.

with demo as (select id from auth.users where email = 'ali@ober.app')
delete from public.rides where rider_id in (select id from demo);

with demo as (select id from auth.users where email = 'ali@ober.app')
delete from public.saved_places where user_id in (select id from demo);

insert into public.rides (rider_id, pickup, destination, car_type, price, payment_method, booked_at, scheduled_at, status)
select u.id, r.pickup, r.destination, r.car_type, r.price, r.payment_method,
       date_trunc('day', now()) - r.booked_days * interval '1 day' + r.booked_hour * interval '1 hour',
       date_trunc('day', now()) - r.ride_days * interval '1 day' + r.ride_hour * interval '1 hour',
       r.status
from auth.users u,
  (values
    ('The British University in Egypt, El Sherouk', 'City Stars Mall, Nasr City', 'OberX', 120, 'Cash', 4, 9, 3, 17, 'Completed'),
    ('Madinaty Gate 1', 'Cairo International Airport, Terminal 3', 'OberXL', 200, 'Card', 6, 20, 5, 6, 'Cancelled'),
    ('Cairo Festival City Mall', 'The British University in Egypt, El Sherouk', 'OberX', 120, 'Wallet', 10, 8, 9, 8, 'Completed')
  ) as r (pickup, destination, car_type, price, payment_method, booked_days, booked_hour, ride_days, ride_hour, status)
where u.email = 'ali@ober.app';

insert into public.saved_places (user_id, label, address, created_at)
select u.id, p.label, p.address, now() + p.position * interval '1 second'
from auth.users u,
  (values ('Home', 'Madinaty Gate 1', 1), ('University', 'The British University in Egypt, El Sherouk', 2))
    as p (label, address, position)
where u.email = 'ali@ober.app';

select
  (select count(*) from public.rides r join auth.users u on u.id = r.rider_id where u.email = 'ali@ober.app') as rides,
  (select count(*) from public.saved_places p join auth.users u on u.id = p.user_id where u.email = 'ali@ober.app') as places;
