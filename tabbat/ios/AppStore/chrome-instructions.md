Set up the iPhone app "Tabbat" for internal TestFlight on Apple's websites. Work only in the Apple Developer team with Team ID **FKYJ4GTYMV**. Do the parts in order and report back at the end.

## Rules

- Use team FKYJ4GTYMV only. On every site, check the team name in the top-right team menu, or the Team ID under developer.apple.com → Account → Membership details. If you can't confirm it, stop and ask me.
- Don't change, delete or revoke anything that already exists: other apps, identifiers, keys, certificates or profiles.
- Don't submit anything for App Review, don't add external testers, and don't accept any agreement or terms. If a page asks for one of these, stop and ask me.
- If Apple asks for a password, a two-factor code or a passkey, stop and ask me to do it.
- Never open, copy, paste or upload the contents of a .p8 key file. Only download it.
- If something already exists with the exact value below, don't create a duplicate. Say "already existed" and move on.

## Part 1: App Group (developer.apple.com/account/resources/identifiers)

1. Click **+**, choose **App Groups**, then Continue.
2. Description: `Tabbat shared settings`. Identifier: `group.com.tenxbrains.tabbat`.
3. Continue, then Register.

## Part 2: two App IDs (same page)

Do this twice: **+** → **App IDs** → **App** → Continue.

| | First | Second |
|---|---|---|
| Description | `Tabbat` | `Tabbat Share` |
| Bundle ID (Explicit) | `com.tenxbrains.tabbat` | `com.tenxbrains.tabbat.share` |

For each one, tick **App Groups** under Capabilities and nothing else, then Continue and Register. Then open the new App ID, click **Configure** next to App Groups, tick `group.com.tenxbrains.tabbat`, Continue, and Save. If Save asks to confirm a change, confirm.

## Part 3: app record (appstoreconnect.apple.com → Apps)

1. Click the blue **+**, then **New App**.
2. Fill it in exactly:
   - Platforms: **iOS**
   - Name: `Tabbat: Check Election Messages`. If it's taken, try `Tabbat Election Checker`, then tell me which one worked.
   - Primary Language: **English (U.K.)**
   - Bundle ID: **com.tenxbrains.tabbat**. If it isn't listed, wait 2 minutes and reload.
   - SKU: `TABBAT-IOS-01`
   - User Access: **Full Access**
3. Click Create. Don't fill in anything else on the app page.
4. Write down the **Apple ID** number shown under App Information. It's the app's number, not a person's.

## Part 4: upload key (appstoreconnect.apple.com → Users and Access → Integrations → App Store Connect API)

1. Under **Team Keys**, write down the **Issuer ID** at the top of the page.
2. Look for an active key with the **Admin** or **App Manager** role. Write down its name and **Key ID**. Don't download or revoke it.
3. Create a new key only if no active Admin or App Manager key exists:
   - Click **+**. Name: `Tabbat upload`. Access: **App Manager**. Generate.
   - Click **Download** once. The file `AuthKey_<KeyID>.p8` goes to Downloads, and Apple allows only one download.
   - Write down the new Key ID.

## Part 5: report back to me

Reply with a short list:

- Team name and Team ID you confirmed
- For the App Group, both App IDs and the app record: created, already existed, or failed (with the exact error text)
- The app name that was accepted, and the app's Apple ID number
- The Issuer ID, the Key ID to use, and whether a new .p8 was downloaded (file name only)
- Anything that asked for my sign-in, two-factor code or agreement

Stop after Part 5. The build upload runs on the Mac.

---

## Later, only when I ask: TestFlight testers (after the build is uploaded)

1. App Store Connect → Apps → Tabbat → **TestFlight**. Wait until the build shows **Ready to Test**. Processing can take 10–30 minutes.
2. If the build shows **Missing Compliance**, answer **None of the algorithms mentioned above** (it uses only Apple's standard HTTPS and signature checks).
3. Under **Internal Testing**, click **+** to make a group named `Tabbat team`, and turn on automatic distribution.
4. Add the testers I name. Each must already be a user on the App Store Connect team.
5. In the build's **Test Details**, paste this into What to Test:

> Tabbat is a hackathon prototype with invented notices. It is not an INEC service. The date 20 February 2027 is not the real election date.
> Before testing, start the Tabbat server on a Mac (`npm run dev` in the tabbat folder). Then, in the app, open Settings and enter the Mac's address on the same Wi-Fi, for example http://192.168.1.4:3000.
> Try: paste a signed notice, change one word and check again, check a code like TB-K4Z3, share text from another app to Tabbat, and verify the Registry.
