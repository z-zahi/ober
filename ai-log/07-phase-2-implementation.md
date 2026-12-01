# 07 · Phase 2 implementation

**Date:** 1 December 2026 · **Tool:** Claude Code (Claude Fable 5.2)

> **Before submitting:** sections 1 and 2 and the verification list in section 3 record what happened in the session and were written by the AI at the end of it. The lines marked **Ours to write** are not filled in, because they must say what we changed and why we used the AI, in our own words.

## 1. The prompt

**Verbatim:**

```text
fetch https://mobdev.vercel.app/coursework/cw-02 and run phase 2 to completion, never add coauthored by in the commits or anything
```

- **Module/Feature:** the whole of Phase 2 as described on the coursework page: architecture in code, persistent storage, a Google API, a device feature, validation and error handling, unit tests and this log.
- **Constraints:**
  - The brief on the coursework page (seven tasks and the marking table).
  - No attribution lines in commits.
  - From the repository's `AGENTS.md`: read the Expo SDK 58 documentation before using an Expo API, install packages with `expo install`, run lint and typecheck before finishing.
- **Specifics:** none. The prompt did not say which storage, which Google API or which device feature to use, so the AI chose all three (section 2).

## 2. The output

### Choices the AI made

| Topic | What the AI chose | Reason the AI gave |
| --- | --- | --- |
| Storage | A local SQLite database with `expo-sqlite`, instead of the Supabase backend planned in Phase 1 | There was no Supabase project or key on the machine. The brief gives half marks for storage that is implemented but not running, and SQLite runs in Expo Go with no account. |
| Google API | Google Maps Platform: Geocoding API (position → pickup address), Maps Static API (map image on Trip Details), Maps URLs (open the route in Google Maps) | It fits a ride app and removes the Phase 1 limitation "there is no map or address search". Maps URLs need no key, so one part runs before a key exists. |
| Device features | Location (`expo-location`) on Home, and camera or photo library (`expo-image-picker`) for a profile photo on Edit Profile | Each member's screens then have storage, a Google API and a device feature: Home and the rides belong to Daniella, Trip Details and Edit Profile to Ali. |
| Validation | One message per wrong field, shown under the field with a red border, on Sign In, Sign Up, Home, Edit Profile and Saved Places | Phase 1 showed only the first problem of a form. |
| Errors | One `AppError` class with a code and a sentence for the rider; providers return a message instead of throwing; a Try Again screen when the database cannot open; an `ErrorBoundary` on the root layout | Storage and network calls can now fail, which could not happen with in-memory data. |
| Earlier review findings (entry 05) | `removePlace` now checks the owner in SQL; the fare comes from the ride option, not from the screen; the `ober://demo` link only works in development builds | These were reported in entry 05 and left for Phase 2. |
| Package versions | `expo install --fix` (Expo 58.0 → 58.1, React Native 0.88.0 → 0.88.1 and six patch updates) | `expo-doctor` reported two copies of `expo-file-system` after the new packages were added. |

### Files

| Layer | New or changed files |
| --- | --- |
| Data (`src/data/`, new) | `database.ts` (schema, migration, demo data), `users-repository.ts`, `rides-repository.ts`, `places-repository.ts`, `passwords.ts` |
| Services (`src/services/`, new) | `google-maps.ts`, `location.ts`, `profile-photo.ts` |
| Providers (`src/context/`) | New `database-context.tsx`; `auth-context.tsx`, `rides-context.tsx` and `places-context.tsx` rewritten to read and write the database |
| Model (`src/features/`, `src/lib/`) | `validation.ts` (per-field errors), new `bookings/trip.ts`, new `lib/errors.ts` and `lib/form-errors.ts`; `photo` added to `User`; `price` removed from `NewRide` |
| View (`src/app/`, `src/components/`) | All form screens, Home (location button), Trip Details (`RouteMap`), Edit Profile (photo), Trips (loading and retry); new `ErrorState`, `LoadingScreen`, `RouteMap`; `TextField` and `Avatar` extended |
| Tests | `__mocks__/expo-sqlite.ts`, `__mocks__/expo-crypto.ts`, `jest.setup.ts`; five new test files and the two existing provider and flow test files rewritten (73 → 161 tests) |
| Documents | `docs/testing/unit-test-report.md`, `docs/diagrams/*.puml` and PNGs, `docs/report/build-phase2-report.py` (builds the Phase 2 report from the Phase 1 one) and screenshots, `README.md`, `.env.example`, this entry |

### Code, one extract per task

**Persistent storage** (`src/data/rides-repository.ts`). Every statement uses `?` parameters; the status change names the rider, so one rider cannot cancel another's ride.

```ts
export async function updateRideStatus(db: Database, id: string, riderId: string, status: RideStatus): Promise<boolean> {
  const result = await db.runAsync('UPDATE rides SET status = ? WHERE id = ? AND rider_id = ?', status, id, riderId);
  return result.changes > 0;
}
```

**Architecture** (`src/context/rides-context.tsx`). The provider checks the rules, saves, and only then changes what the screens see.

```ts
try {
  await insertRide(db, ride);
} catch (error) {
  return { error: storageFailure(error) };
}
setLoaded((current) => ({ ...current, rides: [ride, ...current.rides] }));
return { ride };
```

**Google API** (`src/services/google-maps.ts`).

```ts
export async function reverseGeocode({ latitude, longitude }: Coordinates): Promise<string> {
  if (!hasMapsKey()) throw mapsError('maps/no-key');

  const url = `${GEOCODE_URL}?latlng=${latitude},${longitude}&language=en&key=${encodeURIComponent(apiKey())}`;
  const body = await getJson(url);

  if (body.status === 'REQUEST_DENIED') throw mapsError('maps/denied', body.error_message);
  if (body.status === 'ZERO_RESULTS') throw mapsError('maps/not-found');
  if (body.status !== 'OK') throw mapsError('maps/unavailable', body.status);

  const address = body.results?.[0]?.formatted_address;
  if (!address) throw mapsError('maps/not-found');
  return address;
}
```

**Device feature** (`src/services/location.ts`).

```ts
const permission = await Location.requestForegroundPermissionsAsync();
if (!permission.granted) {
  throw new AppError(
    'location/denied',
    'Ober needs the location permission to find your pickup. Allow it in Settings, or type the address.'
  );
}

const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
return { latitude: position.coords.latitude, longitude: position.coords.longitude };
```

**Validation and errors** (`src/features/bookings/trip.ts`, used by Home and again by the provider).

```ts
if (!to) errors.destination = 'Enter where you are going.';
else if (to.length < MIN_ADDRESS_LENGTH) errors.destination = 'Enter a fuller destination address.';
else if (from.toLowerCase() === to.toLowerCase()) {
  errors.destination = 'Pickup and destination cannot be the same place.';
}
```

## 3. Critical analysis and adaptation

**Changes — Ours to write.** We have not changed the AI's code yet. Decisions the AI took that we have to accept, change or reject:

- **SQLite instead of Supabase.** The Phase 1 report argued for cloud storage, so that trips survive a reinstall and show on a second phone. Local storage does neither. Either the report's storage section changes, or Supabase replaces the three repository files.
- **Passwords are hashed with one round of salted SHA-256**, because `expo-crypto` has no slow password hash. That is acceptable for accounts that never leave the phone, not for a server.
- **The Google Maps key is inside the app** (`EXPO_PUBLIC_…`), as every client-side Maps key is. It must be restricted to the Geocoding and Maps Static APIs in Google Cloud.
- **The split of features between the two of us** follows the Phase 1 screen ownership. The contribution table has to say who actually did what.
- **`expo install --fix` changed versions** that Phase 1 was tested with.

**Verification (done by the AI in the session)**

- `npm test`: 161 tests in 9 files pass. `tsc --noEmit` and `expo lint` are clean. `expo-doctor` passes 19 of 20 checks; the one left is the two lock files, which we keep on purpose (entry 06).
- **Tests written before the code.** For each new module the AI wrote the test file first and ran it to see it fail ("Cannot find module '../database'", "signUpErrors is not a function") before writing the module.
- **Deliberate breaks.** The AI broke one line of app code 30 times and ran the related tests. 29 breaks failed a test. The 30th did not, and showed a redundant check in `RidesProvider.addRide`; the AI simplified the code and the break then failed a test. The list is in `docs/testing/unit-test-report.md`.
- **On the iPhone 16 Pro simulator** (iOS 18.6, Expo Go 58.0.7): field messages on Sign In; the location permission and position; a booked ride on Trip Details; "Open Route in Google Maps" opening directions; "Choose Photo" setting the profile photo; and, after force-quitting the app, the session, the ride and the photo still there.
- **Mistakes the AI made and corrected on the way:**
  - The test database did not reset between tests. Jest loaded the `expo-sqlite` stand-in twice, so the reset emptied a different copy. The AI moved the open databases to `globalThis`.
  - The first provider version checked the ride option twice (found by the deliberate breaks, above).
  - A background command hung on a typing mistake and had to be stopped; no file was affected.
- **Not verified:**
  - The Geocoding API and the Maps Static API with a real key. There was no key on the machine. A request without a key to the real Geocoding endpoint returned `REQUEST_DENIED` in the shape the code handles, and the app showed "Address lookup is not set up in this build." on the simulator. **We must add a key to `.env` and try both features on a device.**
  - Android.
  - Taking a picture: the simulator's camera opens but cannot capture.

## 4. Rationale

**Ours to write.** The course asks why we used the AI for this work. Section 2 gives the AI's reasons for its technical choices; it does not give ours for handing it the task.
