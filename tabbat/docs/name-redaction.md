# Name redaction: what it catches and what it misses

Code: `src/lib/names.ts`, called by `redact()` in `src/lib/tabbat.ts` before a message is stored in the review queue, and on monitoring post text and titles. Tests: `tests/names.test.ts`.

## What it does

- Replaces common Nigerian first names and surnames with `[name]`: about 300 names, in Yorùbá, Igbo, Hausa and Fulani, Edo, Efik and Ibibio, Ijaw, Tiv, Urhobo, Kanuri and Nupe. Tone marks are ignored (`Adébáyọ̀` = `Adebayo`). A name must start with a capital letter.
- Also removes the next capitalised word after a listed name, which is usually a surname (`Chinedu Smith` → `[name]`), unless it is a place word such as Street, Ward or State.
- Removes up to three capitalised words after a title: Mr, Mrs, Ms, Miss, Dr, Chief, Alhaji, Alhaja, Hajia, Mallam, Pastor, Imam, Oga, Madam, Mama, Baba and others (`Alhaji Dantata` → `Alhaji [name]`).
- Keeps public figures that rumours are about, because removing them would hide the claim: the main 2023 candidates and running mates, the INEC chairman (current and previous), a few governors and well-known names. The list is `PUBLIC_FIGURES` in the code.
- A different name makes a different ticket: the removed name is kept only as a keyed hash, the same way removed phone numbers are.

It is a word list, not a trained model. It does not understand the sentence.

## Check set

There is no real data with names in this repository: the 722 synthetic challenge texts (claims, incident reports, FAQ) contain no personal names, and the redaction changes none of them, so they say nothing about recall. The only check is a small hand-written set in `tests/names.test.ts`, written by us while writing the code. It is not a held-out test, and the numbers below are not an accuracy estimate.

| Set | Count | Result |
|---|---|---|
| Messages with a private person's name | 17 | 17 removed as expected |
| Messages without one (public figures, places, Yorùbá, Igbo and Hausa words that are also names) | 12 | 12 unchanged |
| Known misses (kept as tests) | 5 | not removed |
| Known wrong removals (kept as tests) | 2 | removed |

## Known misses (names that get through)

- **Names not on the list**, with no title before them: `John Smith`, most nicknames, rarer names from every language.
- **Lower-case names**: `chinedu okafor sent this`. Many forwarded messages are typed in lower case.
- **Short names that are also everyday words**, left out on purpose: Ade (crown), Ayo (joy), Ola (wealth), Ọjọ (day), Ọba (king), Ife, Oye, Bola, Obi (heart), Eze (king), Igwe, Agu, Uche (mind), Ike, Chi, Chukwu, Nwa, Sani (to know, in Hausa), Ali, and English word-names such as Blessing, Grace, Joy, Peace, Faith, Sunday, Goodluck. One of these right after a listed name or a title *is* removed (`Nkechi Eze` → `[name]`).
- **Office titles** (Prof, Hon, Gov, Sen, President) do not trigger removal, because they usually name public officials. A private person called "Hon. Musa" still loses "Musa", which is on the list.
- **Addresses, voter card numbers and other identifiers** are not touched by this code.

## Known wrong removals

- **A public figure called by one listed name**, for example the INEC chairman as just "Yakubu", or a governor not on the public-figure list. The claim then reads "[name] said …", and the reviewer loses who said it.
- **Places named after people**: `Musa Yar'Adua Way` → `[name] Way`, `Lawal Street` → `[name] Street`. The place word stays, so the reviewer can still tell it was a road.
- **Religious names**: "Prophet Muhammad" and "Annabi Muhammad" are kept, but other forms ("Muhammadu" alone) are removed.
- A listed name at the start of a sentence that means something else in context. We found none in our own texts, but did not test widely.

## What would make it better

A named-entity model tested on real, consented Nigerian messages in all five languages, with a held-out set and native-speaker review; a reviewer-editable public-figure list; and address and voter-card patterns.
