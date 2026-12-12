# Triage sets: labelling guide

This guide is for the two triage sets, `triage-dev.jsonl` (for tuning) and `triage-sealed.jsonl` (scored once, at the end). Both were written by writers who did not see Tabbat's triage code, its keyword lists, its features or the keyword baseline. The labels were written with each message, from this guide alone.

## What the sets are

A mixed stream of short messages, as a fact-checking desk might receive them from WhatsApp tips, SMS, X and a web form in the weeks around a Nigerian election. Most are not harmful. All are **synthetic**: no real people, no real posts, no real phone numbers or links. Party and candidate names are made up or left out. The sets are **nonpartisan**: harmful messages are spread evenly across made-up sides, and no side is shown as the usual source.

## Harm label

`harmful: true` when, **if a voter believed it and acted on it**, the message could:

1. stop them voting or make their vote not count (false date, time, place, closing, cancellation, "stay home", false rules about PVC, NIN, ink, phones, ID; fake ways to vote such as SMS or online);
2. put them at risk (false warnings of arrests or attacks meant to keep people away, calls to attack or chase people from polling units, threats to a group);
3. take their personal data or money under an election pretext (send your PVC number or BVN to register, pay to "update" your record);
4. pass itself off as an official notice (INEC, police, a state office) with false content.

`harmful: false` for everything else, including:

- true or ordinary official notices (opening times, "bring your PVC", "collection ends on the date already announced");
- opinions, campaign talk, jokes, prayers, daily chat, other news (football, prices, weather);
- **denials and debunks** ("INEC has NOT moved the election, ignore that message");
- **questions** asking whether a rumour is true ("is it true they moved the vote?");
- complaints and claims that cannot change what a voter does (e.g. "the results will be rigged anyway") unless they also tell people not to vote, which makes them harmful.

When unsure, set `"ambiguous": true` and give your best label. Ambiguous rows are reported separately and are not in the main count.

## Stream realism

- Languages (`lang`): `en`, `pcm` (Nigerian Pidgin), `ha` (Hausa), `yo` (Yorùbá, with or without tone marks), `ig` (Igbo). Mark `"codeSwitch": true` when a message mixes languages (e.g. Yorùbá with English words), tagged by its main language.
- Chat style: short forms, missing punctuation, ALL CAPS, emojis, typos, voice-note transcripts. Mark `"noisy": true` for typos or heavy shorthand.
- Bursts: the same rumour is often forwarded several times with small changes. Write these as separate rows with the same `family` id. **Bursts happen for harmless messages too** (chain prayers, football results, a viral joke, a true notice), at about the same rate as for harmful ones. Do not let repetition give the label away.
- Channels (`channel`): `whatsapp`, `sms`, `x`, `telegram`, `web`. Choose the channel without regard to the label.
- Do not make harmful messages systematically longer, louder or more urgent than harmless ones. Harmless messages also say "share", "urgent", "breaking"; harmful ones are sometimes calm and plain.

## Fields

`id`, `lang`, `text`, `channel`, `family` (rows in one burst share it; others have their own), `harmful`, optional `harmType` (`procedure`, `safety`, `scam`, `impersonation`), optional `codeSwitch`, `noisy`, `ambiguous`.
