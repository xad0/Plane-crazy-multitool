# PC Multitool for Android

The web app (`../web`) in an Android shell made with [Capacitor](https://capacitorjs.com). The shell adds nothing of its own except the screen lock used by **Settings → Screen layout**, so every change to the web app reaches the phone too.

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

## Signing

Android only installs an update over an app signed with the same key. `signing/pc-multitool.p12.b64` is a key kept in the repository so every release installs over the last without extra setup. **It is public, so it proves nothing about who built an APK.** Install only from this repository's releases.

For a private key (needed for Google Play), add the repository secrets `ANDROID_KEYSTORE_B64` (a PKCS12 file, base64), `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS`. The workflow then uses them instead. Phones with the public-key version installed must be uninstalled first, which clears their saved builds.

## Portrait and landscape

**Settings → Screen layout** has Auto, Portrait and Landscape. In the app, Portrait and Landscape lock the phone's screen; Auto follows how it is held. Portrait puts the menu along the bottom, Landscape on a thin rail at the side. The same choice works in a browser, where it only changes the layout.
