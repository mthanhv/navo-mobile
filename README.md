<img src="assets/brand/logo.svg" alt="Navo" width="200" />

# navo-mobile

Expo (SDK 57, expo-router) app for Navo, one app with content by role: sellers (sales, sales
manager) start on "Today" (tasks, note drafts, goods awaited); delivery, accounting and admin start on
the company overview and get the Orders tab (sales managers too). Everyone who reads contracts sees
each contract down to its lines, purchase orders and deliveries. On the phone you write field notes,
tasks and photos; creating and confirming documents and money is on the web. Details:
[docs/BUSINESS_LOGIC.md](docs/BUSINESS_LOGIC.md); rules: `../navo-api/docs/BUSINESS_RULES.md`.

## Run

Run the commands below from `navo-mobile`, unless another directory is shown.

### Initial setup

```sh
npm install
cp .env.example .env      # first time only; keep your existing .env if already configured
```

Start the API in a separate terminal (see [API setup](../navo-api/README.md) for database setup):

```sh
cd ../navo-api
make run
```

Demo sign-in: `tuan@congty.vn` (delivery) or `khoa@congty.vn` (sales), using the password
you supplied to `make seed`.

### iOS simulator (iPhone 12)

Install Xcode on your Mac, open it once to finish setup, and install an iOS simulator runtime
in Xcode Settings if needed. In `navo-mobile/.env`, use:

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:8080
```

Build and launch the app on the iPhone 12 simulator:

```sh
npm run ios -- --device "iPhone 12"
```

This compiles and installs the native app and starts Metro. If the simulator is missing, open
**Xcode → Window → Devices and Simulators → Simulators → +** and create an **iPhone 12**
with an installed compatible iOS runtime. To choose from available devices interactively, run
`npm run ios -- --device`.

### Real iPhone (local native build)

1. Install Xcode on your Mac and add your Apple account in Xcode Settings. Device builds need
   a signing team and provisioning profile; see [Xcode signing setup](https://expo.fyi/setup-xcode-signing).
2. Connect the iPhone by USB, unlock it, and accept **Trust This Computer**. Enable
   **Settings → Privacy & Security → Developer Mode** on the iPhone when available, then
   follow the restart and confirmation prompts.
3. Connect the Mac and iPhone to the same Wi-Fi network. Find the Mac's Wi-Fi IP address in
   **System Settings → Wi-Fi → Details → TCP/IP**, then set `.env` to that address, for example:

   ```dotenv
   EXPO_PUBLIC_API_URL=http://192.168.1.20:8080
   ```

   `localhost` on the iPhone points to the phone itself. The API must listen on an interface
   reachable from the phone, and the Mac firewall must allow the API (port 8080) and Metro
   (normally port 8081). Allow local network access on the iPhone if prompted.
4. Build and launch, selecting the connected iPhone from the list:

   ```sh
   npm run ios -- --device
   ```

Keep the API and Metro running during development. After changing `.env`, stop Metro and rerun
the launch command. Rebuild after adding native dependencies or changing native app configuration.
See Expo's [local build guide](https://docs.expo.dev/guides/local-app-development/) and
[iOS Developer Mode guide](https://docs.expo.dev/guides/ios-developer-mode/) for setup details.

### Expo Go and Android

For a quick Expo Go preview, install an Expo Go version compatible with this app's Expo SDK,
then run `npx expo start`: press `i` for an iOS simulator, `a` for Android, or scan the QR code
with a real phone. Press `Shift+i` to select an iOS simulator. Expo Go does not include this
app's custom native plugin configuration; use the native iOS build above to test that behavior.

For the Android emulator, set `EXPO_PUBLIC_API_URL=http://10.0.2.2:8080`. A real Android
phone uses the Mac's LAN IP address, as in the real iPhone instructions above.

## Check

`npm run typecheck && npm run lint && npm test && npm run bundle-check`

## Behaviour worth knowing

- The session token is stored in the device's secure storage and removed at sign-out or on a 401.
- Offline: the last figures stay on screen with an amber banner and the time they were fetched,
  never shown as current (AC-24). Pull down to refresh.
- Numbers come from the API as decimal strings and are formatted without floats (same rules and
  tests as the web app).

## Field notes and verification limits

Quick notes, follow-up tasks and photos are implemented. Drafts are isolated by installation and user; old unowned drafts are quarantined. Photos are copied to durable app storage, and stable note/photo identities allow resumed sends. Successful note content stays immutable while remaining photos resume. Incomplete work autosaves on edits, backgrounding and leaving the screen.

Contract lists paginate, and note selectors fetch all pages. An API failure marks retained values stale even if internet is connected; documents have independent loading/error/retry states. These behaviors have unit/build coverage, not current release-device acceptance. Test kill/relaunch, camera permissions, account switching and radio loss on the supported iOS/Android devices before rollout.

See [review/fix status](../navo-api/docs/REMEDIATION.md). Push notifications and dedicated voice capture remain future work; dictation currently uses the device keyboard.
