# Ober

Ride scheduling for riders: enter a pickup and destination, pick a date and time, choose an affordable ride, and keep track of upcoming and previous trips.

Built with Expo SDK 58 (React Native 0.88), Expo Router and NativeWind. The look comes from the team repo [daniellaamgad/ober-app](https://github.com/daniellaamgad/ober-app): black on white, grey labels, cards with light borders. University project by a two-member team; this is the Phase 2 version, with data saved on the phone, Google Maps and two device features.

## Run it

```bash
npm install
cp .env.example .env    # then put your Google Maps key in .env (see "Google Maps key" below)
npx expo start
```

The team uses bun locally (`bun install`, `bunx expo start`). Both lock files are committed: `bun.lock` for bun and `package-lock.json` for npm. Because of that, `expo-doctor` reports "Multiple lock files detected"; this is expected.

Scan the QR code with Expo Go (SDK 58), or press `i` / `a` for a simulator. No development build is needed: SQLite, location, the image picker and the file system are all part of Expo Go.

The first launch creates the database with one demo account:

| Account | Password | Data |
| --- | --- | --- |
| `ali@ober.app` | `ober123` | Two saved places, two completed trips and one cancelled trip |

New accounts made on Sign Up start empty. Everything is saved on the phone and is still there after the app is closed; deleting the app (or the Expo Go data) starts again from the demo account.

### Google Maps key

Two features call Google with an API key, read from `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` in `.env`:

| Feature | Google API | Where |
| --- | --- | --- |
| "Use my current location" turns the phone's position into the pickup address | Geocoding API | Home |
| Map image with the pickup (A) and the destination (B) | Maps Static API | Trip Details |
| "Open Route in Google Maps" | Maps URLs, **no key needed** | Trip Details |

To get a key: Google Cloud Console → create a project → **link a billing account to the project** → APIs & Services → enable **Geocoding API** and **Maps Static API** → Credentials → Create API key → restrict the key to those two APIs. Put it in `.env` (never in `.env.example`, which is committed), then restart `expo start` so the new value is picked up.

Google refuses a key whose project has no billing account, even though this app stays inside the free monthly usage. If a feature does not work with a key in place, the reason is in the `expo start` log:

| Log line | What to do in Google Cloud Console |
| --- | --- |
| `Google Maps refused the request: You must enable Billing on the Google Cloud Project` | Billing → link a billing account to the key's project |
| `Google Maps refused the request: This API project is not authorized to use this API` | APIs & Services → Library → enable Geocoding API |
| `the Google map image did not load` | APIs & Services → Library → enable Maps Static API (and billing, as above) |

To test a key without the app:

```bash
curl "https://maps.googleapis.com/maps/api/geocode/json?latlng=30.1178,31.6062&key=YOUR_KEY"
```

`"status": "OK"` means the pickup lookup will work.

`.env` is ignored by git. A key that starts with `EXPO_PUBLIC_` is built into the app, like every client-side Maps key, so the restriction is what protects it.

Without a key the app still runs: the location button explains that address lookup is not set up, Trip Details leaves the map image out, and the Google Maps button works.

### Demo shortcut (development only)

`ober://demo?to=/trips` signs in the demo account and opens the given route. Add `book=1` to schedule a sample ride first; `{id}` in `to` becomes its id, for example `ober://demo?book=1&to=/trip/{id}`. With Expo Go the links are `exp://<host>:8081/--/demo?...`. A release build ignores the link, because it signs in without a password.

## Screens

| ID | Screen | Route | Member | Phase 2 additions |
| --- | --- | --- | --- | --- |
| S1 | Home | `(tabs)/index` | Daniella | Field messages; "Use my current location" (device location + Geocoding API) |
| S2 | Choose Ride | `ride/confirm` | Daniella | Booking saved in SQLite; message when it cannot be saved |
| S3 | My Trips | `(tabs)/trips` | Daniella | Trips read from SQLite; loading and Try Again states |
| S4 | Profile | `(tabs)/profile` | Daniella | Profile photo |
| S5 | Ride Scheduled | `ride/booked/[id]` | Ali | – |
| S6 | Trip Details | `trip/[id]` | Ali | Map image (Maps Static API); Open Route in Google Maps (Maps URLs) |
| S7 | Edit Profile | `edit-profile` | Ali | Field messages; Take Photo and Choose Photo (camera, photo library, file storage) |
| S8 | Saved Places | `places` | Ali | Field messages; places saved in SQLite |
| S9 | Payment Method | `payment` | Ali | Choice saved in SQLite |

Sign In and Sign Up live under `(auth)/` and are not counted. Both mark every invalid field, and the rider stays signed in after closing the app.

## Project layout

The app uses the Provider pattern (React Context): providers own the data and the actions that change it, and screens use them through hooks. In Phase 2 the providers read and write a SQLite database through small repository files, and screens reach Google and the device through services.

| Folder | Role | What lives there |
| --- | --- | --- |
| `src/app/` | View | Expo Router screens; every file is a route |
| `src/components/` | View | Shared NativeWind components (Button, TextField, OptionCard, TripCard, RouteMap, ErrorState, …) |
| `src/context/` | Provider | `DatabaseProvider`, `AuthProvider`, `RidesProvider`, `PlacesProvider` and their `useAuth`, `useRides`, `usePlaces` hooks |
| `src/features/` | Model | Types, ride options, payment methods, schedule, trip and form validation (unit-tested), demo data |
| `src/data/` | Data | `database.ts` (tables and migration) and one repository per table group: users and session, rides, saved places; password hashing |
| `src/services/` | Services | `google-maps.ts` (Geocoding, Static Maps, Maps URLs), `location.ts` (GPS), `profile-photo.ts` (camera, library, files) |
| `src/lib/` | Helpers | Price, date and id formatting; `AppError` and form-error helpers |
| `__mocks__/`, `jest.setup.ts` | Tests | Stand-ins that run the real SQL on Node's SQLite and real hashes on Node's crypto |
| `docs/diagrams/` | Report | PlantUML sources and rendered PNGs (use case, activity, architecture, data model) |
| `docs/testing/` | Report | Unit test report and the saved test run |
| `docs/report/` | Report | The Phase 2 report, its build script and screenshots |
| `ai-log/` | Report | Each AI interaction in the course's format: verbatim prompt, output, changes and verification, rationale |

### Storage

`ober.db` is a SQLite file in the app's own storage with four tables: `users` (profile, payment method, photo file name, salted password hash), `rides`, `saved_places` and `session` (who is signed in). `src/data/database.ts` creates them inside one transaction the first time the app opens and records the schema version in `PRAGMA user_version`. Profile photos are files in the documents folder; the database keeps only the file name.

### Validation and errors

- Every form has an `…Errors` function in `src/features/` that returns one message per wrong field. Screens show the message under the field; providers run the same rules again before saving.
- Services throw `AppError`, which carries a code (`maps/network`, `location/denied`, `photo/unavailable`, …) and a sentence for the rider. Screens show that sentence; anything unexpected becomes "Something went wrong. Please try again." and is logged.
- Provider actions never throw. They resolve to an error message or `null`, and only change what is on screen after the database has saved the change.
- If the database cannot be opened the app shows a Try Again screen; a crash while drawing a screen is caught by the `ErrorBoundary` in `src/app/_layout.tsx`.

## Checks

```bash
bun run test          # Jest: rules, storage, services, providers, and flows through the real screens
bun run test:report   # the same run with every test listed by name
bun run typecheck     # tsc --noEmit
bun run lint          # expo lint
```

With npm, the same scripts run as `npm run test`, `npm run typecheck` and `npm run lint`. The three unit tests written up for the report, and the results of the whole suite, are in [`docs/testing/unit-test-report.md`](docs/testing/unit-test-report.md).

## Report

`docs/report/Phase 2 - Ober App.docx` is built from the Phase 1 report (`docs/report/Phase 1 - Ober App.docx`): the script amends the sections that changed, swaps in the current diagrams and screenshots, and appends the Phase 2 sections and the AI log from `ai-log/`. It refuses to overwrite an existing report, because the report is then edited by hand in Word; `--force` rebuilds it and discards those edits:

```bash
bun run report -- --force
```

The notes highlighted in yellow in the report are for the team to fill in before submitting. The two `.docx` files are not committed.

Re-render a diagram after editing its `.puml` file:

```bash
plantuml -tpng docs/diagrams/use-case.puml
```

## Known limitations

- Data is saved on one phone only. There is no cloud backup or sync; the Supabase backend planned in Phase 1 was not built.
- Passwords are stored as a salted SHA-256 hash. That suits accounts that never leave the phone; a server would use a slow password hash such as bcrypt.
- The Geocoding and Static Maps features need a Google Maps key in `.env` and an internet connection.
- Fares are fixed per ride option (EGP 120 and EGP 200) and do not depend on the distance.
- Addresses are free text. Google places the map markers from that text, so a vague address gives a vague marker.
- Rides never move to Completed on their own; only the demo history shows completed trips.
- The app was run on the iOS simulator. Android has not been tried.
