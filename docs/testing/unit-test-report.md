# Unit test report · Phase 2

**Run on:** 5 December 2026 · macOS, Node 26.0.0 · Jest 30.5.2 with `jest-expo` 58 and `@testing-library/react-native` 14

**Result:** 9 test files, **177 tests, 177 passed, 0 failed**. The full output of the run is in [`test-run.txt`](test-run.txt).

```bash
npm test              # short summary
npm run test:report   # every test by name, as saved in test-run.txt
```

## 1. How the tests are set up

The rules of the app are plain TypeScript functions in `src/features/`, the database calls are in `src/data/` and the calls to Google and to the device are in `src/services/`. Each of these can be tested without a phone.

| What a phone has | What the tests use instead | Why |
| --- | --- | --- |
| The SQLite database of `expo-sqlite` | `__mocks__/expo-sqlite.ts`, which runs the same SQL on Node's built-in SQLite, in memory | The repositories' real SQL statements, constraints and foreign keys are executed, not imitated. A test can "close the app" and open it again to check that the data is still there. |
| `expo-crypto` | `__mocks__/expo-crypto.ts`, backed by Node's `crypto` | Password hashes and salts are real SHA-256 values. |
| Google's servers | `fetch` replaced by a Jest function that returns a prepared answer | The tests do not need the internet or an API key, and can produce every failure Google can answer with. |
| GPS, camera, photo library | `jest.mock('expo-location')`, `jest.mock('expo-image-picker')`, `jest.mock('expo-file-system')` | A test decides whether the rider allows the permission and what the device returns. |
| The native Google map of `react-native-maps` | `__mocks__/react-native-maps.ts`, plain views that keep their props | Jest cannot draw a native map, but it can check which provider, area and markers the screen asks for. |
| Expo Go or a development build | `jest.replaceProperty(Constants, 'executionEnvironment', …)` | A test chooses where the app runs, because Expo Go on iOS cannot draw Google maps. |

`jest.setup.ts` empties the database and removes the Google Maps key before every test, so no test depends on another.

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

### UT-02 · Persistent storage: a booking is still there after the app restarts

| | |
| --- | --- |
| **Unit under test** | `insertRide(db, ride)` and `listRides(db, riderId)` in `src/data/rides-repository.ts`, with the schema from `src/data/database.ts` |
| **Test** | `rides › keeps a booking after the app restarts` in `src/data/__tests__/database.test.ts` |
| **Requirement** | Persistent storage: a scheduled ride is saved on the device. |
| **Steps** | 1. Open the database (creates the tables and the demo rider `u1`). 2. Insert ride `r9`: OberXL, Madinaty Gate 1 → Smart Village, EGP 200, Card, Scheduled. 3. Open the database again, as a restarted app does. 4. List the rides of rider `u1`. |
| **Expected output** | The list contains a ride equal to `r9` in every field (id, rider, pickup, destination, car type, price, payment method, both times, status). |
| **Actual output** | The list contains the identical ride. |
| **Result** | **Pass** |

Companion checks in the same file: the ride is listed for its own rider only, cancelling changes the status only for the rider who owns it, and a ride for a rider who does not exist is refused by the foreign key.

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
| `src/data/__tests__/database.test.ts` | 20 | Tables and demo data, hashed passwords, accounts, the saved session, rides and saved places, each across a restart |
| `src/services/__tests__/google-maps.test.ts` | 27 | Geocoding both ways (position → address, address → position) and every failure, Google's refusal reason written to the log, when the interactive Google map can be shown, the map area around both markers, the Static Maps image URL, the Maps URLs directions link |
| `src/services/__tests__/location.test.ts` | 4 | Position returned, permission refused, location switched off, GPS failure |
| `src/services/__tests__/profile-photo.test.ts` | 9 | Photo copied to the documents folder, picker cancelled, camera refused or missing, copy failure, old photo deleted |
| `src/context/__tests__/providers.test.tsx` | 43 | Sign in, sign up, profile, booking, cancelling and places through the providers; one rider never sees another's data; everything survives a restart; nothing is shown that could not be saved |
| `src/__tests__/booking-flow.test.tsx` | 28 | The real screens through Expo Router: field messages, the booking journey, restart, storage that cannot open, location and Google on Home, Google Maps on a trip (interactive map with markers A and B, map image in Expo Go or when Google cannot place the addresses), the profile photo |
| **Total** | **177** | |

## 4. Do the tests notice a mistake?

A test that passes proves little if it would also pass with the code broken. After the run above, one line of app code was broken on purpose, 30 times, and the related tests were run each time. Each file was restored afterwards.

- **29 breaks made a test fail straight away.** Examples: cancelling a ride without checking its owner, not saving the session, hashing the password without the salt, listing a ride whose save failed, calling Google without a key, swapping latitude and longitude, reading the position without permission, leaving the photo in the temporary folder, allowing the same pickup and destination, hiding the field messages on Sign In, not reporting a failed booking, not opening Google Maps from the button.
- **1 break was not noticed** at first: removing the "ride option exists" check in `RidesProvider.addRide`. The reason was a second, redundant check two lines below it. The code was simplified to one check, and with that check removed the test `refuses a ride option that does not exist and books nothing` fails.

## 5. Checks on a device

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

## 6. Limits

- Google places markers from the address text. A vague address such as "Smart Village" on its own gets no result, and the trip then shows the map image instead of the interactive map.
- The interactive map was run on the iOS simulator only; Android and a physical iPhone were not tried.
- Nothing was run on Android.
- The native date picker is replaced by an empty component in the screen tests, so choosing a date and time on a device is not covered by Jest.
- Styling and layout are not checked by any test.
