Set up internal TestFlight testing for the app "Tabbat Election Checker" (Apple ID 6843268350) in App Store Connect, team **FKYJ4GTYMV** (Oluwatobi Olatunji). Report back at the end.

## Rules

- Before anything else, check that the team menu shows Oluwatobi Olatunji, team FKYJ4GTYMV. If it doesn't, stop and ask me.
- Don't touch any other app. Don't submit for App Review, don't create external groups or public links, and don't accept any agreement. If a page asks for one of these, stop and ask me.
- Don't invite new people to the team and don't change anyone's role. Use only users who are already in the team.
- If Apple asks for a password, a two-factor code or a passkey, stop and ask me to do it.

## Steps

1. Go to appstoreconnect.apple.com → Apps → **Tabbat Election Checker** → **TestFlight**.
2. Find the builds for version 0.1.0. Each build needs to show **Ready to Test**. If one shows **Missing Compliance**, open it and answer that the app uses **None of the algorithms mentioned above**. It uses only Apple's standard HTTPS and signature checks. If a build is still **Processing**, carry on; the group below will get it when it's done.
3. Under **Internal Testing**, click **+** and create a group named `Tabbat team`. Turn **Enable automatic distribution** on, so every new build goes to the group.
4. Open the group, click **+** next to Testers, and tick **every user listed**. These are the users already in the team. Click Add.
5. For each build that is **Ready to Test**, open **Test Details** (What to Test) and paste this exactly:

> Tabbat is a hackathon prototype with invented notices. It is not an INEC service. The date 20 February 2027 is not the real election date.
> Before testing, start the Tabbat server on a Mac (`npm run dev` in the tabbat folder). Then, in the app, open Settings and enter the Mac's address on the same Wi-Fi, for example http://192.168.1.4:3000.
> Try: paste a signed notice, change one word and check again, check a code like TB-K4Z3, share text from another app to Tabbat, and verify the Registry.

   Then Save.

## Report back

- The team you confirmed
- Each build number and its status (Ready to Test, Processing, Missing Compliance answered, or failed)
- Whether the group `Tabbat team` was created and automatic distribution is on
- Tester names added. Leave out email addresses; just say how many were added.
- Whether What to Test was saved, and for which builds
- Anything that asked for my sign-in, two-factor code or agreement
