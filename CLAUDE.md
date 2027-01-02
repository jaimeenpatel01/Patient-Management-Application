# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. User-facing setup docs are in `README.md`.

## Commands

```bash
npx expo start          # Dev server (press a for Android, or scan the QR code)
npm run android         # Build + run native dev client on Android (needed for Google Sign-In)
npm run ios             # Build + run native dev client on iOS
npm run lint            # ESLint (eslint-config-expo flat config; ignores dist/ and admin/)
npm test                # Jest unit tests
npm run test:coverage   # Tests with coverage report
npx tsc --noEmit        # Typecheck. Errors under supabase/functions/ are expected (Deno code), ignore them.
eas build --platform android --profile preview      # Internal APK
eas build --platform android --profile production   # Play Store AAB
eas build --platform android --profile production --local --non-interactive  # .aab built on this machine (~20 min; writes build-<timestamp>.aab to the repo root, git-ignored)

npm run ota:production -- -m "…"   # Over-the-air JS update to installs on the CURRENT app.json version
npm run ota:list                   # What is published, per branch
npm run ota:rollback               # Republish the update before the latest
```

**Never start a build without asking about the version first — see below.**

**A JS-only fix may not need a build at all — see OTA updates below.** Those
ship without touching `app.json`'s `version`, and bumping it would stop the
update reaching anyone.

Before finishing a change, run `npm test`, `npm run lint` and `npx tsc --noEmit`.

### Releasing a new version

> **Always ask before building an APK or AAB.** Before running any `eas build`
> command — preview APK, production AAB, local or on EAS — stop and ask whether
> to bump the version. Show the current `expo.version` from `app.json` and offer
> the obvious next patch, e.g. *"app.json is on 2.5.1. Bump to 2.5.2, or build
> as-is?"* Don't assume, and don't start the build first and mention it after.
> Forgetting the bump is easy and only shows up once the artifact is uploaded
> and Play Console rejects it, or worse, accepts a build the update prompt
> can't tell apart from the last one. Building the same version deliberately is
> fine — rebuilding an artifact, testing locally — but it should be a stated
> choice, not an oversight.
>
> **When a build finishes, hand over the Play Console text with it.** Give the
> release name and the "What's new" notes ready to paste, without being asked.
> Write them for physiotherapists using the app — what changed for them — not
> as a developer changelog: no file names, migrations or internals. Play
> Console caps release notes at 500 characters per language; the app is
> English-only, so `en-US` is the only listing that needs them.


1. Bump `expo.version` in `app.json` (e.g. `2.4.1` → `2.5.0`) and update `APP_VERSION` in `src/constants/options.ts` to match (it's hard-coded and shown on the About screen). Commit both. Every release needs a higher version than the last one shipped, or the update prompt can't tell builds apart. `eas.json` uses `appVersionSource: "remote"` + `autoIncrement`, so EAS bumps the Android `versionCode` itself; it does not bump `version`. `package.json`'s `version` is unused; ignore it.
2. Build the `.aab` (command above) and upload it in Play Console (internal testing or production) with release notes.
3. Once the release is live on Play Store, optionally prompt users on older builds from the admin portal's App update tab (`npm run admin:prod`):
   - **Soft:** set the minimum version to the new version. Users get a dismissible prompt that returns on every launch.
   - **Hard:** only for breaking changes. It blocks the app until they update, so never use it before the version is installable.
   - Routine releases need no change there.

CI: pushing a `v*` tag runs `.github/workflows/release.yml`, which builds the `preview` APK on EAS and attaches it to a GitHub Release (needs the `EXPO_TOKEN` secret). `.github/workflows/ota-update.yml` publishes an over-the-air update and is manual-dispatch only, for the reason given below.

### OTA updates (EAS Update)

**Two ways to ship, and they are not interchangeable.**

| | Over-the-air update | Play Store release |
|---|---|---|
| Changes | JavaScript and the assets bundled with it | anything, including native code |
| Ships with | `npm run ota:production -- -m "…"` | `eas build` + Play Console |
| Reaches users | within `UPDATE_CHECK_THROTTLE_MS` (30 min), applied on restart | when they update from Play Store |
| `app.json` `version` | **must not change** | **must** be bumped |
| Announced by | nothing — it is silent | the `min_app_version` prompt in the admin portal |

`runtimeVersion` is `{ "policy": "appVersion" }`, so the runtime version *is*
`app.json`'s `version`. An update published while that says `2.5.2` is offered
to installs of 2.5.2 and to nothing else. That is the safety net, and it is
also the rule that catches people out: **bump the version and the update
reaches nobody**, because no installed build is on the new runtime version any
more. A JS-only fix keeps the version exactly where it is.

What cannot go out over the air, because it is native: a new Expo module or any
other dependency with native code, anything in `app.json` outside the JS bundle
(permissions, the icon, the splash colour, `orientation`, a plugin's config),
`patches/`, `plugins/`, and the `EXPO_PUBLIC_*` values, which are inlined at
build time. Changing one of those and publishing an update produces a bundle
that expects native code the installed app does not have. Build and release
instead.

**OTA reaches a build only if `expo-updates` was compiled into it.** 2.5.2 is
committed but not yet built or shipped, so the 2.5.2 artifact made from this
commit is the first one that can receive updates — no extra version bump is
needed to get there. Every build already in the wild is deaf to `eas update`
for good; those users have to install from Play Store.
Until 2.5.2 is live, `eas update --channel production` publishes into a channel
nobody is listening on.

Commands:

```bash
npm run ota:production -- -m "Fix the payments date filter"   # publish to the production channel
npm run ota:preview -- -m "…"                                 # publish to internal APK testers
npm run ota:list                                              # what is published, per branch
npm run ota:rollback                                          # republish the update before the latest
```

`.github/workflows/ota-update.yml` does the same from Actions → **Publish OTA
update** (manual dispatch — an OTA update has no version bump and therefore no
tag to fire on). It runs `npm test` and the typecheck first, which is the point
of using it: a bad bundle published here reaches every install of the current
version within half an hour.

**Both platforms, one update.** Nothing in the `updates` block or
`runtimeVersion` is platform-specific — prebuild turns the same values into
`Expo.plist`'s `EXUpdatesURL` / `EXUpdatesRuntimeVersion` /
`EXUpdatesCheckOnLaunch` / `EXUpdatesLaunchWaitMs` on iOS and into
`AndroidManifest.xml` meta-data on Android. `eas update` defaults to
`--platform all`, so one publish serves both. They share a runtime-version lane
too, because `app.json` sets no `ios.version` override; adding one would split
the lanes and mean two separate updates.

Apple permits this: guideline 3.3.2 allows downloading interpreted code that
does not change the app's primary purpose, which is exactly what a JS bundle
is. Two things follow once iOS actually ships:
- **Don't publish to `production` while a build of the same version is in App
  Review.** The reviewer's device is on that channel and will pull the update,
  so they would not be reviewing the binary that was submitted.
- TestFlight builds made with the `production` profile are on the `production`
  channel and receive production updates like any other install.

Channels are set per build profile in `eas.json` (`development`, `preview`,
`production`) and a build is pinned to its channel at build time. A channel
comes into existence with the first build that names it, so the first
`eas update --channel production` has to come *after* a production build has
run — before that the channel does not exist and the command fails. (Publish
with `--branch <name>` if you ever need to create one ahead of a build.)

Publishing rules:
- **Test the bundle before publishing it.** `npm test`, `npm run lint` and
  `npx tsc --noEmit`, same as any change — but the consequence is different.
  A broken commit on `main` waits for the next release; a broken update is
  live. `npm run ota:rollback` is the way back, and it still takes a restart
  on each device to land.
- **Roll out a risky change with `--rollout-percentage`.** `eas update
  --channel production --rollout-percentage 10` reaches a tenth of installs.
- Publish from a clean tree on the commit you mean to ship. The bundle comes
  from the working directory, not from git.

In the app:
- `src/lib/otaUpdates.ts` — the state machine and the throttle, pure and
  unit-tested. `src/hooks/useOtaUpdate.ts` is the part that touches
  `expo-updates`; `src/components/ui/UpdateReadyBanner.tsx` is the prompt.
- The app never blocks on an update. `app.json` sets
  `fallbackToCacheTimeout: 0` and `checkAutomatically: "ON_ERROR_RECOVERY"`, so
  the native layer launches on the bundle already on disk and only checks by
  itself while recovering from a crash on launch — that is the automatic
  rollback to the embedded bundle if a published update cannot boot. Everything
  else is the hook: check on launch and on foreground, download in the
  background, then *ask*. A doctor mid-consultation is never reloaded out from
  under; dismissing keeps the bundle and applies it on the next cold start.
- A check that never reached the server does **not** burn the throttle window,
  because `networkState` reports online until NetInfo says otherwise and the
  launch check of an app opened with no signal therefore always fails. A failed
  *download* does burn it — the server answered, so retrying the whole bundle
  every foreground would be expensive.
- **The About screen shows `2.5.2 · update a1b2c3d` once an update is
  applied** (`getVersionLabel()` in `src/lib/buildInfo.ts`). It has to: two
  phones both reporting 2.5.2 can be running different JavaScript, and the
  update id is the only way to tell which during a support call.
- `APP_VERSION` in `src/constants/options.ts` still mirrors `app.json`'s
  `version` and is still bumped only for a store release.

**The `min_app_version` prompt is untouched and still means "install a new
build".** Don't reach for it to announce an OTA update — the doctor has
nothing to go and install, and the prompt links to the Play Store listing.
`UpdateRequiredModal` and `UpdateReadyBanner` are suppressed against each other
in `ThemedRoot` so only one update message is ever on screen.

### iOS

Android is still the shipped platform; iOS is set up but not released. The App Store Connect record exists under bundle ID `com.drketuphysio.doctor`, which matches the Android package.

```bash
eas build --platform ios --profile preview      # simulator .app, no Apple signing needed
eas build --platform ios --profile production   # signed .ipa for TestFlight / App Store
eas submit --platform ios --latest
```

**Xcode 27 removed `Simulator.app`, and SDK 54's CLI can't cope on its own.** Apple replaced it with Device Hub (`Xcode.app/Contents/Applications/DeviceHub.app`, bundle id `com.apple.dt.Devices`). Expo only learned about Device Hub in SDK 56, so on 54 `expo start`/`run:ios` died with *"Can't determine id of Simulator app"* — it probes `id of app "Simulator"` and `$(xcode-select -p)/Applications/Simulator.app`, and neither exists any more. `patches/expo++@expo+cli+54.0.28.patch` (applied by `patch-package` from the `postinstall` script) teaches the bundled CLI to resolve Device Hub instead. There are **two** call sites, and fixing only the first gets you a crash a second later: `ensureSimulatorAppRunning.js` raises a device with `open -a DeviceHub "devices://device/open?id=<udid>"` (it fires every time, with no early return, because the deep link is also what *switches* Device Hub between devices), and `AppleDeviceManager.activateWindowAsync` then focuses it with `tell application id "com.apple.dt.Devices"` instead of `tell application "Simulator"`, which now throws `-1728`. The patch is a no-op on Xcode 26 and older — the resolver returns null there and the original Simulator.app path runs unchanged — so **delete it when this project moves to SDK 56+**, which fixes this upstream. Nothing about the Mac needs repairing: `xcrun simctl` boots and installs normally, and on Xcode 27 a simulator doesn't need a window at all.

`/ios` is git-ignored like `/android` — this project uses CNG, so **all iOS config lives in `app.json`, never in a checked-in Xcode project.** Run `npx expo prebuild -p ios` to regenerate it; anything hand-edited inside `ios/` is lost on the next prebuild.

What `app.json`'s `ios` block sets and why:
- `supportsTablet: false` → `TARGETED_DEVICE_FAMILY = 1`. The UI is portrait-only phone layout, and shipping as iPad-compatible would mean iPad screenshots and iPad review.
- `config.usesNonExemptEncryption: false` → `ITSAppUsesNonExemptEncryption` in Info.plist. Without it, every TestFlight upload stops and asks the export-compliance question by hand.
- The `expo-image-picker` plugin supplies `NSPhotoLibraryUsageDescription`. Only the photo library is used (`launchImageLibraryAsync` in `profile/personal-info`, `patient/[id]/add-document`, `(auth)/complete-profile`) — there is no `launchCameraAsync` call, so `cameraPermission` and `microphonePermission` are `false` on purpose. Don't add usage strings for permissions the app never requests; App Review asks what they are for.

**Google Sign-In works on iOS.** The iOS OAuth client lives in the same Google Cloud project as the web client, its reversed client ID is the `iosUrlScheme` in the `@react-native-google-signin/google-signin` plugin config, and `ensureGoogleSigninConfigured()` passes `iosClientId` alongside `webClientId` (`EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`). Keep passing `webClientId` too — it is what makes Google issue an ID token whose audience is the web client, which is what Supabase validates.

**Sign in with Apple ships alongside it, not instead of it.** App Store guideline 4.8 requires Apple's own sign-in wherever a third-party social login is offered, with equal prominence — so `GOOGLE_SIGN_IN_ENABLED` and `APPLE_SIGN_IN_ENABLED` in `(auth)/login.tsx` must not be changed independently; Apple is `Platform.OS === 'ios'` and Google is unconditional. `signInWithApple()` in `AuthContext` calls `expo-apple-authentication`'s `signInAsync`, then `supabase.auth.signInWithIdToken({ provider: 'apple', ... })`. Unlike Google's ID token, Apple's carries no name — `signInWithApple` backfills `profiles.full_name` from `credential.fullName`, but only on the user's very first-ever authorization, which is the one time Apple returns it. The Apple entitlement (`com.apple.developer.applesignin`) is written by the `expo-apple-authentication` plugin in `app.json`'s `plugins` array, not by anything in the `ios` block.

The redirect to `/complete-profile` in `src/app/_layout.tsx` checks `app_metadata.provider !== 'email'`, not `=== 'google'` — it has to catch Apple too, since Apple's token has no phone number either and the form collects both name and phone.

Also note the `production` profile in `eas.json` carries no `env` block. Local Android production builds read `.env.production`, which EAS's servers don't have, so a cloud iOS production build needs the four `EXPO_PUBLIC_*` values set as EAS environment variables or the app throws at startup.

### Environment variables

Read only in `src/lib/supabase.ts`. The app throws at startup if the first two are missing.
```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=   # Google Sign-In (both platforms)
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=   # Google Sign-In (iOS only)
```
- All `.env*` files are git-ignored. `.env.local` is dev and `.env.production` is for local production builds; `eas.json`'s `preview` and `production` profiles carry the same four values inline.
- `EXPO_PUBLIC_*` values are bundled into the app, so only public values go there. Never put a service-role key in them.

### Local Supabase (dev database)

The Supabase CLI is a devDependency; run it via `npx supabase` (or the `db:*` npm scripts). Requires Docker Desktop to be running.

```bash
npx supabase start            # Boot local stack (Postgres, Auth, Storage, Studio) and apply all migrations
npx supabase status           # Show local URLs and keys (API URL, anon key, Studio URL)
npx supabase db reset         # Wipe local DB and re-apply every migration in supabase/migrations/
npx supabase migration new <name>   # Create a new migration file
npx supabase functions serve  # Run edge functions (delete-account) locally
npx supabase stop             # Stop the stack (data persists; add --no-backup to wipe)
```

Defaults: API `http://127.0.0.1:54321`, Postgres `postgresql://postgres:postgres@127.0.0.1:54322/postgres`, Studio `http://127.0.0.1:54323`, Inbucket (captures auth emails) `http://127.0.0.1:54324`.

To point the app at the local stack, create `.env.development.local` (git-ignored, overrides `.env.local` in dev) with the API URL and anon key from `npx supabase status`:
```
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key from supabase status>
```
- On a physical device, use your machine's LAN IP instead of `127.0.0.1`. On the Android emulator, use `10.0.2.2`.
- Google Sign-In won't work locally (`supabase/config.toml` has no auth config); use email/password auth.
- No migration creates the storage buckets. Create them in Studio: `avatars` (public) and `medical_documents` (private).

### Admin portal (local only)

```bash
npm run admin:dev    # local DB  → http://127.0.0.1:4500 (env: admin/.env.admin)
npm run admin:prod   # production → http://127.0.0.1:4501 (env: admin/.env.admin.prod), red "Production" label
# Users, stats, app update prompt, appointment retention
```

Lives in `admin/` (plain Node + vanilla JS, no build, excluded from ESLint). Never deploy it or import it into the app. See `admin/README.md`.

Setup:
1. Create the env files. Both are git-ignored. `admin/.env.admin.example` is referenced in docs but doesn't exist yet, so write them by hand with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (optional `ADMIN_PORT`):
   - `admin/.env.admin` (dev): `SUPABASE_URL=http://127.0.0.1:54321` and the local `service_role` key from `npx supabase status`.
   - `admin/.env.admin.prod` (prod): the project URL and the `service_role` key from Dashboard → Project Settings → API.
   - The service-role key bypasses RLS; never commit it.
   - The server labels the session from `SUPABASE_URL`: localhost, `10.0.2.2` or a private LAN IP is Local (port 4500); anything else is Production (port 4501, red label).
2. Apply the admin migrations to the target database. They are service-role-only `admin_*` functions:
   - `016_admin_portal.sql`: users list, user counts, usage totals. Depends only on 001–011.
   - `017_admin_app_settings.sql`: `admin_update_app_settings`, used by the App update tab. Requires `014_app_settings.sql` and `015_app_settings_force_update.sql`.
   - `018_appointment_retention.sql`: `admin_old_appointment_stats` and `admin_purge_old_appointments`, used by the Maintenance tab. Depends only on `012_appointments.sql`.
   - On prod, paste the files into Studio's SQL editor; don't run `db push`, because prod has no recorded migration history.
   - Locally, `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f <file>` applies a file without wiping data. `db reset` wipes it.
3. Run `npm run admin:dev` or `npm run admin:prod`.

Security model: the server binds to `127.0.0.1` only, checks `Host`/`Origin`, and requires a per-run token injected into the page. It also requires a JSON `Content-Type` on POSTs. App users get "permission denied" on all `admin_*` functions.

When changing admin code:
- The update prompt (`min_app_version`, `force_update`, `update_message` in `app_settings`) is managed from the portal's App update tab, not by hand-written SQL. The portal's `compareVersions` in `admin/app.js` mirrors `src/lib/version.ts`, and its default messages mirror `UpdateRequiredModal.tsx`; keep them in sync.
- Admin stats count `attendances`, and count `appointments` only when the table exists.
- Subscription admin features (plans, revenue, payments, billing settings) live on the unmerged `feature/subscription-model` branch; the portal hides those tabs until their functions exist. When that branch merges, its migrations (`012_subscriptions`, `014_admin_portal`, `015_admin_subscriptions`, `016_billing_settings`) collide with `main`'s numbers and must be renumbered after the last migration. Its `014_admin_portal.sql` is the same as `016_admin_portal.sql` here, so drop it.

## Architecture

**PhysioDesk** is a React Native / Expo (SDK 54, RN 0.81, React 19.1) app for independent physiotherapists: patients, recurring appointments, attendance, consultations, documents, payments and GST invoices. Each user is one doctor; all data is isolated by `doctor_id` via Supabase Row-Level Security. Android is the shipped platform (`com.drketuphysio.doctor`). `app.json` enables `typedRoutes` and `reactCompiler`.

### Navigation (Expo Router v6, file-based)

```
src/app/
├── _layout.tsx        # Providers (SafeArea → Alert → Toast → Auth → Network), auth redirects, update gate, JS splash
├── (auth)/            # login, register, forgot-password, reset-password (OTP), complete-profile
├── (tabs)/            # index (Dashboard), patients, attendance, appointments, payments; profile is hidden (href: null)
├── patient/           # add, edit/[id], [id]/{index, consultations, payments, documents, add-document}, summary/[id]
├── appointment/add    # create/edit a series
├── attendance/add  payment/add  consultation/{add, [id]}   # edit via ?id=
└── profile/           # personal-info, change-password, appearance, billing-info, reports, data-export, help-support, about
```

The root layout redirects users with no session to `/login`, and signed-in users away from auth screens (except reset/forgot-password). A Google user whose profile has no `phone` is redirected to `/complete-profile`.

**Every stack sets `animation: 'slide_from_right'`** (root stack inline, the six child stacks via `useStackHeaderOptions()`, `(auth)` in its own layout). Don't drop back to the default: react-native-screens' `DEFAULT` animation on Android below API 33 is a cross-dissolve — the leaving screen only fades to **0.4** and scales to 1.15 while the arriving one fades up from 0, so both are composited for 200 ms. Invisible on the light palette, plainly legible ghosting on the dark one. The slide animations are pure translates with no alpha; on iOS `slide_from_right` maps to the native UIKit push.

That redirect lives in its own `AuthRedirects` component, rendered *beside* the root `<Stack>` rather than around it. `useSegments()` subscribes to the router store and its array walks the whole nested state, so any navigation anywhere re-renders whoever calls it — and a navigator that re-renders makes react-navigation rebuild every descriptor and re-push `contentStyle` onto native screens that are still animating, which reads as flicker. **Never call `useSegments()`/`usePathname()` in a component that renders a navigator**, and keep every `screenOptions` object memoised (the root stack does it inline; the six child stacks get it from `useStackHeaderOptions()`).

### Data / service layer and offline sync

**Screens import from `@/services/offline/*.offline`, not from the plain services.** The offline modules have the same signatures as `src/services/*Service.ts`:
- **Online:** they call the real service and write the result through to the AsyncStorage cache (`src/lib/offlineCache.ts`).
- **Offline:** reads come from the cache. Writes create optimistic records with temp IDs (`Crypto.randomUUID()`) and enqueue a mutation in `src/lib/syncQueue.ts` (`@sync:queue`, dependencies between entries, `MAX_RETRIES = 3` before dropping).
- **Reconnect:** `NetworkContext` calls `syncEngine.processQueue()` (`src/lib/syncEngine.ts`), which replays oldest-first, maps temp IDs to real IDs and re-fetches collections. On first online launch it warms the cache (all patients, 100 attendances, 100 payments).
- **Current user:** offline code gets the user ID from `networkState.getUserId()` (`src/lib/networkState.ts`), never from `supabase.auth.getUser()`. Sign-out clears the cache.
- **Adding a new offline entity** means touching three places: the `.offline` module, the cache keys, and a case in `syncEngine`.

Offline-capable: patients, attendances, appointment series and appointments, payments, consultations/diagnoses/treatments, and dashboard stats.

Online-only, so these screens use plain services: documents, profile and avatar, `app_settings`, reports (`dashboardService`), data export, account deletion.

Plain services (`src/services/`) are the only code besides `syncEngine` that should call Supabase directly:
- **Every one of them opens with `getCurrentUser()` from `src/lib/supabase.ts`, never `supabase.auth.getUser()`.** `getUser()` is not cached — it always issues a `GET /auth/v1/user` to validate the JWT server-side, so the 42 call sites that used it made every read and write cost two round trips instead of one. `getCurrentUser()` reads the id `AuthContext` already pushed into `networkState`, falling back to `getSession()` (AsyncStorage, not the network). RLS derives `auth.uid()` from the JWT on the server regardless, so the client-side id only shapes the request and cannot widen access.
- `patientService.ts`: CRUD. **`deletePatient` is a hard delete** — the row goes
  and `ON DELETE CASCADE` takes attendances, appointment series and
  appointments, consultations, diagnoses, treatments, payments and document
  metadata with it (migration `023` repairs any FK missing the cascade). The
  files behind those documents are removed from the `medical_documents` bucket
  **before** the row delete, because the cascade takes their `storage_path`
  away; that removal is best-effort, so a storage failure can't leave a doctor
  unable to delete a patient. Deleting means deleting — the doctor asked for
  the record to be gone.
  - **`is_active` is not a deleted flag.** It is the Active/Inactive toggle on
    the Patients tab and the `status` filter behind it; don't reuse it for
    deletion.
  - The offline wrapper mirrors the cascade on the cache: `removePatientData`
    (`offlineCache.ts`) scans the `@cache:` keys and drops the patient's
    record, its row in every collection, every `by:patient_id:<id>` relation
    list and every cached child row, and `removeForPatient` (`syncQueue.ts`)
    drops queued writes for that patient so a replay can't resurrect it. A
    patient created offline and deleted before it ever synced enqueues **no**
    delete — that ID never reached the server.
  - `getPatientsPage(status, page, pageSize)` is one slice; `getPatients(status)` is every patient and **pages internally** so the row cap can't truncate it. Screens rendering a long list should move to the former.
- `appointmentService.ts`: series + occurrences.
  - `createAppointmentSeries` generates occurrences with `src/lib/recurrence.ts`.
  - Ongoing series use a 90-day window that `topUpSeriesIfNeeded` extends, called when the Appointments tab gains focus.
  - `getAppointments` takes `fromDate`/`toDate` (inclusive) and `direction`. `direction` orders **days** only — times always read ascending within a day, so a past day still lists morning-to-evening while the days run newest-first.
  - Statuses are scheduled, completed, cancelled and no_show.
  - `cancelAppointmentSeries` deletes the series' scheduled and cancelled occurrences.
  - `appointment/add` reads the form back in plain English through `buildAppointmentPlan` (`src/lib/appointmentPlan.ts`), which runs the same `computeOccurrenceDates` the save does — so the card's count and end date are the ones the series will really get, and new recurrence options must be taught to both.
- `attendanceService.ts`: CRUD on `attendances` (visits that happened; no status). Paginated.
  - `getAttendancesByPatientId` is the unpaginated per-patient history, for the patient summary. The summary used to read the first page of `getAttendances()` and filter by patient in JS, which truncated the history to whatever days the doctor's 20 most recent visits happened to cover.
- `paymentService.ts`: paginated list with status and date filters. `getRevenueStatistics` is a single `revenue_statistics` RPC — see **Aggregate in SQL** below.
- `medicalService.ts`: consultations, diagnoses, treatments.
- `documentService.ts`: uploads to the private `medical_documents` bucket and opens files via signed URLs.
- `profileService.ts`: profile update and avatar upload. Avatars go to the public `avatars` bucket, with a unique file name per upload to bust caches.
- `dashboardService.ts`: dashboard stats (patient counts plus the two lifetime money figures) and the reports queries. The money totals, revenue trend and retention figures come from RPCs — see **Aggregate in SQL** below. It used to compute daily, weekly and monthly windows and render only the monthly one; see **One definition of earnings**.
- `appSettingsService.ts`: reads the singleton `app_settings` row.

Functions return `{ data, error }` with `error` as a readable string (`null` on success). There are a few exceptions:
- Deletes return `{ error }` only.
- `uploadAvatar` returns `{ publicUrl, error }`.
- `getDocumentUrl` returns `{ url, error }`.

`src/services/offline/index.ts` doesn't re-export the appointments module (import it directly). `wrappers.ts` held a pair of generic `withOfflineRead`/`withOfflineWrite` helpers that nothing ever imported; it has been deleted, so write a new `.offline` module the way the existing six are written.

### Aggregate in SQL, never in the client

**PostgREST caps every response at `db-max-rows` — 1000 by default — silently and with no error.** It applies to an explicit `.range()` too, so a bigger page size buys nothing. An unordered `SELECT` comes back in physical (insertion) order, so the rows the cap drops are the *newest* ones.

This silently broke every total on the dashboard: the code selected all payments and summed them in JS, so past 1000 payments "collected this month" drifted toward zero while the historical totals froze. Migration `019_dashboard_aggregates.sql` moved those sums into SQL — `revenue_statistics`, `revenue_trend`, `patient_retention_stats` (and `dashboard_payment_stats`, since dropped by 020). Each returns one row, so the cap cannot apply, and the payload went from ~161 KB to ~100 bytes (both tabs refetch on every focus).

Rules for new code:
- **Never fetch rows to count or sum them.** Add an RPC. They are `STABLE`, `SECURITY INVOKER` (so RLS still applies) with an explicit `doctor_id = auth.uid()` predicate for the index.
- Date windows are passed in as parameters, because the calendar month is relative to the **device's** local day and the server doesn't know it.
- Numerics can arrive as JSON strings; coerce with `Number()`.
- A query that must return many rows has to **page** until a short page arrives — see `getPatients` and `fetchAllRows` in `profile/data-export.tsx`. The export used a page size of 5000, which returned 1000 rows and produced a quietly incomplete file; it now pages and tells the user if it hits its 20,000-row ceiling.
- The date-bounded reports (`getAttendanceInsights`, `getTopDiagnoses`) still aggregate client-side. They're safe only because their windows are a month or three; don't widen one without converting it.

### One definition of earnings

Every money figure derives from two columns and no status branching:

```
earnings    = SUM(amount_paid)
outstanding = SUM(amount - amount_paid)
```

`amount` is the bill and `amount_paid` what the doctor actually collected, so a
patient who owes ₹1000 and pays ₹500 puts ₹500 in earnings and ₹500 in
outstanding (migration `020_payment_earnings.sql`). Two invariants follow,
and both are visible to the doctor, so breaking one is a user-facing bug:

- **earnings + outstanding = total billed**
- **the month figure is always a subset of the lifetime one**

Neither held before 020. The dashboard used a rolling 30-day window while the
Payments tab used the calendar month, they counted a paid row by different
dates, and a partial payment contributed nothing to earnings while its *full*
amount sat in outstanding.

- The Payments tab reads `revenue_statistics` (all three figures in one row).
  The dashboard reads `dashboard_summary`, which adds the two patient counts
  so the screen needs a single request per focus instead of three. Both live in
  020 and must keep the same definitions of earnings and outstanding.
- The rules are implemented once for offline in `src/lib/paymentTotals.ts`
  (unit-tested), which both `.offline` mirrors call. Change the SQL and you must
  change that file, or the totals move the moment the doctor loses signal.
- The money date is `COALESCE(payment_date, created_at)`. The form always writes
  a `payment_date`, so the fallback only catches rows created outside the app —
  but without it such a row counts in the lifetime total while missing from
  every month, which breaks the second invariant.
- Payment statuses are `paid`, `pending` and `partially_paid`. `cancelled` and
  `refunded` were dropped in 020: the form never offered them and production had
  no rows with either. Don't reintroduce one without deciding what it means for
  both invariants above. Note `cancelled` is still an *appointment* and series
  status — `StatusBadge` and `Colors.cancelled` are shared, and `'daily'` /
  `'weekly'` are still `RecurrenceFrequency` values.

### React Compiler

`app.json` sets `experiments.reactCompiler`, so components are auto-memoized and
manual `useCallback`/`useMemo` are mostly unnecessary. The catch is that the
compiler **bails out of an entire component, silently**, when it meets
something it cannot lower — you get no warning, just an unoptimized screen.

Four patterns in this codebase cause it. Avoid them in any component:

- `try { … } finally { … }` and `try { … }` with no `catch`. Services return
  `{ data, error }` rather than throwing, so the try is usually removable.
- Optional chaining (or any conditional/logical expression) **inside** a
  `try` block. Read the values into consts above the `try`.
- `useRef(new Animated.Value(…)).current` read during render. Use
  `useState(() => new Animated.Value(…))[0]` instead.
- A `useCallback` whose dependency array is incomplete — "existing memoization
  could not be preserved". Fix the deps, or drop the `useCallback` and let the
  compiler do it.

To check a file, run it through the plugin and watch for `CompileError`:

```js
transformSync(src, { parserOpts: { plugins: ['typescript', 'jsx'] },
  plugins: [['babel-plugin-react-compiler', { target: '19',
    logger: { logEvent: (_, e) => e.kind === 'CompileError' && console.log(e.detail) } }],
    ['@babel/plugin-syntax-typescript', { isTSX: true }]] });
```

The payment path (`(tabs)/payments`, `(tabs)/index`, `payment/add`,
`patient/[id]/payments`) compiles cleanly; keep it that way. Fourteen other
files still bail out, seven of them animation components using the
`useRef(new Animated.Value())` idiom.

Why it matters beyond wasted renders: `ListHeaderComponent` is rendered as
`<ListHeaderComponent />` when it is a function rather than an element
(`VirtualizedList.js`), so an unmemoized inline `renderHeader` is a new
component *type* on every render and React remounts the whole header subtree.
On the Payments tab that was the card holding all three money figures, rebuilt
every time any state changed — including opening a row's action menu.

### Appointment history and retention

The Appointments tab is two segments, not one endless list, because an unbounded ascending query opened on the oldest appointments on record rather than on today.

- `src/lib/appointmentWindow.ts` owns the date maths and is unit-tested. `segmentDateRange('upcoming')` is today-forward ascending; `'past'` runs from the retention horizon to yesterday, descending. Upcoming owns all of today, so the two never overlap.
- **`HISTORY_MONTHS = 2` is the retention window.** It is mirrored in `admin/server.mjs` and `admin/app.js`; keep all three in step, because purging more than the app shows would delete appointments a doctor can still see.
- The headerRight date picker still pins a single day, which overrides the segment; the segmented control swaps for the clear-filter chip while it's active.
- Offline, `cacheWindowStart` matches the horizon so the Past segment reads the same offline as online, and `syncEngine`'s warm-up fetches that window (it used to fetch the 100 *oldest* appointments, so today was never cached). The offline write-through **merges** into the cached collection rather than replacing it — each segment fetches its own slice, so a replace would let the last one loaded wipe the other out.
- Appointments older than the horizon are deleted permanently from the admin portal's **Maintenance** tab (migration 018). `attendances` is never touched, so visit history, payments and revenue reporting are unaffected; what is lost for good is past appointments still at `scheduled`, which were never logged as attendances. The purge also removes `appointment_series` rows left with no occurrences, and the SQL rejects a retention outside 1–60 months so a stray 0 can't empty the table.

### Forced update prompt

**This is the *store* update prompt, not the OTA one.** It means the installed
native build is too old and the doctor has to go and install a new one. A
JavaScript fix delivered over the air needs nothing here — see **OTA updates**
above, and `UpdateReadyBanner` for its (non-blocking) prompt. The two are
suppressed against each other in `ThemedRoot` so only one is ever on screen.

`useUpdateGate()` in `src/app/_layout.tsx` runs once per launch, before and independent of auth.
- It compares the installed version with `min_app_version` in the singleton `app_settings` table (migrations 014/015, readable by anyone). The installed version is `Constants.expoConfig.version`, i.e. `app.json`'s `version` at build time.
- If the app is older, it shows `src/components/UpdateRequiredModal.tsx`. The prompt is hard when `force_update` is true (no dismiss, back button disabled) and soft otherwise ("Remind me later", hidden until the next launch).
- The modal opens the store listing for the platform it is running on —
  `storeListing()` in `src/lib/storeLink.ts` (unit-tested). Android goes to
  Play Store by package, iOS to the App Store by **numeric** id
  (`submit.production.ios.ascAppId` in `eas.json`); an App Store link built
  from the bundle identifier resolves to nothing. Each platform tries the
  native store scheme first and falls back to https, because `openURL` rejects
  when no app has registered the scheme — every simulator, and any Android
  device without Play Store.
- If the settings can't be fetched, no prompt is shown; a backend problem never locks users out.

Version comparison is in `src/lib/version.ts`. Manage the values from the admin portal, not SQL.

### Launch splash

**The logo appears exactly once at launch, and it belongs to the JS splash.** `src/components/SplashScreen.tsx` is the only thing that draws it; the native splash is a bare colour.

- `app.json`'s `expo-splash-screen` config points `image` at `assets/images/splash-blank.png`, a 64×64 fully transparent PNG. **Don't "simplify" that by deleting `image`.** `@expo/prebuild-config`'s `addSplashScreenStyle` writes `windowSplashScreenAnimatedIcon` → `@drawable/splashscreen_logo` into `styles.xml` unconditionally, but the drawable is only generated when `image` is set and no default ships with `expo-splash-screen` — so dropping the key leaves a dangling resource reference and AAPT fails the Android build. With a transparent image the plugin composites it onto a 288dp canvas filled with `backgroundColor`, i.e. an invisible square.
- The splash `backgroundColor` values **must stay equal to `Colors.background`** in both palettes (`#F8FAFC` light, `#050707` dark). That equality is the whole trick: the native splash and the first frame of the JS splash are the same flat colour, so the hand-off has no visible seam and the entrance animation reads as the first and only thing that happens.
- Android resolves the `-night` splash colour from the **OS** scheme, which the native layer reads before JS boots. A user who overrides the app to Light while the OS is Dark (or vice versa) therefore sees the background change at the hand-off. Unavoidable with a static native splash; `'system'` is the default mode, so the common case matches.
- `ThemedRoot` holds the native splash until `isThemeReady`, then passes `start` to `AnimatedSplash` once `hideAsync()` settles. The component is mounted from the first render but idle until then — without the gate its entrance would burn the AsyncStorage read and the user would catch it mid-flight, logo already half scaled up.

### State management

React Contexts only (no Redux/Zustand), in `src/contexts/`:
- **AuthContext:** session, user, profile, and the auth actions:
  - signIn, signUp, signInWithGoogle, signOut, and the reset-password OTP flow.
  - The profile is cached for offline startup.
  - Access it via `useAuth()` from `src/hooks/useAuth.ts`.
- **NetworkContext:** despite the name, no longer a React context — just `NetworkProvider`, which runs the NetInfo listener, keeps the `networkState` singleton current and triggers sync. It used to publish `isOnline`/`pendingSyncCount`/`isSyncing`/`lastSyncedAt` through a context and a `useNetwork()` hook that no screen ever consumed, costing an AsyncStorage read per mount and a re-render of the whole app subtree on every connectivity change. Offline code reads `getIsOnline()`/`getUserId()` from `src/lib/networkState.ts` instead. `networkState` also publishes changes (`subscribe`/`getSnapshot`, for `useSyncExternalStore`), so anything that needs to *render* connectivity subscribes to the singleton rather than opening a second NetInfo listener.
- **ConnectionStatusContext:** the offline strip's state machine, and the one thing the rule above allows — a narrow context rather than a revived `NetworkContext`, with `OfflineBanner` as its only consumer, so a connectivity change re-renders the strip and nothing else. See **Offline status strip** below.
- **AlertContext:** `useAlert().showAlert()` for confirmations; rendered by `CustomAlert`. Use it instead of `Alert.alert`.
- **ToastContext:** `useToast()` for transient success/error/warning messages.
- **ThemeContext:** `useTheme()` for `Colors`/`Shadows`/`mode`/`setMode`. Outermost provider (inside `SafeAreaProvider`) so `CustomAlert` and `Toast` are themed. See Dark mode below.

### Auth details

- Google Sign-In uses `@react-native-google-signin/google-signin` and then `supabase.auth.signInWithIdToken`. It's configured lazily by `ensureGoogleSigninConfigured()` in `src/lib/supabase.ts` so Expo Go doesn't crash; it only works in native builds.
- Sign in with Apple (iOS only) uses `expo-apple-authentication`'s `signInAsync` and then `supabase.auth.signInWithIdToken({ provider: 'apple' })`, in `signInWithApple()` in `AuthContext.tsx`. See **iOS** above for why its name-backfill only fires once per account, ever.
- Password reset: `resetPasswordForEmail`, then the user enters the emailed code (`verifyOtp`), then `updateUser`.
- Account deletion invokes the `delete-account` Edge Function (`supabase/functions/delete-account`, Deno, `verify_jwt = false`; it verifies the JWT itself). The function removes avatar and document files, then the auth user. Rows cascade.

### UI / design system

No external UI library. Theme-invariant tokens (typography, spacing, border radii) are in `src/constants/theme.ts`. Never hardcode colors or sizes. Primary color: `#0D9488` (healthcare teal). Form option lists (gender, visit type, statuses, document categories, etc.) are in `src/constants/options.ts`.

**Colors and shadows are theme-dependent and only come from a hook.** There is no static `Colors` export — see Dark mode below.

Shared components in `src/components/ui/`:
- **Actions and dialogs:** `ActionMenu`, `Button`, `CancelSeriesDialog`, `CustomAlert`, `SuccessModal` (uses `SuccessCheckmark`), `Toast`.
- **Inputs:** `ChipSelector`, `DateTimePicker`, `Input`, `PatientSearchPicker` (uses `SearchFilter`), `SegmentedControl`, `StatusToggle`, `Stepper`.
- **Display:** `EmptyState`, `LoadingScreen`, `ProfileMenu` (exports `ProfileMenuButton`), `ScreenHeader`, `StatusBadge`.

`ScreenHeader` is every screen's header: a teal gradient hero (`primaryFill` → `primaryDeep`) with rounded bottom corners, set as React Navigation's `header` option rather than styling the default bar — in `useStackHeaderOptions()` for the six stacks, and inline in `(tabs)/_layout.tsx`. Consequences:
- The hero is a dark surface in **both** themes, so anything on it (titles, back arrow, every screen's `headerRight`) uses `textInverse`, never `text` or `primary`.
- `headerLeft`, `headerTitle` elements and `headerTintColor` in screen options are ignored; a screen that needs a back arrow passes `onBack`, and the `profile` tab does exactly that.
- It renders `<StatusBar style="light" />`, which `(auth)/_layout.tsx` resets for the header-less auth screens.
- `HERO_HEADER_CONTENT_HEIGHT` is the height below the status bar; `ProfileMenu` anchors its pop-out on it.

Outside `ui/` are `src/components/UpdateRequiredModal.tsx` and `src/components/SplashScreen.tsx` (an animated JS splash).

### Offline status strip

`OfflineBanner` is a full-width line that grows the header rather than covering anything. It is mounted in exactly two places: inside `ScreenHeader`, below the hero's rounded corner (which covers every headered screen from one mount), and in `(auth)/_layout.tsx` with `insetTop`, since those screens have no header and genuinely can't work without a connection. No screen knows about it.

- **It is a status line, not an error.** The app works offline, so the strip says what state things are in, never that something failed, and it is not dismissible — it leaves when the state it describes does.
- **Three phases, not two** (`src/lib/connectionBanner.ts`, unit-tested): offline → "Back online · Syncing 3 changes" → "All changes saved", which holds `SYNCED_HOLD_MS` and goes. That confirmation is the only moment a doctor learns the work they did offline survived, so don't drop it to "just show offline".
- **`OFFLINE_DEBOUNCE_MS` exists because NetInfo reports a disconnect during an ordinary Wi-Fi → mobile handoff.** Nothing is shown until the connection has been gone that long, or the strip flashes on every street corner. A blip that never surfaced also resolves in silence — the reducer only confirms a reconnection the doctor was told about.
- `NetworkProvider` publishes the queue length *before* the replay starts (`processQueue()` empties the queue as it goes) and clears the count before the in-flight flag, so the strip keeps the number it was given. The reducer ignores the count dropping to zero mid-report for the same reason.
- Height is animated, so `useNativeDriver: false` is required and `BANNER_HEIGHT` is fixed rather than measured. On the auth stack the status-bar inset is part of the animated value, because RN's `height` is the border box.

### Large screens (tablets, foldables, split-screen)

The UI was drawn for a 360–430 dp phone. Two opposite mistakes show up on a
600 dp+ window, and only the second one looks like a broken app:

- **Stretching.** A text input or a reading column spanning 1000 dp, and a tab
  dock so wide its five icons are marooned across it.
- **Letterboxing.** Pinning everything to a phone-width column, which leaves
  the content stranded in the middle of a large empty screen. This is what
  reads to a user as "it doesn't support tablets", and it is the more tempting
  mistake, because it is what a single `maxWidth` gets you.

The rules live in `src/lib/responsive.ts` (unit-tested) and
`src/hooks/useLayout.ts`. **Nothing there changes a phone** — every cap is set
above any phone width — so a tablet regression is a missing call, never a
changed number.

- **Three column caps, by purpose, not by screen:** `contentColumn` (900, for
  lists, the dashboard and detail screens), `formColumn` (640, forms and
  prose) and `authColumn` (480, the sign-in card). Spread one into the scroll
  `contentContainerStyle` *and* into any chrome beside the scroll view (search
  bars, filter rows, count strips, sticky footers) so the screen lines up on
  one column. Keep them **off** the screen's root `container`, which stays full
  width to paint the background — centring that instead letterboxes the screen
  against the navigator's own background, which is not `Colors.background` in
  dark.
- **`CONTENT_MAX_WIDTH` is 900 on purpose: a portrait tablet (~768 dp) is
  *under* it.** Those screens therefore fill the window edge to edge exactly as
  they do on a phone, and the cap only bites in landscape, where a centred
  column beats a 1280 dp line. Lowering it to a "safe" phone-ish width is the
  letterboxing mistake above.
- **Filling the width is not the same as designing for the width.** What makes
  a tablet look deliberate is a different *arrangement*: `useLayout()` gives
  `isTablet` / `isWide`, and the dashboard uses it to put Patients Overview and
  Payment Summary side by side in one row, each holding a stacked pair of
  cards, and to step those cards up a size. Four cards in two columns come out
  level on their own — the first attempt stretched the single money card with
  `flex: 1` to match the stat column beside it, which just produced a tall card
  with two rows floating in the middle of it. **Fill the extra room with
  content or leave it; never stretch a card past what it holds.**
  Those live as `*Tablet` / `*Large` style keys applied **on top of** the phone
  style (`[styles.statCard, large ? styles.statCardLarge : null]`), never as a
  parallel stylesheet — the phone layout stays the single source of truth and a
  variant only states what the extra room changes. `makeStyles` caches per
  colour scheme, not per width, so a width-dependent *value* can't live in it;
  a width-dependent *choice between keys* can.
- **The floating tab dock is sized in JS, not in its stylesheet, and from its
  contents rather than from the window.** React Navigation pins the bar with
  `start: 0, end: 0` and gives `start`/`end` precedence over
  `left`/`right`/`width`, so a `maxWidth` on `styles.bar` does nothing — the
  insets are the only handle. It also lays every tab item out with `flex: 1`,
  which is why a wider bar does not produce roomier items: the same five icons
  simply drift further apart, which is what the original `start: '8%'` did on a
  tablet and what a fixed 420 dp cap still did. `tabBarSideInset(width,
  tabCount)` takes the *narrower* of the 8% inset and
  `tabDockContentWidth(tabCount)` (`TAB_DOCK_ITEM_WIDTH` × tabs + padding), so
  each item is 64 dp on every device and only a phone too narrow for the full
  dock falls back to the ratio. The count is the tabs that have a bar item —
  `profile` is `href: null` and doesn't.
- **The dock kills the library's own vertical padding.** `BottomTabBar` sets
  `paddingBottom: insets.bottom` on itself *before* `tabBarStyle` is merged in,
  and `BottomTabItem` top-aligns its content (`justifyContent: 'flex-start'` —
  it expects a label under the icon, and labels are hidden here). Inside a
  fixed-height pill that inset doesn't move the dock, it squeezes the icons
  into the top of it and leaves a dead band underneath on any device with a
  gesture bar or home indicator. `tabBarStyle` therefore zeroes
  `paddingBottom`/`paddingTop` and `tabBarItemStyle` centres the item — the
  same double count `TAB_BAR_BOTTOM_GAP` exists to avoid, since the root
  SafeAreaView already insets the whole app.
- `TAB_DOCK_ITEM_WIDTH` is the active pill plus the gap around it, so it moves
  with `PILL_WIDTH` in `(tabs)/_layout.tsx`. Keep `tabBarIconStyle`'s width at
  least the pill's, too: the pill *is* the icon, and a pill wider than its slot
  overflows into the neighbouring item, or into the bar's `overflow: 'hidden'`
  rim on the first and last tab.
- **Anything absolutely positioned against the window edge** — the FABs — adds
  `useLayout().gutter` to its `right`, or it floats out in the margin beside
  the content column. The gutter is 0 until the content cap bites, so the FAB
  only moves on a landscape tablet.
- Decorative geometry reads the window through `useWindowDimensions()`, never
  `Dimensions.get('window')` at module scope: a tablet can resize the app
  (split-screen, foldable) and a module-level read is frozen at launch. The
  login screen's blobs and cross marks were the last of those.
- The app is locked to `portrait` in `app.json`, so none of this has to hold in
  landscape on the device; `isWide` is still reachable through split-screen and
  foldables. Drop the lock and every screen needs looking at again.
- iOS stays `supportsTablet: false` on purpose (see **iOS** above), but Expo Go
  ignores that, which is how this was first seen on an iPad.

### Dark mode

Light/Dark/System, chosen on `profile/appearance.tsx` and persisted in AsyncStorage (`app_theme`). Pure logic lives in `src/lib/themePreference.ts` (unit-tested); the palettes are in `src/constants/colors.ts`; the provider is `src/contexts/ThemeContext.tsx`.

Styles are built per theme and cached, so a file's style body is written exactly as it was when `Colors` was a module import:

```tsx
export default function Screen() {
  const { Colors, Shadows, styles } = useStyles();   // one hook — styles AND colors
  return <Ionicons color={Colors.primary} />;
}

const useStyles = makeStyles(({ Colors, Shadows }) => ({
  container: { backgroundColor: Colors.background },
}));
```

- `makeStyles(fn)` wraps `StyleSheet.create`; `makeThemed(fn)` is for theme-derived objects `StyleSheet.create` can't hold (nested `Record` maps — see `Button`, `StatusBadge`, `Toast`).
- Both cache in a module-level `Map` keyed on the **colour scheme**, not on what `useTheme()` returns — the context value is a fresh object whenever `mode`/`isThemeReady` change, so keying on it re-ran every factory and handed back a new `styles` identity. Keyed on the scheme a factory runs at most twice per process, and returned `styles`/`Colors`/`Shadows` are stable, so they're safe (and required) in hook dep arrays.
- Call the hook as the **first statement** of the component, above any early return.
- `useStackHeaderOptions()` replaces the old `STACK_HEADER_OPTIONS` constant in the six stack `_layout.tsx` files. It lives in `src/components/ui/ScreenHeader.tsx`, not in `theme.ts`, because it returns a component.
- Adding a color means adding the key to **both** palettes — `ColorPalette` makes a missed key a compile error.
- Two token rules: `textInverse` and the `*OnDark` tokens are identical in both palettes (they mean "content on a teal/dark fill", not "inverted"). `primaryDark` and `warningDeep` mean *emphasis*, so they are **lighter** than their base in the dark palette.
- Dark `Shadows.*` carry a hairline border, because shadows don't read on dark. That reaches every call site via the existing `...Shadows.x` spreads. The light set therefore declares `borderWidth: 0` / `borderColor: 'transparent'`: **a theme switch may only change a style property's value, never add or remove the property.** Dropping `borderWidth` made Android's `overflow: 'hidden'` clip path NaN (the prop group is `defaultFloat = Float.NaN`, so a removed prop writes NaN, not 0, into the view's border insets), which clipped away every child of a rounded card until the app was reloaded — dark→light only, since only that direction drops the key.
- Because `Shadows` now sets the border props in both themes, a view that wants a border of its own must declare it **after** the `...Shadows.x` spread, or pass it as the later element of a style array (`[Shadows.md, styles.card]`). Otherwise the shadow set wins.
- `Appearance.setColorScheme()` is used so native surfaces (iOS keyboard, native pickers) follow the app. It must be cleared with `null` **before** reading `getColorScheme()` back, or 'system' sticks on the last forced value.
- **PDF/HTML output stays light in both themes** — `src/lib/invoiceTemplate.ts`, `patient/summary/[id].tsx` and `profile/data-export.tsx` keep hardcoded hex on purpose. `invoiceTemplate.ts`'s `getStatusColor` looks like `StatusBadge`'s status map; don't convert it.
- The system bars are outside every React view. Under Android's edge-to-edge (the SDK 54 default) the gesture/button bar is transparent, so what shows through it is the **window** background, which `app.json` can only set to one static colour. `ThemeProvider` therefore pushes the themed colour down with `expo-system-ui` and flips the button icons with `expo-navigation-bar` on every theme change. Both are native modules, so this needs a dev-client rebuild, and a cold start still shows `app.json`'s light value until JS boots.

### Database

PostgreSQL on Supabase. Migrations are in `supabase/migrations/`.

**Tables (11):**

| Table | Notes |
|---|---|
| `profiles` | Created by the `handle_new_user` trigger. Holds clinic billing/GST fields. The `role` column is unused. |
| `patients` | Has `age`, not DOB. `visit_type` is 'Home', 'Hospital' or "Doctor's Home". |
| `attendances` | Visits that took place. |
| `appointment_series`, `appointments` | `appointments` was dropped in 004 and recreated in 012. |
| `consultations`, `diagnoses`, `treatments` | |
| `payments` | Optional `attendance_id`. `amount` is the bill, `amount_paid` what was collected (020). |
| `documents` | Metadata for files in `medical_documents`. |
| `app_settings` | Singleton, public read, no `doctor_id`. |

- Every table except `app_settings` has a UUID PK, `doctor_id`, an RLS policy `auth.uid() = doctor_id` (profiles use `id`), and `updated_at` triggers.
- Trigger 013 marks the nearest scheduled appointment completed when an attendance is inserted for the same doctor, patient and date.
- Removed tables: waitlist (016), exercise_plans (017).

Schema changes:
- Make them as new migration files and test with `npx supabase db reset`.
- Mirror type changes in `src/types/index.ts`.
- Prod has no recorded migration history, so apply SQL there through Studio, not `db push`.

Known schema issues (don't copy these patterns):
- `016_*` and `017_*` each have two files sharing a version number. The next unused number is `024`.
- `delete_user()` from 009 is a `SECURITY DEFINER` RPC without `REVOKE`. The app doesn't use it.
- No migration defines storage policies for `medical_documents`.
- The DB allows gender values 'other' and 'prefer_not_to_say', but the TS `Gender` type is only 'male' | 'female'.

### TypeScript and tests

- Strict mode. Path aliases: `@/*` → `src/*`, `@/assets/*` → `assets/*`. All entity types live in `src/types/index.ts`; add new types there.
- Jest uses ts-jest with `tsconfig.test.json` and the node environment. Tests match `src/**/__tests__/**/*.test.ts`.
  - Service tests mock Supabase via `src/services/__tests__/__mocks__/supabase.ts`.
  - Put pure logic in `src/lib` so it can be unit-tested without React Native.

### Key conventions

- Use `useFocusEffect` (not `useEffect`) for data fetching in screens, so data refreshes when navigating back.
- Map Supabase/auth errors through `getReadableError()` in `src/lib/errorMessages.ts` before displaying them to users.
- Form validation belongs in `src/lib/validators.ts`, and formatting (dates, times, names) in `src/lib/formatters.ts`.
- Turn a local `Date` into a `YYYY-MM-DD` string with `toLocalDateString()` from `formatters.ts`, never `date.toISOString().split('T')[0]`.
  - The latter converts to UTC first, so in India (UTC+5:30) it gives the previous day before 5:30 am. It once broke the Payments date filter.
  - The only remaining uses (`src/lib/recurrence.ts`, `topUpSeriesIfNeeded` in `appointmentService.ts`) are correct because they work in UTC throughout.
- Paginated lists: `SectionList`/`FlatList` fire `onEndReached` right after mounting when the list is empty. Guard load-more so it can't run while the first page is still loading (see the `isFetchingRef` single-flight lock in `(tabs)/payments.tsx`). Otherwise an empty page 2 can overwrite page 1.
- PDFs are generated from HTML strings with `expo-print` and shared with `expo-sharing`. See `src/lib/invoiceTemplate.ts` (GST invoice) and `patient/summary/[id].tsx`. Escape user-entered text in templates (`htmlEscape` in `profile/data-export.tsx`). The invoice and summary templates don't escape yet.
- Share a generated PDF through `sharePdf()` in `src/lib/pdfExport.ts`, never `Print.printToFileAsync` + `Sharing.shareAsync` directly. `printToFileAsync` writes to a random cache name, which is the name the share target offers and the doctor keeps, so `sharePdf` renames the file first. The names come from `src/lib/exportFileName.ts` (unit-tested): they are ASCII-only because the path is concatenated into a `file://` URI, and they end in a `YYYY-MM-DD` date so a folder listing sorts chronologically. A new generated file (CSV, `.ics`) gets its name there too.
