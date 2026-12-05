/**
 * Checks the rules of the real Supabase project (supabase/migrations) from outside the app:
 *   bun run check:supabase
 * It uses the URL and publishable key from .env, reads the demo account, and books, cancels and
 * removes data only for a separate check account (check@ober.app), so the demo data stays as seeded.
 * The Jest tests use a stand-in that follows the same rules; this script is the proof that the
 * project itself enforces them.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env');

const DEMO = { email: 'ali@ober.app', password: 'ober123' };
const CHECK = { email: 'check@ober.app', password: process.env.SUPABASE_CHECK_PASSWORD ?? 'check-ober-123' };

const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

let failures = 0;
function check(name: string, passed: boolean, detail = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

async function signedIn(account: { email: string; password: string }, signUpIfMissing = false): Promise<SupabaseClient> {
  const db = client();
  let { error } = await db.auth.signInWithPassword(account);
  if (error?.code === 'invalid_credentials' && signUpIfMissing) {
    ({ error } = await db.auth.signUp({ ...account, options: { data: { full_name: 'Supabase Check', phone: '01000000000' } } }));
  }
  if (error) throw new Error(`Could not sign in ${account.email}: ${error.message}`);
  return db;
}

async function main() {
  console.log(`Supabase project ${new URL(url!).host}, ${new Date().toISOString()}\n`);

  // Signed out: the publishable key alone reads nothing.
  const visitor = client();
  for (const table of ['profiles', 'rides', 'saved_places']) {
    const { error } = await visitor.from(table).select('*');
    check(`a signed-out visitor cannot read ${table}`, error?.code === '42501', error?.message);
  }

  // The demo rider and the seeded data.
  const demo = await signedIn(DEMO);
  const demoId = (await demo.auth.getUser()).data.user!.id;
  const profile = await demo.from('profiles').select('*').single();
  check('the demo rider has a profile', profile.data?.full_name === 'Ali Zahi', profile.data?.email);
  const demoRides = await demo.from('rides').select('*').order('booked_at', { ascending: false });
  check('the demo rider sees the three seeded trips', demoRides.data?.length === 3, `${demoRides.data?.length} rows`);
  const demoPlaces = await demo.from('saved_places').select('*');
  check('the demo rider sees the two seeded places', demoPlaces.data?.length === 2, `${demoPlaces.data?.length} rows`);
  const wrongPassword = await client().auth.signInWithPassword({ email: DEMO.email, password: 'wrong-password' });
  check('a wrong password is refused', wrongPassword.error?.code === 'invalid_credentials', wrongPassword.error?.message);
  const duplicate = await client().auth.signUp({ email: 'ALI@ober.app', password: 'another1' });
  check('a second account with the same email is refused', duplicate.error?.code === 'user_already_exists', duplicate.error?.message);

  // The check account books, cancels and saves only its own data.
  const rider = await signedIn(CHECK, true);
  const riderId = (await rider.auth.getUser()).data.user!.id;
  const booked = await rider
    .from('rides')
    .insert({ pickup: 'Madinaty Gate 1', destination: 'Smart Village', car_type: 'OberX', price: 120, payment_method: 'Cash', scheduled_at: tomorrow })
    .select()
    .single();
  check('a rider books a ride at the OberX fare', booked.data?.status === 'Scheduled' && booked.data?.rider_id === riderId, booked.error?.message);
  const cheap = await rider
    .from('rides')
    .insert({ pickup: 'Madinaty Gate 1', destination: 'Smart Village', car_type: 'OberXL', price: 120, payment_method: 'Cash', scheduled_at: tomorrow });
  check('a ride whose fare does not match the option is refused', cheap.error?.code === '23514', cheap.error?.message);
  const forOther = await rider
    .from('rides')
    .insert({ rider_id: demoId, pickup: 'Madinaty Gate 1', destination: 'Smart Village', car_type: 'OberX', price: 120, payment_method: 'Cash', scheduled_at: tomorrow });
  check('a rider cannot book a ride for someone else', forOther.error !== null, forOther.error?.message);
  const repriced = await rider.from('rides').update({ price: 1 }).eq('id', booked.data!.id);
  check("a rider cannot change a ride's fare", repriced.error?.code === '42501', repriced.error?.message);
  const cancelled = await rider.from('rides').update({ status: 'Cancelled' }).eq('id', booked.data!.id).select('status');
  check('a rider cancels their own ride', cancelled.data?.[0]?.status === 'Cancelled', cancelled.error?.message);
  const deleted = await rider.from('rides').delete().eq('id', booked.data!.id);
  check('a ride cannot be deleted, so it stays in the history', deleted.error?.code === '42501', deleted.error?.message);

  // Riders are kept apart by row level security.
  const othersRides = await rider.from('rides').select('*').eq('rider_id', demoId);
  check("a rider sees none of another rider's rides", othersRides.data?.length === 0, `${othersRides.data?.length} rows`);
  const demoRide = demoRides.data![0];
  const cancelOther = await rider.from('rides').update({ status: 'Cancelled' }).eq('id', demoRide.id).select('id');
  check("a rider cannot cancel another rider's ride", cancelOther.data?.length === 0, `${cancelOther.data?.length} rows changed`);
  const removeOther = await rider.from('saved_places').delete().eq('id', demoPlaces.data![0].id).select('id');
  check("a rider cannot remove another rider's place", removeOther.data?.length === 0, `${removeOther.data?.length} rows removed`);
  const otherProfile = await rider.from('profiles').update({ full_name: 'Changed' }).eq('id', demoId).select('id');
  check("a rider cannot change another rider's profile", otherProfile.data?.length === 0, `${otherProfile.data?.length} rows changed`);
  const after = await demo.from('rides').select('status').eq('id', demoRide.id).single();
  check("the demo rider's ride is unchanged", after.data?.status === demoRide.status, after.data?.status);

  // Saved places.
  const place = await rider.from('saved_places').insert({ label: 'Gym', address: 'Golds Gym, Madinaty' }).select().single();
  check('a rider saves a place', place.data?.user_id === riderId, place.error?.message);
  const removed = await rider.from('saved_places').delete().eq('id', place.data!.id).select('id');
  check('a rider removes their own place', removed.data?.length === 1, removed.error?.message);

  await demo.auth.signOut({ scope: 'local' });
  await rider.auth.signOut({ scope: 'local' });
  console.log(`\n${failures === 0 ? 'All checks passed.' : `${failures} check(s) failed.`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
