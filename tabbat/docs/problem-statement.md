# Problem statement

**Project:** Tabbat | **Team:** 10x Brains | **Track:** 1, AI and Trustworthy Electoral Information
**Brief:** 1C provenance, 1B claim matching and 1A claim triage, from [the Track 1 brief](../../docs/01_technical_briefs/track1_information_integrity.md)

## Who we serve

- **Voters** who get forwarded election messages, in any of five languages, on a smartphone or a phone.
- **Fact-checkers** who must choose what to read first.
- **Bodies that send notices** (an electoral body, observers, newsrooms) and need people to know which messages are theirs.

## The pain

A forwarded message loses its sender. The voter sees words on a screen and cannot tell who wrote them.

Three kinds of message are hard to tell apart:

1. A real notice.
2. A real notice with one thing changed, such as the date or place.
3. An old real notice shared again after it stopped being true.

Someone who believes the wrong one may stay home or go to the wrong place. A fact-checker sees the same rumour many times, in different words and languages.

## What we built

A voter pastes or sends a message. Tabbat tries three steps in order:

1. **Was it signed?** Tabbat looks for the notice in a public list of signed notices. It shows what changed if the copy differs.
2. **Was it already fact-checked?** If yes, it shows that answer with its source.
3. **Neither?** It says "not verified", gives a ticket and sends the message to people.

Only a signature can say "official". Only a person can say "false".

## What we do not claim

- Every notice, post and fact-check in the demo is invented, and the election date is not the real one. 35 real fact-checks by named outlets are prepared but switched off until an outlet gives written permission. No real issuer uses Tabbat, and nobody has endorsed it.
- We have not measured this problem with real voters or fact-checkers. The needs above come from the brief and our own reasoning.
- The claim matcher is a helper, not a check. On the third sealed test (240 AI-written texts, run once on 11 December 2026) it found 102 of 150 known claims (68.0% recall, 95% range 60–75%), and 102 of its 104 answers were right (98.1% precision, 93–99%). Reworded and chat-style claims are now often found for the 45 newer fact-checks, but the 8 original ones are still mostly missed and Yorùbá is weakest (53.3%). The 45 newer fact-checks were drafted by AI, so voters get no verdict from them until two people approve them: on the fourth sealed test (320 texts, run once on 12 December 2026) voters were shown 6 verdicts, all right, with 3.2% recall. Previous run (second sealed test, 9 December): 15.6% recall, 100% precision. Sources: [evaluation-final3.md](evaluation-final3.md), [evaluation-final4.md](evaluation-final4.md)
- Edited notices wrongly called "official" are fixed for the tested cases (0 of 717 tampered copies on a sealed set, run once on 12 December 2026). That does not prove every edit is caught. See [safety-and-limitations.md](safety-and-limitations.md).
- This is a prototype. It is not approved for a real election.
