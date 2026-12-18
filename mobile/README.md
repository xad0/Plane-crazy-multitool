# PC Multitool for Android

The web app (`../web`) in an Android shell made with [Capacitor](https://capacitorjs.com). The shell adds only two native things: the screen lock used by **Settings → Screen layout**, and the in-app updater (`native/Updater.java`, exposed to the web app as `window.PCUpdater`). Every other change to the web app reaches the phone too.

Nothing generated is kept in git. The workflow `.github/workflows/android.yml` builds the web app, creates the Android project with `npx cap add android`, runs `scripts/prepare.py` (version, signing, icons, splash) and builds the APK.

## Getting the app

- **Releases:** a new version in `package.json` on `main` is published as `android-vX.Y.Z` with the APK attached. These releases are never marked "latest", because the desktop updater follows that.
- **Test builds:** every push to another branch builds the APK and keeps it as a workflow artifact (Actions → the run → `android-apk`).

## Building by hand

Needs Node 24, JDK 21, the Android SDK and Python with Pillow.

```sh
cd web && VITE_BASE_PATH=./ npm ci && VITE_BASE_PATH=./ npm run build
cd ../mobile && npm install && npx cap add android
python3 scripts/prepare.py && npx cap sync android
export KEYSTORE_FILE=… KEYSTORE_PASSWORD=… KEY_ALIAS=… KEY_PASSWORD=…
cd android && ./gradlew assembleRelease
```

## In-app updater

The app checks this repository's `android-v*` releases, downloads the APK itself (only from this repository's release URLs), shows progress and opens Android's installer, which asks for one confirmation. The first time, Android sends the user to a settings page to allow installs from the app. Installs older than 2.4.0 have no native updater, so their first update goes through the browser.

## Signing

Android only installs an update over an app signed with the same key. `signing/pc-multitool.p12.b64` is a key kept in the repository so every release installs over the last without extra setup. **It is public, so it proves nothing about who built an APK.** Install only from this repository's releases.

For a private key (needed for Google Play), add the repository secrets `ANDROID_KEYSTORE_B64` (a PKCS12 file, base64), `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS`. The workflow then uses them instead. Phones with the public-key version installed must be uninstalled first, which clears their saved builds.

## Portrait and landscape

**Settings → Screen layout** has Auto, Portrait and Landscape. In the app, Portrait and Landscape lock the phone's screen; Auto follows how it is held. In both, the menu has the same five places (Home, Edit, Tools, Builds, Settings): along the bottom in portrait, down the side in landscape. The same choice works in a browser, where it only changes the layout.

**Home in portrait** shows one tool at a time. A strip of tabs at the top switches between the tools you chose; `<` `>` move the open tab and `×` removes it, and `+` chooses which tools Home has.

**Home in landscape** tiles the tools like the computer app: drag a tile by its title bar to rearrange, drag the borders between tiles to resize. The layout is saved, and tiles may be shorter than on a computer so more fit on the sideways screen.

**3D pictures on a touch screen:** drag sideways to turn, pinch to zoom, double-tap to reset. A vertical drag scrolls the page, so tap **Orbit** to give every drag to the picture and tilt it too.
