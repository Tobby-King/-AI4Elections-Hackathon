# 20-minute screen-reader check (VoiceOver and TalkBack)

A short check one team member can run on their own phone or Mac before Demo Day. It covers the first item under "Needs a real person" in [../accessibility-check.md](../accessibility-check.md).

**Nobody has run this check yet.** It is a blank form. Record only what really happened. A team member doing this is **not** the same as testing with blind or low-vision voters: say so when you report it.

This check involves no one else, so it collects no personal data. You may commit the filled-in result table (section 4) to the repo.

## 1. Set-up (3 minutes)

| Device | Turn on | Basic moves |
|---|---|---|
| iPhone | Settings › Accessibility › VoiceOver, or triple-click the side button if the shortcut is set | Swipe right or left: next or previous item. Double-tap: activate. Two-finger swipe up: read all. Rotor (twist two fingers): jump by headings or landmarks |
| Android | Settings › Accessibility › TalkBack | Swipe right or left: next or previous. Double-tap: activate. Swipe down then right: reading controls |
| Mac (Safari) | Cmd + F5 | VO = Ctrl + Option. VO + Right Arrow: next. VO + Space: activate. VO + U: rotor |

Open the live demo: `https://tabbat-production.up.railway.app/check`. Turn the volume up and use the device's default voice.

## 2. Tasks (about 15 minutes)

Do each task **using only the screen reader**: no looking, no tapping on what you see. Close your eyes or turn the screen brightness to zero (iPhone: three-finger triple-tap for Screen Curtain).

| # | Task | Pass if |
|---|---|---|
| T1 | From the top of `/check`, find the box where you paste a message | The box is announced with its label (not just "text field") |
| T2 | Paste or type this message and send it: `INEC don shift election go next week o` | The send button has a spoken name |
| T3 | Wait for the answer | The answer word and headline are read out by themselves, once, without you moving to them |
| T4 | Move through the answer card | You hear the answer word, the reason and the source in a sensible order. Nothing reads as "image" or "button" with no name |
| T5 | Find the link to the source or the fact-check | The link says where it goes (not "click here") |
| T6 | Paste a signed demo notice (from the demo kit) and send it | You hear whether it is Official, Altered or Outdated, and who signed it |
| T7 | Open `/transparency` and jump by headings | Headings are announced and give a sensible outline of the page |
| T8 | Switch the page to Pidgin, Hausa, Yorùbá or Igbo (if your device has a voice for it) and repeat T2–T3 | The voice changes to that language for the answer, or at least does not read it in a broken English accent. Note which |

## 3. If something fails

Write down the exact words you heard (or the silence), the device, the browser and the task number. Do not fix it in the middle of the check. One failure is useful evidence; do not re-run a task until it passes and report only the pass.

## 4. Results (fill in)

| Field | Value |
|---|---|
| Who ran it (first name or GitHub handle) | |
| Date | |
| Device and OS version | |
| Screen reader and browser | |
| Date and time the live demo was opened (Lagos time) | |

| Task | Pass / Fail / Not tried | What you heard (for any fail) |
|---|---|---|
| T1 | | |
| T2 | | |
| T3 | | |
| T4 | | |
| T5 | | |
| T6 | | |
| T7 | | |
| T8 | | |

**Report it as:** "A team member ran a 20-minute VoiceOver/TalkBack check on [device] on [date]: [n] of 8 tasks passed; failures: [list]. This is not a test with blind or low-vision voters."
