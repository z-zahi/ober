# Unit test report · Phase 2

**Run on:** 5 December 2026 · macOS, Node 26.0.0 · Jest 30.5.2 with `jest-expo` 58 and `@testing-library/react-native` 14

**Result:** 9 test files, **179 tests, 179 passed, 0 failed**. The full output of the run is in [`test-run.txt`](test-run.txt). The rules of the real Supabase project were also checked live, from outside the app: **21 of 21 checks passed** ([`supabase-check.txt`](supabase-check.txt), section 5).

```bash
npm test              # short summary
npm run test:report   # every test by name, as saved in test-run.txt
bun run check:supabase  # the live checks against the Supabase project (needs .env)
```

## 1. How the tests are set up

The rules of the app are plain TypeScript functions in `src/features/`, the calls to Supabase are in `src/data/` and the calls to Google and to the device are in `src/services/`. Each of these can be tested without a phone.

| What a phone has | What the tests use instead | Why |
| --- | --- | --- |
| The Supabase project (Auth and Postgres) reached through `@supabase/supabase-js` | `__mocks__/@supabase/supabase-js.ts`, an in-memory Supabase with the demo account and its seed data | It keeps the project's rules: each rider reads and changes only their own rows, only the allowed columns can be written, the fare must match the ride option, an email cannot be used twice, a new email waits for its confirmation link. It answers with the same error codes as Supabase (`invalid_credentials`, `user_already_exists`, `42501`, `23514`). A test can make the next request fail as it does without a connection, and can "close the app" and open it again. |
| Google's servers | `fetch` replaced by a Jest function that returns a prepared answer | The tests do not need the internet or an API key, and can produce every failure Google can answer with. |
| GPS, camera, photo library | `jest.mock('expo-location')`, `jest.mock('expo-image-picker')`, `jest.mock('expo-file-system')` | A test decides whether the rider allows the permission and what the device returns. |
| The native Google map of `react-native-maps` | `__mocks__/react-native-maps.ts`, plain views that keep their props | Jest cannot draw a native map, but it can check which provider, area and markers the screen asks for. |
| Expo Go or a development build | `jest.replaceProperty(Constants, 'executionEnvironment', …)` | A test chooses where the app runs, because Expo Go on iOS cannot draw Google maps. |

`jest.setup.ts` puts the stand-in Supabase back to the demo data and removes the Google Maps key before every test, so no test depends on another. Because the stand-in only imitates Supabase, the same rules were also run against the real project (section 5).

## 2. The three unit tests

### UT-01 · Form validation: every wrong field of the sign-up form gets its own message

| | |
| --- | --- |
| **Unit under test** | `signUpErrors(input)` in `src/features/account/validation.ts` |
| **Test** | `field errors › reports every invalid sign-up field at once, each with its own message` in `src/features/account/__tests__/validation.test.ts` |
| **Requirement** | Form validation: the rider sees what is wrong with each field before an account is created. |
| **Input** | `{ fullName: '', email: 'ali@', phone: '123', password: '12' }` |
| **Expected output** | `{ fullName: 'Enter your full name.', email: 'Enter a valid email address.', phone: 'Enter a valid phone number, for example +20 1001234567.', password: 'Password must be at least 6 characters.' }` |
| **Actual output** | The same object. |
| **Result** | **Pass** |

Companion check in the same file: a valid form (`Ali Zahi`, `ali@ober.app`, `+20 1001234567`, `secret1`) returns `{}`, so the test cannot pass by always returning errors.

### UT-02 · Persistent storage: a booking is saved in Supabase and read back by a new connection

| | |
| --- | --- |
| **Unit under test** | `insertRide(db, ride)` and `listRides(db, riderId)` in `src/data/rides-repository.ts` |
| **Test** | `rides › books a ride and gets back the id, booking time and status the server gave it` in `src/data/__tests__/supabase-repositories.test.ts` |
| **Requirement** | Persistent storage: a scheduled ride is saved in the rider's account and is still there when the app is opened again. |
| **Steps** | 1. Sign in as the demo rider. 2. Insert a ride: OberXL, Madinaty Gate 1 → Smart Village, EGP 200, Card, tomorrow. 3. Open a new connection, as a restarted app does. 4. List the demo rider's rides. |
| **Expected output** | The saved ride has every field that was sent, the demo rider as its rider, status `Scheduled`, a UUID made by the server and a booking time within five seconds of now; the first ride in the new connection's list is equal to it in every field. |
| **Actual output** | As expected. |
| **Result** | **Pass** |

Companion checks in the same file: a ride whose fare does not match its option is refused with Postgres error `23514`; a rider sees, cancels and removes only their own rides and places; someone who is not signed in sees nothing. The same rules were checked on the real project with `bun run check:supabase` (section 5).

### UT-03 · Google API: coordinates become an address, and failures become a message for the rider

| | |
| --- | --- |
| **Unit under test** | `reverseGeocode(coordinates)` in `src/services/google-maps.ts` (Google Geocoding API) |
| **Test** | `reverseGeocode › returns the first address Google gives` in `src/services/__tests__/google-maps.test.ts` |
| **Requirement** | Google API: "Use my current location" fills the pickup with a street address. |
| **Input** | `{ latitude: 30.0444, longitude: 31.2357 }`, API key `test-key`, and Google answering `{ status: 'OK', results: [{ formatted_address: 'Tahrir Square, Cairo, Egypt' }, { formatted_address: 'Cairo, Egypt' }] }` |
| **Expected output** | `'Tahrir Square, Cairo, Egypt'` |
| **Actual output** | `'Tahrir Square, Cairo, Egypt'` |
| **Result** | **Pass** |

Companion checks in the same file: the request goes to `https://maps.googleapis.com/maps/api/geocode/json` with `latlng=30.0444,31.2357` and the key; no request is made without a key; `ZERO_RESULTS`, `REQUEST_DENIED`, `OVER_QUERY_LIMIT`, an HTTP 503, no connection and a request longer than ten seconds each end in an `AppError` with a code such as `maps/network` and a sentence written for the rider.

## 3. All test files

| File | Tests | What they check |
| --- | --- | --- |
| `src/features/account/__tests__/validation.test.ts` | 23 | Profile, sign-up, sign-in and saved-place rules, as one message and per field |
| `src/features/bookings/__tests__/trip.test.ts` | 5 | Pickup and destination: missing, too short, the same place twice |
| `src/features/bookings/__tests__/schedule.test.ts` | 18 | Past and future times, the 30-day limit, cancelling, upcoming and previous trips, cheapest option |
| `src/data/__tests__/supabase-repositories.test.ts` | 19 | Sign in, sign up and the profile made at sign-up, the password never in the riders' tables, profile changes, an email change that waits for its link, the session after a restart, rides and saved places, the fare check, one rider never reaching another's rows, no connection |
| `src/services/__tests__/google-maps.test.ts` | 27 | Geocoding both ways (position → address, address → position) and every failure, Google's refusal reason written to the log, when the interactive Google map can be shown, the map area around both markers, the Static Maps image URL, the Maps URLs directions link |
| `src/services/__tests__/location.test.ts` | 4 | Position returned, permission refused, location switched off, GPS failure |
| `src/services/__tests__/profile-photo.test.ts` | 9 | Photo copied to the documents folder, picker cancelled, camera refused or missing, copy failure, old photo deleted |
| `src/context/__tests__/providers.test.tsx` | 44 | Sign in, sign up, profile (including a new email waiting for its link), booking, cancelling and places through the providers; one rider never sees another's data; everything survives a restart; nothing is shown that Supabase could not save |
| `src/__tests__/booking-flow.test.tsx` | 30 | The real screens through Expo Router: field messages, the booking journey, restart, a build without the Supabase address, a session that cannot be checked, the note on Profile after an email change, location and Google on Home, Google Maps on a trip (interactive map with markers A and B, map image in Expo Go or when Google cannot place the addresses), the profile photo |
| **Total** | **179** | |

## 4. Do the tests notice a mistake?

A test that passes proves little if it would also pass with the code broken. Before the move to Supabase (5 December 2026, when the data was still in SQLite on the phone), one line of app code was broken on purpose, 30 times, and the related tests were run each time. Each file was restored afterwards. The storage examples below (session, salted hash) were about the SQLite version and that code no longer exists; the other parts of the app are unchanged.

- **29 breaks made a test fail straight away.** Examples: cancelling a ride without checking its owner, not saving the session, hashing the password without the salt, listing a ride whose save failed, calling Google without a key, swapping latitude and longitude, reading the position without permission, leaving the photo in the temporary folder, allowing the same pickup and destination, hiding the field messages on Sign In, not reporting a failed booking, not opening Google Maps from the button.
- **1 break was not noticed** at first: removing the "ride option exists" check in `RidesProvider.addRide`. The reason was a second, redundant check two lines below it. The code was simplified to one check, and with that check removed the test `refuses a ride option that does not exist and books nothing` fails.

## 5. Checks against the real Supabase project

`scripts/check-supabase.ts` signs in to the real project with the publishable key from `.env`, like the app does, and tries what a rider should and should not be able to do. It reads the demo account and books, cancels and removes only data of a separate check account, so the demo data stays as seeded. Run on 5 December 2026; the full output is in [`supabase-check.txt`](supabase-check.txt).

| Area | Checks | Result |
| --- | --- | --- |
| Signed out, only the publishable key | Reading `profiles`, `rides` or `saved_places` is refused (`permission denied`) | 3 of 3 passed |
| Demo account and seed | The profile, the three seeded trips and the two places are there; a wrong password and a second account with the same email are refused | 5 of 5 passed |
| Booking and cancelling | A ride at the OberX fare is saved as `Scheduled` for the signed-in rider; a ride at the wrong fare is refused by the check constraint; a ride for someone else, a changed fare and deleting a ride are refused; cancelling one's own ride works | 6 of 6 passed |
| Riders kept apart | The check account sees none of the demo rider's rides and cannot cancel them, remove the demo places or change the demo profile; the demo ride is unchanged afterwards | 5 of 5 passed |
| Saved places | Saving and removing one's own place | 2 of 2 passed |

Also checked by hand on the real project: an email another account uses is refused (`email_exists`), and a new email stays pending until the link Supabase sends is opened, while the rider keeps the old one. This is why the app shows a note on Profile instead of the new address.

## 6. Checks on a device

Jest does not draw the app, so the same features were also tried on the iPhone 16 Pro simulator (iOS 18.6, Expo Go 58.0.7) on 1 December 2026. The Google rows were tried again on 5 December 2026 with the team's key in `.env`, in Expo Go and in a development build (`npx expo run:ios`).

| Check | Result |
| --- | --- |
| The app opens, creates the database and shows Sign In | Worked |
| Sign In with empty fields marks both fields in red | Worked |
| "Use my current location" asks for the location permission and reads the position (simulated at 30.1178, 31.6062) | Worked |
| The position is turned into an address by the Geocoding API | Worked on 5 December, after billing was linked to the key's Google Cloud project: the pickup became "Building C, El Shorouk, Cairo Governorate". Before that, Google answered `REQUEST_DENIED` ("You must enable Billing on the Google Cloud Project") and the app showed "Google Maps did not accept the request. Please type the address instead." |
| A ride is booked and shown on Trip Details | Worked |
| "Open Route in Google Maps" opens driving directions from Madinaty to the BUE | Worked (opened in Safari, the simulator has no Google Maps app) |
| Interactive Google map on Trip Details (development build, Maps SDK for iOS) | Worked on 5 December: Google map tiles with marker A on Madinaty Gate 1 and marker B on The British University in Egypt, both placed by the Geocoding API |
| The map image (Maps Static API), shown in Expo Go on iPhone | Google returned the image with both markers for the same trip. Before billing was linked it answered HTTP 403, and the app left the image out and logged that it did not load |
| "Take Photo" asks for the camera permission and opens the camera | Worked; the simulator's camera cannot take a picture, so no photo was saved this way |
| "Choose Photo" opens the library, and the chosen photo becomes the profile photo | Worked |
| After force-quitting and reopening the app: still signed in, the booked ride is in My Trips, the photo is on Profile | Worked |
| With Supabase (development build, 5 December): the demo rider signs in and sees the seeded trips | Worked |
| A ride booked in the app appears in the `rides` table as `Scheduled`, EGP 120; its booking reference on Trip Details is the Supabase id | Worked |
| Cancelling it in the app changes its status in the table to `Cancelled` | Worked |
| After force-quitting and reopening: still signed in, the saved places load from Supabase | Worked |

## 7. Limits

- Google places markers from the address text. A vague address such as "Smart Village" on its own gets no result, and the trip then shows the map image instead of the interactive map.
- The interactive map was run on the iOS simulator only; Android and a physical iPhone were not tried.
- Nothing was run on Android.
- The native date picker is replaced by an empty component in the screen tests, so choosing a date and time on a device is not covered by Jest.
- Styling and layout are not checked by any test.
- The Jest tests use a stand-in for Supabase. It keeps the same rules, but only the live checks in section 5 run against the real project, and those need the internet and the `.env` values.
- Opening the email confirmation link was not tried, because Supabase's built-in email sender only delivers to the project team's addresses.
