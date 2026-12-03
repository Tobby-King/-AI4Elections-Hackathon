# Safety and limitations

## Design rules
1. Only cryptography can say "official". Only a human fact-checker can say "false".
2. The four voter answers are fixed: verified official; altered or outdated official message; matches a published fact-check; not verified, sent to fact-checkers. There is no automated "fake" label.
3. Public posts on X are either signed proof or a verdict approved by a named reviewer. Every post is logged.
4. Tabbat tracks claims, never accounts or people.

5. Monitoring follows neutral voting topics only. Live search is off by default and no account details are stored (see [monitoring.md](monitoring.md)).

## Data
No phone numbers, names, chat IDs or IP addresses are stored. A checked message is hashed for lookup. Unverified messages are stored as redacted text for review and deleted after 30 days (configurable). Transparency counts under 5 are hidden.

## Known limitations
- All data is synthetic; nothing has been measured on real traffic.
- Signed provenance only helps once issuers adopt it. Until then most messages fall to layers 2 and 3.
- Image, audio and video messages (including cloned voices) are out of scope for the prototype. Voice notes are a stretch goal.
- Non-English answer strings are drafts awaiting native-speaker review (see language-review.md).
- Demo keys sit on the server; a shared demo passcode protects the consoles.
- The JSON store suits a prototype, not national load.

## Rules compliance
Synthetic and public data only, clearly labelled. No contact with live INEC systems. The X integration runs on a simulated feed and a test account. No realistic deepfakes are created.
