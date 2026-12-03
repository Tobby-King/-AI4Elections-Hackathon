# Accessibility check

Date: 3 December 2026. Checked by program in desktop Google Chrome, on a local copy with synthetic data. Screenshots were also looked at. This is not a full WCAG audit.

## What was checked

- All 10 pages: Check, Phone, Social, Review, Issuers, Registry, Dashboard, Ask, Monitoring, Transparency.
- Dark and light, at 1440 and 390 pixels wide, signed out. Review, Issuers and Monitoring also signed in.
- All five answers (official, altered, outdated, fact-checked, in review), a code alone and an unknown code. English in both themes. Yoruba, Hausa, Igbo and Pidgin at 390 pixels, light.
- Text contrast, worked out from the colours on the page: at least 4.5:1, or 3:1 for large text.
- Names of buttons and fields, heading order, sideways scrolling, size of touch targets, console errors.
- Keyboard: 20 runs (10 pages, two widths), up to 70 stops each. Dialogs: focus goes in, stays in, and returns.
- 200% zoom (720 pixels wide), 320 pixels wide, and the Extra large text setting at 390 pixels.
- No connection, slow network, and Reduce Motion.

## Faults found and fixed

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

## Result after the fixes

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
