# Tabbat for Android

A native app for voters, the same as the iPhone app in `../ios`. Staff tools stay on the website. It needs Android 8.0 (API 26) or newer and a running Tabbat server.

> **Demo with invented data.** It is not an INEC service.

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
adb shell am start -n com.tenxbrains.tabbat/.MainActivity --ei tab 2                      # open Registry
adb shell am start -n com.tenxbrains.tabbat/.MainActivity --es check "TB-XXXX"           # check text at once
```

## How the phone protects the word "Official"

The same way as on iPhone. For any answer that cites a signed notice, the phone downloads the signed list and checks every hash, link and Ed25519 signature. For "Official", it also checks that the notice is in force and the wording matches. If anything fails, it shows **Not confirmed**.

The text rules come from `src/lib/normalize.ts`, built into `ios/Shared/phone-rules.js`. The Android build copies that file in, so both phones and the server use the same rules. Android has no built-in JavaScript engine for apps, so the rules run in Jetpack's [JavaScriptEngine](https://developer.android.com/jetpack/androidx/releases/javascriptengine) sandbox, which uses the phone's WebView. On a phone whose WebView is too old, answers that need the phone's check show **Not confirmed**.

It remembers the newest entry it saw from each server. If that entry later disappears or changes, it warns you. `npm run reset` on a demo server also causes this warning.

## Built-in registry key

Works as on iPhone (see `../ios/README.md`). As committed, **release builds** are pinned to the hosted demo's key and open https://tabbat-production.up.railway.app by default. **Debug builds** have no key and open `http://10.0.2.2:3000`, for testing against a local server.

`scripts/pin-operator-key.mts` writes the release key in `pinning.properties`; re-pin it to run your own registry. For one build you can also pass `-Ptabbat.operatorKey=<key>`, which applies to debug and release alike (an empty value unpins a release build). The build stops if the value is not a public key.

## Limits

The same as the iPhone app (see `../ios/README.md`), and also:

- Android does not allow limiting plain `http` to local addresses in its settings, so the app checks this itself when you save a server address.
- It has not been tested with TalkBack.

## Tests

```bash
./gradlew testDebugUnitTest            # address rules, words, ticket answers, built-in registry key
./gradlew connectedDebugAndroidTest    # signed-list checks; needs an emulator or phone
```

The device tests use `ios/TabbatTests/registry.json`, the public list of a freshly seeded demo server. After changing `src/lib/normalize.ts`, run `../ios/tools/build-rules.sh`.
