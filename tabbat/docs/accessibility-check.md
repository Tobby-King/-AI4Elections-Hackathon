# Accessibility check

## Second check, 9 December 2026

Goal: WCAG 2.1 level AA on the web app (WCAG is the common standard for accessible web pages). This was an automated check plus code reading, not a full audit by a disabled user.

### How

- **axe-core 4.14** (an automated accessibility checker), run in headless Google Chrome on a local build with synthetic data. Rules: WCAG 2.0 and 2.1 A and AA, plus axe's best practices.
- Pages: Home, Check, Phone, Social, Review, Issuers, Registry, Dashboard, Ask, Monitoring, Transparency. Light and dark. 1440 and 390 pixels wide. Review, Issuers and Monitoring also signed in with the demo accounts.
- Check page with each of the five sample messages answered (official, altered, outdated, fact-checked in Pidgin, in review). Social with a post sent to Tabbat.
- Keyboard: tabbed through the Check page and noted the focus ring on every stop.
- Colour: `npx tsx scripts/contrast.ts` works out the contrast ratio of every text colour on every surface, from the colours in `src/app/globals.css`. `tests/contrast.test.ts` fails if a text colour drops below 4.5:1 on a solid surface, in light or dark.
- Code reading for labels on form fields, alt text, `lang` on text in other languages, and live regions.

axe is not part of the app. It was loaded from a copy already on the computer; nothing was added to the app's packages.

### Found and fixed

| Fault | Fix |
|---|---|
| Home: answer chips 3.5 to 4.5:1 (light) and 4.1:1 (dark). | Text colours on a white or dark chip: 5.9:1 or more. |
| Home: headings jumped from level 1 to 3. | Level 2, same look. |
| The demo notice and the top bar were outside any landmark (a named page area screen readers can jump to). | The notice is a labelled aside; the top bar is a header. |
| Ask page: "Skip to content" had no target. | The main area has the target. |
| Button names that did not contain their visible words (phone keys, Ask Tabbat, Repost, Like, the Ask Tabbat logo). Voice control users say what they see. | Names now include the visible words. |
| Registry: buttons hidden inside a picture. | Plain boxes; the entry list does the same by keyboard. |
| Spread graph: posts you can tab to sat inside a picture. | It is a group now. |
| Labels on plain boxes, which screen readers may skip (phone screen, widget totals, loading boxes, scores, badges). | Each has a role, or hidden text. Totals read the final number, not the count-up. |
| An answer card was a live region added at the same moment as its text, so many screen readers would say nothing, or read the whole card. | Each check has a status line from the start. It reads the answer word and headline when the answer appears, in the answer's language. |
| Text boxes showed focus with a faint glow. | A solid ring in the accent colour (5.3:1 or more in light, 14:1 or more in dark). |

### Result

After the fixes, axe found no violations in the states above, except two that are accepted:

- The word TABBAT on the drawn phone (2.43:1). It is a logo; WCAG does not ask logos to meet contrast. It is hidden from screen readers.
- Two posts in the spread graph show a symbol (𝕏, ◍) that is not in their spoken name, which gives the full platform name instead. The List button shows the same posts as plain text.

axe also lists items it cannot decide, mostly text on gradients and see-through tiles. These were not measured one by one.

### Already in place (checked by reading the code)

- Every text field has a label (visible or screen-reader only). Icon buttons have names. Icons are hidden from screen readers.
- No `<img>` without alt text; the app draws its pictures with SVG marked as decoration or named.
- The page is `lang="en"`. Text in Pidgin, Hausa, Yorùbá or Igbo is marked with its own `lang`, so a screen reader can change voice.
- Language pickers say "AI draft, not yet reviewed" under each language a native speaker has not checked.

### Still to do

- Everything under "Needs a real person" below still applies.
- Not checked this time: 200% zoom, the Display settings (larger text, more contrast), Reduce Motion, and the open menus and dialogs. The first check covered them.
- axe finds about a third to a half of real problems. A screen reader test with real users is still needed.

## First check, 3 December 2026

Checked by program in desktop Google Chrome, on a local copy with synthetic data. Screenshots were also looked at. This is not a full WCAG audit.

### What was checked

- All 10 pages: Check, Phone, Social, Review, Issuers, Registry, Dashboard, Ask, Monitoring, Transparency.
- Dark and light, at 1440 and 390 pixels wide, signed out. Review, Issuers and Monitoring also signed in.
- All five answers (official, altered, outdated, fact-checked, in review), a code alone and an unknown code. English in both themes. Yoruba, Hausa, Igbo and Pidgin at 390 pixels, light.
- Text contrast, worked out from the colours on the page: at least 4.5:1, or 3:1 for large text.
- Names of buttons and fields, heading order, sideways scrolling, size of touch targets, console errors.
- Keyboard: 20 runs (10 pages, two widths), up to 70 stops each. Dialogs: focus goes in, stays in, and returns.
- 200% zoom (720 pixels wide), 320 pixels wide, and the Extra large text setting at 390 pixels.
- No connection, slow network, and Reduce Motion.

### Faults found and fixed

| Fault | Fix |
|---|---|
| A code in a Social Feed reply looked like it would be checked. The post above is checked instead. | A short note says so, before and after sending. It links to a check of the code itself. |
| USSD cut off the line telling people to compare the text. | The line now always fits. Long notice text is cut instead. |
| Yoruba and Igbo tone marks sat beside letters with a dot below. | A corrected copy of Space Grotesk, stored in the app. |
| Focus did not enter the More and Display dialogs, so it could leave them. Typing in a dialog could move the focus. | The dialog now takes and keeps the focus. |
| "Skip to content" did not move the focus. | It does now. |
| Focus rings were cut off in the More list, and weak in the new-post box. | Rings are drawn inside, and the box has an outline. |
| With no connection, Social showed errors, sign-in waited for ever and the Dashboard threw an error. | Each says there is no connection or tries again. |
| Contrast: green pills 4.29, medium label 4.42, small grey text 4.49. | Colours changed slightly. |
| The voter answer box in Review had no name. | Named. |
| Headings jumped from level 1 to 3. | Level 2 used. |
| Touch targets of 32 to 42 pixels on phones. | Most are now 44 pixels on touch screens. |
| A 401 error in the console on every page when signed out. | Gone. |
| Some scrolling ignored Reduce Motion. | It now follows it. |
| Answers in other languages were not marked with their language. | Marked, so a screen reader can change voice. |

### Result after the fixes

No measured contrast failure, sideways scrolling, unnamed control or console error remained in the checked states. Items the program flagged and a person should know about:

- The word TABBAT on the drawn phone measures 2.44:1. It is a logo for decoration and is hidden from screen readers.
- Dots in the spread graph are smaller than 24 pixels. The List button shows the same posts.
- The bottom bar covers nothing at the end of a page at 390 pixels.
- The rare letter m̀ still shows its mark to one side.
- Small labels on an answer card stay in English.

## Needs a real person

- A screen reader: VoiceOver, TalkBack and NVDA.
- Real phones: a cheap Android and an iPhone, in sunlight, with the on-screen keyboard open.
- Firefox and Safari.
- Voice control, switch control and Windows high contrast mode.
- Native speakers for Yoruba, Hausa, Igbo and Pidgin.
- People with low vision or little reading practice.
