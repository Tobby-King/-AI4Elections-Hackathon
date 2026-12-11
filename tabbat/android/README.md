# Tabbat for Android

A native app for voters, the same as the iPhone app in `../ios`. Staff tools stay on the website. It needs Android 8.0 (API 26) or newer and a running Tabbat server.

> **Demo with invented data.** It is not an INEC service.

## Install the test build

The test build is an APK attached to the [android-test-build release](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/android-test-build). It is a test build for the hosted demo. It opens https://tabbat-production.up.railway.app and trusts only that server's registry key. All the data there is invented.

To install it on an Android 8.0 or newer phone:

1. Download the APK on the phone.
2. Open it. When Android asks, allow your browser or file app to install unknown apps.
3. Tap **Install**. If another Tabbat build is already installed, uninstall it first.

The APK is signed with this certificate. Its SHA-256 fingerprint is:

```
5E:F7:14:D8:9C:C2:38:EA:CB:CB:4F:64:C5:BF:84:E4:02:E0:E5:31:23:3B:23:2C:33:86:84:EB:E2:8E:9D:A0
```

To check it, run `apksigner verify --print-certs tabbat-android-0.1.0.apk` (from the Android SDK build-tools). The "certificate SHA-256 digest" line must match.

To build it yourself, run `./gradlew assembleRelease` in this folder. The APK is in `app/build/outputs/apk/release/`. Without a key of your own, it is signed with your debug key, so it will not match the fingerprint above. To sign with your own key, put `storeFile`, `storePassword`, `keyAlias` and `keyPassword` in a properties file outside the repo and pass `-Ptabbat.keystore=<path to that file>`, or set `TABBAT_KEYSTORE`.

## Run it

1. In the `tabbat` folder: `npm install`, then `npm run dev`.
2. Open the `android` folder in Android Studio, or build from the terminal:

   ```bash
   cd android
   ./gradlew installDebug        # needs JDK 17+ and an emulator or phone connected
   ```

3. On the emulator the app reaches your computer at `http://10.0.2.2:3000`, which is the debug build's default. On a real phone, enter your server's address in **About**. Your computer's address on the same Wi-Fi works, for example `http://192.168.1.4:3000`.

   `npm run dev` listens only on `localhost`, which the emulator and phones cannot reach. For phone testing, start the server with `npx next dev -H 0.0.0.0 -p 3000` instead.

## What it does

| Part | Use |
|---|---|
| Check | Paste a message or code and get an answer |
| Share to Tabbat | Share text from WhatsApp or another app, or select text and choose **Check with Tabbat**. Nothing is sent to the server until you tap Check |
| Tickets | Look up messages waiting for a person |
| Registry | Check every signature on the phone |
| About | Limits, privacy and server address |

For demos and screenshots:

```bash
adb shell am start -n com.tenxbrains.tabbat/.MainActivity --ei tab 3                      # open Registry
adb shell am start -n com.tenxbrains.tabbat/.MainActivity --es check "TB-XXXX"           # check text at once
```

## How the phone protects the word "Official"

The same way as on iPhone. For any answer that cites a signed notice, the phone downloads the signed list and checks every hash, link and Ed25519 signature. For "Official", it also checks that the notice is in force and the wording matches. If anything fails, it shows **Not confirmed**.

The text rules come from `src/lib/normalize.ts`, built into `ios/Shared/phone-rules.js`. The Android build copies that file in, so both phones and the server use the same rules. Android has no built-in JavaScript engine for apps, so the rules run in Jetpack's [JavaScriptEngine](https://developer.android.com/jetpack/androidx/releases/javascriptengine) sandbox, which uses the phone's WebView. On a phone whose WebView is too old, answers that need the phone's check show **Not confirmed**.

It remembers the newest entry it saw from each server. If that entry later disappears or changes, it warns you. `npm run reset` on a demo server also causes this warning.

## With no connection

The same as on iPhone (see "With no connection" in `../ios/README.md`). The app keeps the last signed list that passed every check in its own files folder, checks it again on every read, and answers from it when the server cannot be reached: "No connection. Checked against the signed list saved on 11 Dec, 14:02", with a warning after 7 days. Offline it finds signed notices, their codes and altered copies only, in English. The test build attached to the release above was made before this and has no offline check.

## Built-in registry key

Works as on iPhone (see `../ios/README.md`). As committed, **release builds** are pinned to the hosted demo's key and open https://tabbat-production.up.railway.app by default. **Debug builds** have no key and open `http://10.0.2.2:3000`, for testing against a local server.

`scripts/pin-operator-key.mts` writes the release key in `pinning.properties`; re-pin it to run your own registry. For one build you can also pass `-Ptabbat.operatorKey=<key>`, which applies to debug and release alike (an empty value unpins a release build). The build stops if the value is not a public key.

## Limits

The same as the iPhone app (see `../ios/README.md`), and also:

- Android does not allow limiting plain `http` to local addresses in its settings, so the app checks this itself when you save a server address.
- It has not been tested with TalkBack.

## Tests

```bash
./gradlew testDebugUnitTest            # address rules, words, ticket answers, built-in registry key, offline answers and the saved copy
./gradlew connectedDebugAndroidTest    # signed-list checks and offline answers with the real text rules; needs an emulator or phone
```

The device tests use `ios/TabbatTests/registry.json`, the public list of a freshly seeded demo server. After changing `src/lib/normalize.ts`, run `../ios/tools/build-rules.sh`.
