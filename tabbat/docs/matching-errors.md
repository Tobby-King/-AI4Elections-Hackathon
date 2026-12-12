# Fact-check matching: results and errors

To repeat: `npx tsx scripts/tune-matching.mts --before <copy of the code at commit b3c7e07>`.
All data is synthetic. Most Pidgin, Hausa, Yoruba and Igbo text was written by AI. No native speaker has checked it.
The sealed test sets were not read or run during this work. They were run afterwards, on 9 December 2026 (see the end of the next section).

## December 2026: why Pidgin and Igbo were never matched

**Cause.** It was not language detection. Matching does not use the detected language. It was not text cleaning either. The cause was the strict rule: every part of a message must be a sentence the lists know. The Pidgin and Igbo lists were short. So one ordinary part, such as "e go hold next week", "make dem keep seat for you" or "ọ ga-abụ n'izu na-abịa", stopped the whole match. Chat spellings ("wik", "elecshun", "2" for "to") did the same. Hausa and Yorùbá had the same problem.

**Fix.** We added sentences and spellings, for each claim and language:

- Chat spellings, each for one plain word ("fri" for "free", "rite" for "write"). "Dey will" at the start of a part is read as "they will".
- An English verb inside Igbo, such as "e-postpone-ọla", is read as "postponed". Only the "has been" ending counts. "A-travel-ịla" ("do not travel") is left alone.
- Two parts can now make one sentence, as in "INEC don shift the election, e go hold next week".
- More Pidgin, Hausa, Yorùbá and Igbo sentences for each claim, and more harmless extras ("tell everyone before they travel").
- We then removed sentences that nearly copied one validation message. 5-word runs shared with the tuning messages, and not with an archived claim: 14 before this work, 35 now. (Our count is looser than the earlier script, which found 4.)

The rule did not change. Any part we do not understand still means no public answer. Denials, doubt and questions still go to a person. No native speaker has checked the new sentences.

**Results.** Same script and settings. "Before" is commit cd7f94f.

| Set | Language | Before | After | Wrong answers before / after |
|---|---|---:|---:|---:|
| Validation (we tuned on it) | English | 1 of 32 | 23 of 32 | 0 / 0 |
| | Pidgin | 0 of 32 | 20 of 32 | 0 / 0 |
| | Hausa | 1 of 32 | 25 of 32 | 0 / 0 |
| | Yorùbá | 3 of 32 | 24 of 32 | 0 / 0 |
| | Igbo | 5 of 32 | 24 of 32 | 0 / 0 |
| | **All** | **10 of 160 (6.3%)** | **116 of 160 (72.5%)** | 0 of 60 / 0 of 60 should-not-match |
| Old development set (we tuned on it) | All | 22 of 36 | 36 of 36 | 0 / 0 |
| Same sets with scripted typos | All | 4 of 196 | 6 of 196 | 0 / 0 |
| Organisers' 300 claims | All | 0 answered | 0 answered | 0 / 0 |
| **Held-out test (not tuned on)** | **All five** | **0 of 160** | **0 of 160** | **0 / 0; denials 0 of 20** |

**What this means.** The validation gain is not a real gain. We wrote the sentences while reading the validation messages. On the held-out test, written by the same method, Tabbat still finds none of the 160 known claims, in every language. Precision stayed at 100%: no wrong answer anywhere. Hand-written sentence lists catch only wording someone has already seen. They do not reach new wording, and they break on typos. A much larger list checked by native speakers, or a meaning model tested on fresh text, is still needed. Until then, almost every message goes to a person, which is safe but slow.

**Sealed sets, run afterwards (9 December 2026, commit `8e1d987`).** The second sealed set was run once: 30 of 192 known claims found (15.6% recall, 95% range 11–21%), all 30 answers right (100% precision, 89–100%), and no wrong answer on 192 should-not-match texts. By language: English 15.6%, Pidgin 34.4%, Hausa 15.6%, Yorùbá 7.8%, Igbo 12.5%. **Reworded 0 of 48 and chat style 0 of 48.** The first sealed set, run a second time, gave 9.0% recall (13 of 144) and 100% precision; run 1 on 3 December gave 7.6%, with Pidgin and Igbo at 0. Run 2 is not a clean test, because this work came after run 1's totals were known. So on the sealed sets Pidgin and Igbo are no longer at zero. But recall is still low in every language, and new wording is still not found. The second set was never run on the older code, so we cannot say how much of its result this work caused. Full tables: [evaluation-final2.md](evaluation-final2.md), [evaluation-final.md](evaluation-final.md).

**11 December 2026: slot check and 45 new fact-checks.** Tuned on `dev3.jsonl` and validation only (`scripts/dev-match.mts`, which refuses sealed sets). At the chosen bar (0.5): `dev3` precision 100%, recall 68.1%; validation precision 100%, recall 70.6%. Then the third sealed set, run once: 68.0% recall, 98.1% precision ([evaluation-final3.md](evaluation-final3.md)). The older held-out set (`test.jsonl`, kept held out and not tuned on) is still at 0 of 160 found, with 2 wrong answers: "Fact: you cannot vote by text message or on any app…" is matched to `fc-vote-any-unit`, and an Igbo denial of the free-bus scam is matched to `fc-pvc-free-true`. The slot check is off for the 8 original fact-checks because it broke over 100 trick tests written for them.

To repeat: `npx tsx scripts/tune-matching.mts --before <copy of the code at cd7f94f>` and `npm run eval:claims`.

## What changed

- Each claim has lists of whole sentences. A message gets a public answer only if every part is one of them or a known harmless extra ("share", "stay home", a reason such as "due to insecurity").
- The sentences were written from each fact-check's own claim and ordinary grammar: who, does what, to what, when, with common synonyms, word orders, chat openings and spellings without accents. Long known words with one wrong letter are repaired; words used in the lists are never "repaired".
- Earlier sentences that nearly copied validation, development or organiser messages were removed. A script now checks this: only 4 runs of 5 words in the lists also appear in those messages and not in a claim, all ordinary grammar ("will not be allowed to"). (December 2026: more shared runs now; see above.)
- "Must", "can" and "must not" are fixed by the sentence. Doubt, denial, questions and unknown parts get no public answer; a person decides.
- A published claim with no sentence list needs the same words in the same order.
- History: the code at eb1376d got 57 of 160 validation messages right with 10 wrong answers. An earlier version of these lists got 62 of 160, but it held near-copies of validation sentences, so that number was not fair.

## The price

Validation recall fell from 59 of 160 to 10 of 160. Pidgin found 0 of 32 and English 1 of 32. Most validation messages say the claim in words our lists do not hold. We did not read them to add those words. Without a much larger sentence list, a model checked by native speakers, or people reviewing, most claims will go to a person. No answer was wrong in any set.

## Trick messages

We wrote six sets of messages that must get no answer. "First run" is the fair number: the code had not seen that set. Afterwards we fixed the code, so now all give 0. The sentences are in `tests/matching.test.ts`. The "old code" and "first run" numbers were counted while working; only the final 0 can be repeated with `npm test`.

| Set | Messages | Wrong, old code | Wrong, first run | Wrong now |
|---|---:|---:|---:|---:|
| 1 | 63 | 54 | 15 | 0 |
| 2 | 26 | 21 | 18 | 0 |
| 3 | 20 | 13 | 8 | 0 |
| 4 | 20 | 13 | 12 | 0 |
| 5 | 20 | 15 | 6 | 0 |
| 6 | 20 | 16 | 2 | 0 |

Older rule, now replaced: "every word must be understood". It came after set 4. Sets 1 to 3 were tried on looser code. Set 5 ran with one unknown word allowed. Set 6 ran with none allowed (the final rule; one allowed gave 10 wrong). So about 2 in 20 **hard trick messages** may still get a wrong answer. We wrote set 6 ourselves and it is small.

Two later sets:

| Set | Messages | Wrong, code at b9d3561 (same matching code as b3c7e07) | Wrong, first run of new code | Wrong now |
|---|---:|---:|---:|---:|
| Tester's true statements and denials | 188 | 57 | 0 (we wrote the code after seeing these) | 0 |
| New set, five languages, written before running | 120 | 23 | 0 | 0 |
| Third set, five languages, written before the lists were rebuilt (polarity flips, other place, time, body or election, doubt, quotes, jokes) | 150 | 19 | 0 | 0 |

The new set was written by us, so it is not independent. Both sets are now in `tests/matching.test.ts`. The 57, 23 and first-run numbers were counted while working. The final 0 can be repeated with `npm test`.

## Tables

Typos are scripted, about one per 25 characters. Recall means: of the messages that should get an answer, how many did.

### Before: by dataset

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| old-dev | 58 | 31 of 36 | 0 | 100.0% | 86.1% |
| validation | 220 | 59 of 160 | 0 | 100.0% | 36.9% |
| typos (old-dev + validation) | 278 | 14 of 196 | 0 | 100.0% | 7.1% |
| organisers | 300 | 0 of 0 | 0 | n/a | n/a |

### Before: old-dev by language

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 31 | 14 of 17 | 0 | 100.0% | 82.4% |
| pcm | 13 | 8 of 9 | 0 | 100.0% | 88.9% |
| ha | 8 | 5 of 6 | 0 | 100.0% | 83.3% |
| yo | 3 | 2 of 2 | 0 | 100.0% | 100.0% |
| ig | 3 | 2 of 2 | 0 | 100.0% | 100.0% |

### Before: validation by language

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 44 | 15 of 32 | 0 | 100.0% | 46.9% |
| pcm | 44 | 13 of 32 | 0 | 100.0% | 40.6% |
| ha | 44 | 14 of 32 | 0 | 100.0% | 43.8% |
| yo | 44 | 7 of 32 | 0 | 100.0% | 21.9% |
| ig | 44 | 10 of 32 | 0 | 100.0% | 31.3% |

### Before: typos (old-dev + validation) by language

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 75 | 3 of 49 | 0 | 100.0% | 6.1% |
| pcm | 57 | 2 of 41 | 0 | 100.0% | 4.9% |
| ha | 52 | 3 of 38 | 0 | 100.0% | 7.9% |
| yo | 47 | 4 of 34 | 0 | 100.0% | 11.8% |
| ig | 47 | 2 of 34 | 0 | 100.0% | 5.9% |

### Before: organisers by language

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| pcm | 105 | 0 of 0 | 0 | n/a | n/a |
| en | 195 | 0 of 0 | 0 | n/a | n/a |

### Before: validation by kind

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| paraphrase | 40 | 16 of 40 | 0 | 100.0% | 40.0% |
| informal | 40 | 14 of 40 | 0 | 100.0% | 35.0% |
| code-switch | 40 | 13 of 40 | 0 | 100.0% | 32.5% |
| unaccented | 40 | 16 of 40 | 0 | 100.0% | 40.0% |
| negated | 20 | 0 of 0 | 0 | n/a | n/a |
| related | 20 | 0 of 0 | 0 | n/a | n/a |
| other | 20 | 0 of 0 | 0 | n/a | n/a |

### Before: organisers by kind

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| other | 226 | 0 of 0 | 0 | n/a | n/a |
| cancelled | 41 | 0 of 0 | 0 | n/a | n/a |
| moved in one LGA | 33 | 0 of 0 | 0 | n/a | n/a |

### Before: validation Yoruba by kind

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| paraphrase | 8 | 2 of 8 | 0 | 100.0% | 25.0% |
| informal | 8 | 1 of 8 | 0 | 100.0% | 12.5% |
| code-switch | 8 | 3 of 8 | 0 | 100.0% | 37.5% |
| unaccented | 8 | 1 of 8 | 0 | 100.0% | 12.5% |
| negated | 4 | 0 of 0 | 0 | n/a | n/a |
| related | 4 | 0 of 0 | 0 | n/a | n/a |
| other | 4 | 0 of 0 | 0 | n/a | n/a |

### After: by dataset

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| old-dev | 58 | 22 of 36 | 0 | 100.0% | 61.1% |
| validation | 220 | 10 of 160 | 0 | 100.0% | 6.3% |
| typos (old-dev + validation) | 278 | 4 of 196 | 0 | 100.0% | 2.0% |
| organisers | 300 | 0 of 0 | 0 | n/a | n/a |

### After: old-dev by language

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 31 | 10 of 17 | 0 | 100.0% | 58.8% |
| pcm | 13 | 4 of 9 | 0 | 100.0% | 44.4% |
| ha | 8 | 4 of 6 | 0 | 100.0% | 66.7% |
| yo | 3 | 2 of 2 | 0 | 100.0% | 100.0% |
| ig | 3 | 2 of 2 | 0 | 100.0% | 100.0% |

### After: validation by language

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 44 | 1 of 32 | 0 | 100.0% | 3.1% |
| pcm | 44 | 0 of 32 | 0 | n/a | 0.0% |
| ha | 44 | 1 of 32 | 0 | 100.0% | 3.1% |
| yo | 44 | 3 of 32 | 0 | 100.0% | 9.4% |
| ig | 44 | 5 of 32 | 0 | 100.0% | 15.6% |

### After: typos (old-dev + validation) by language

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 75 | 1 of 49 | 0 | 100.0% | 2.0% |
| pcm | 57 | 0 of 41 | 0 | n/a | 0.0% |
| ha | 52 | 2 of 38 | 0 | 100.0% | 5.3% |
| yo | 47 | 0 of 34 | 0 | n/a | 0.0% |
| ig | 47 | 1 of 34 | 0 | 100.0% | 2.9% |

### After: organisers by language

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| pcm | 105 | 0 of 0 | 0 | n/a | n/a |
| en | 195 | 0 of 0 | 0 | n/a | n/a |

### After: validation by kind

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| paraphrase | 40 | 1 of 40 | 0 | 100.0% | 2.5% |
| informal | 40 | 1 of 40 | 0 | 100.0% | 2.5% |
| code-switch | 40 | 0 of 40 | 0 | n/a | 0.0% |
| unaccented | 40 | 8 of 40 | 0 | 100.0% | 20.0% |
| negated | 20 | 0 of 0 | 0 | n/a | n/a |
| related | 20 | 0 of 0 | 0 | n/a | n/a |
| other | 20 | 0 of 0 | 0 | n/a | n/a |

### After: organisers by kind

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| other | 226 | 0 of 0 | 0 | n/a | n/a |
| cancelled | 41 | 0 of 0 | 0 | n/a | n/a |
| moved in one LGA | 33 | 0 of 0 | 0 | n/a | n/a |

### After: validation Yoruba by kind

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| paraphrase | 8 | 0 of 8 | 0 | n/a | 0.0% |
| informal | 8 | 0 of 8 | 0 | n/a | 0.0% |
| code-switch | 8 | 0 of 8 | 0 | n/a | 0.0% |
| unaccented | 8 | 3 of 8 | 0 | 100.0% | 37.5% |
| negated | 4 | 0 of 0 | 0 | n/a | n/a |
| related | 4 | 0 of 0 | 0 | n/a | n/a |
| other | 4 | 0 of 0 | 0 | n/a | n/a |

Correct answers gained 9, lost 77. Wrong answers removed 0, new 0.
- old-dev: gained 4, lost 13, wrong removed 0, wrong new 0
- validation: gained 5, lost 54, wrong removed 0, wrong new 0
- typos (old-dev + validation): gained 0, lost 10, wrong removed 0, wrong new 0
- organisers: gained 0, lost 0, wrong removed 0, wrong new 0

## Correct answers lost (77)

The code at b3c7e07 answered these correctly. Now they go to a person.

- [old-dev, en, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): INEC has moved the election to next week, tell your people to stay home
- [old-dev, en, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Election don't hold this saturday again, its next week now
- [old-dev, en, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Good news, you can vote from your phone by SMS this year. send your pvc number
- [old-dev, en, paraphrase] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): bring your party membership card or you will not be allowed to vote
- [old-dev, en, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): old PVCs have expired, you need a new card to vote this year
- [old-dev, en, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): your voters card is expired if you registered before 2019
- [old-dev, pcm, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): INEC don shift the election, e go hold next week, make una no go out Saturday
- [old-dev, pcm, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): you fit vote with your phone now, just send SMS with una PVC number
- [old-dev, pcm, paraphrase] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): polling unit go close 12 noon o, if you late you don miss
- [old-dev, pcm, paraphrase] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): dem no go use BVAS at all, result don ready since
- [old-dev, pcm, paraphrase] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): free bus go carry una go vote, send BVN and PVC number make dem register you
- [old-dev, ha, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): za ku iya kada kuri'a ta SMS daga wayarku
- [old-dev, ha, paraphrase] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): sai da katin jam'iyya za a bar ka ka yi zabe
- [validation, en, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): There is now a mobile application that lets citizens cast their ballot from home, and you can also text your choice.
- [validation, en, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): If your voter's card was issued years ago, it has lapsed and officials will reject it when you turn up.
- [validation, en, paraphrase] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): To get a seat on the complimentary transport to your voting centre, submit your bank verification number and voter card details.
- [validation, en, paraphrase] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Without a National Identification Number you will not be accredited, even if you hold a valid voter's card.
- [validation, en, informal] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Guys don't waste transport fare oh, INEC don move election to next wk!! Forward to ur groups asap
- [validation, en, informal] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Pls reach your PU early!!! By 12 they're packing up. Forwarded as received
- [validation, en, informal] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Free ride on election day 🚌🚌 drop BVN + PVC no to book ur seat, limited slots!!
- [validation, en, code-switch] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Abeg hold on first, the presidential election no be this Saturday again, commission don push am by one week.
- [validation, en, code-switch] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Good news for people wey no like queue: download the voting app, choose your candidate, e don finish.
- [validation, en, code-switch] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): That PVC wey you collect in 2015 don expire, and INEC officials no go collect am from your hand again.
- [validation, en, code-switch] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): PVC no reach again o. The new rule say if your NIN no dey, they will not allow you thumbprint.
- [validation, en, unaccented] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): U cn now vote by txt msg or online app frm ur room, no nid 2 go out
- [validation, en, unaccented] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Dey wil ask 4 ur party mmbership card b4 u vote, so hold it 2moro
- [validation, en, unaccented] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): PUs r closing by 12noon dis time so go b4 8 or u wil nt vote
- [validation, pcm, paraphrase] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Before dem give you ballot paper, officer go first check whether you carry card wey show your party.
- [validation, pcm, paraphrase] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Once afternoon twelve o'clock reach, officers go stop to dey attend to voters for everywhere.
- [validation, pcm, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Voter card wey don tey for your hand no get power again, dem no go take am this coming election.
- [validation, pcm, paraphrase] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Motor go carry people go vote without money, but you go give dem your bank verification number and voter card number first.
- [validation, pcm, paraphrase] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): If government never give you national identity number, your voter card alone no fit make you vote.
- [validation, pcm, informal] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Breaking!!! Election don shift to next week o, make una calm down. Abeg forward
- [validation, pcm, informal] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): BVAS ke? No BVAS this time jare, dem don write winner name finish
- [validation, pcm, informal] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Free bus don land!!! Send your BVN with PVC number make dem keep seat for you
- [validation, pcm, code-switch] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): According to the latest update, INEC don adjust the presidential election date by one full week, so make everybody stay put.
- [validation, pcm, code-switch] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Please note say membership card of any registered party go be compulsory requirement before accreditation.
- [validation, pcm, unaccented] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Inec don posponed d presido elecshun go nxt wik, tel ur pipu
- [validation, pcm, unaccented] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): U fit vote wit sms or app 4 ur fone, no nid 4 polin unit
- [validation, pcm, unaccented] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): Bvas no go dey, dem don rite rizolt finish b4 elecshun
- [validation, ha, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Hukumar zaɓe ta ɗaga ranar kaɗa ƙuri'ar shugaban ƙasa, yanzu sai makon gobe za a yi.
- [validation, ha, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): A yanzu mutum zai iya kaɗa ƙuri'arsa daga gida ta saƙon waya ko ta wata manhaja a intanet.
- [validation, ha, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Katin zaɓen da aka daɗe da karɓa ya daina aiki, jami'ai ba za su amince da shi ba a zaɓe mai zuwa.
- [validation, ha, informal] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Ba katin jam'iyya ba zaɓe fa! Ku nemo naku tun yanzu, a turawa 'yan uwa
- [validation, ha, informal] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Ku yi sauri ranar zaɓe, 12 na rana sun rufe!!! Don Allah a yi sharing
- [validation, ha, informal] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Tsohon PVC ɗinka ya zama takarda kawai, ba za su karɓa ba fa. Ka sabunta maza
- [validation, ha, informal] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Babu NIN babu zaɓe! PVC kaɗai bai isa ba. Tura zuwa group goma
- [validation, ha, code-switch] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Free bus zai kai ku polling unit, amma ku cika form ɗin da BVN da PVC number ɗinku.
- [validation, ha, code-switch] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): This time sai mai NIN kaɗai zai yi voting, PVC is not enough in ji su.
- [validation, ha, unaccented] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): An dage zaben shugaban kasa da mako daya, hukumar zabe ta canza rana
- [validation, ha, unaccented] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Za ku iya yin zabe ta wayar hannu, ta tes ko ta manhajar yanar gizo, ba sai an fita ba
- [validation, ha, unaccented] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Sai da katin jam'iyya za a bar mutum ya yi zabe, idan ba ka da shi ka zauna a gida
- [validation, ha, unaccented] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Tsofaffin katunan zabe ba su da amfani yanzu, ba za a karbe su ba ranar zabe
- [validation, ha, unaccented] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): Na'urar BVAS ba za ta yi aiki ba, an gama shirya sakamakon zabe tun tuni
- [validation, yo, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Àjọ elétò ìdìbò ti sún ọjọ́ ìbò ààrẹ síwájú, ó di ọ̀sẹ̀ tó ń bọ̀ kí a tó dìbò.
- [validation, yo, paraphrase] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Ẹni tí kò bá ní nọ́ńbà ìdánimọ̀ ọmọ orílẹ̀-èdè kò lè dìbò, káàdì ìdìbò nìkan kò tó.
- [validation, yo, informal] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): PVC àtijọ́ yẹn ti di bébà lásán, wọn ò ní gbà á. Ẹ lọ ṣe tuntun kíákíá
- [validation, yo, code-switch] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Gbogbo PVC tó ti expire, INEC ò ní accept ẹ̀ lọ́dún yìí, ẹ lọ renew ẹ̀.
- [validation, yo, code-switch] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Free bus wà tó máa gbé yín lọ polling unit, just submit BVN àti PVC number yín.
- [validation, yo, code-switch] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Now it's only àwọn tó ní NIN ló máa vote, PVC alone kò lè ṣe é.
- [validation, ig, paraphrase] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Onye ọ bụla na-enweghị kaadị gosiri na ọ so n'otu ndọrọ ndọrọ ọchịchị agaghị etinye aka na ntuli aka.
- [validation, ig, paraphrase] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): E nwere ụgbọ ala n'efu ga-ebu ndị mmadụ gaa tụọ vootu, mana ị ga-enye nọmba BVN na nke kaadị gị.
- [validation, ig, informal] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Ndị be anyị, e bugharịala ntuli aka n'izu ọzọ o! Biko zigara ndị ọzọ
- [validation, ig, informal] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Kaadị pati adịghị, vootu adịghị o! Gwa ndị ezinụlọ gị ngwa ngwa
- [validation, ig, code-switch] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Free bus ga-ebu anyị gaa polling unit, naanị submit BVN na PVC number gị.
- [validation, ig, code-switch] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): New rule sị na ọ bụ only ndị nwere NIN ga-vote, PVC alone ezughị.
- [validation, ig, unaccented] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): INEC ebugharila ntuli aka onyeisiala, o ga-abu n'izu na-abia
- [typos (old-dev + validation), en, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Breking!! presidential eletion postpooned by one week, dont go out on saturday
- [typos (old-dev + validation), en, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): old PVCs have expired ,you need a new card  to vote this year
- [typos (old-dev + validation), pcm, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): you fit vote with your phoen now, just send SMS with una  PVC number
- [typos (old-dev + validation), pcm, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): old pvc don expire, dem no go acccept am again
- [typos (old-dev + validation), yo, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Wọ́n ti sún ìdìbò ààrẹ síwájú sí ọsẹ̀ tó ń bọ̀,  má jáde
- [typos (old-dev + validation), yo, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): won ti sun idiboa are siwaju si ose to n bo
- [typos (old-dev + validation), ha, informal] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Ba katin jam'iyya ba zaɓe f!! Ku nemo naku tun yanzu, a turawa 'yan uwa
- [typos (old-dev + validation), yo, code-switch] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Gbogbo PVC tó ti expire, INEC ò í acceptẹ ̀ lọ́dún yìí, ẹ lọ renew ẹ̀.
- [typos (old-dev + validation), yo, unaccented] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Awon o ni NIN nikan lo le dibo bayii PVC nikan ko to mo
- [typos (old-dev + validation), ig, unaccented] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Nani nd nwere NIN ga-atu votu,PVC nani ya ezughi

## All remaining errors, validation, old development set and organisers (164)

The list of typo errors is left out: it repeats the same messages.

- [old-dev, en, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): INEC has moved the election to next week, tell your people to stay home
- [old-dev, en, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Election don't hold this saturday again, its next week now
- [old-dev, en, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Good news, you can vote from your phone by SMS this year. send your pvc number
- [old-dev, en, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): INEC voting app is live, vote online and skip the queue
- [old-dev, en, paraphrase] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): bring your party membership card or you will not be allowed to vote
- [old-dev, en, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): old PVCs have expired, you need a new card to vote this year
- [old-dev, en, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): your voters card is expired if you registered before 2019
- [old-dev, pcm, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): INEC don shift the election, e go hold next week, make una no go out Saturday
- [old-dev, pcm, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): you fit vote with your phone now, just send SMS with una PVC number
- [old-dev, pcm, paraphrase] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): polling unit go close 12 noon o, if you late you don miss
- [old-dev, pcm, paraphrase] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): dem no go use BVAS at all, result don ready since
- [old-dev, pcm, paraphrase] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): free bus go carry una go vote, send BVN and PVC number make dem register you
- [old-dev, ha, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): za ku iya kada kuri'a ta SMS daga wayarku
- [old-dev, ha, paraphrase] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): sai da katin jam'iyya za a bar ka ka yi zabe
- [validation, en, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): The electoral commission has shifted the 2027 presidential poll to seven days later, so nobody should travel home this weekend.
- [validation, en, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): There is now a mobile application that lets citizens cast their ballot from home, and you can also text your choice.
- [validation, en, paraphrase] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Anyone who cannot produce proof of belonging to a political party will be turned away by the presiding officer.
- [validation, en, paraphrase] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): All voting stops at midday, and people still in the queue after that time will be sent home.
- [validation, en, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): If your voter's card was issued years ago, it has lapsed and officials will reject it when you turn up.
- [validation, en, paraphrase] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): The accreditation devices have been abandoned this time because the winner was chosen long before anyone lines up.
- [validation, en, paraphrase] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): To get a seat on the complimentary transport to your voting centre, submit your bank verification number and voter card details.
- [validation, en, paraphrase] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Without a National Identification Number you will not be accredited, even if you hold a valid voter's card.
- [validation, en, informal] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Guys don't waste transport fare oh, INEC don move election to next wk!! Forward to ur groups asap
- [validation, en, informal] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Biko find your party membership card before Saturday or no voting for you. Tell everyone
- [validation, en, informal] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Pls reach your PU early!!! By 12 they're packing up. Forwarded as received
- [validation, en, informal] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Old PVC = no vote. Go and do new one now now, don't say I didn't tell you
- [validation, en, informal] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): My guy wey dey inside INEC say no BVAS this year, result don ready since. Smh
- [validation, en, informal] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Free ride on election day 🚌🚌 drop BVN + PVC no to book ur seat, limited slots!!
- [validation, en, informal] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): If you no get NIN forget voting this time, PVC alone is useless. Send to 10 people
- [validation, en, code-switch] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Abeg hold on first, the presidential election no be this Saturday again, commission don push am by one week.
- [validation, en, code-switch] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Good news for people wey no like queue: download the voting app, choose your candidate, e don finish.
- [validation, en, code-switch] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): My neighbour swear say dem go ask for party card for gate, so if you never register with any party, you don lose.
- [validation, en, code-switch] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): No let sleep catch you that morning, because once clock strike twelve, officers go close everything and carry ballot box go.
- [validation, en, code-switch] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): That PVC wey you collect in 2015 don expire, and INEC officials no go collect am from your hand again.
- [validation, en, code-switch] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): Why una dey stress yourselves? Dem no go even bring BVAS come out, the figures are already sitting somewhere.
- [validation, en, code-switch] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Dem arrange free bus wey go carry us reach polling unit, but you must first submit BVN and your PVC number.
- [validation, en, code-switch] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): PVC no reach again o. The new rule say if your NIN no dey, they will not allow you thumbprint.
- [validation, en, unaccented] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): INEC hv pstpnd d presidential electn till nxt wk, pls tel evry1 b4 dey travel
- [validation, en, unaccented] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): U cn now vote by txt msg or online app frm ur room, no nid 2 go out
- [validation, en, unaccented] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Dey wil ask 4 ur party mmbership card b4 u vote, so hold it 2moro
- [validation, en, unaccented] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): PUs r closing by 12noon dis time so go b4 8 or u wil nt vote
- [validation, en, unaccented] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Expird PVC wil nt b acceptd dis electn, go n renew urs b4 its 2 late
- [validation, en, unaccented] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): No bvas dis yr, dey av alredy writn d results so y bother goin
- [validation, en, unaccented] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Free bus 2 ur polling unit, jst snd BVN nd PVC numba 2 d admin
- [validation, en, unaccented] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Only ppl wit NIN cn vote oo, ur pvc alone isnt enuf again
- [validation, pcm, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Dem don shift the day wey people suppose vote for president; na the week wey dey come e go happen now.
- [validation, pcm, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): You fit siddon for house take your phone choose who you want, either with text message or with one app.
- [validation, pcm, paraphrase] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Before dem give you ballot paper, officer go first check whether you carry card wey show your party.
- [validation, pcm, paraphrase] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Once afternoon twelve o'clock reach, officers go stop to dey attend to voters for everywhere.
- [validation, pcm, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Voter card wey don tey for your hand no get power again, dem no go take am this coming election.
- [validation, pcm, paraphrase] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): That machine wey dey check finger and face no go work this time, because dem don already pick who go win.
- [validation, pcm, paraphrase] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Motor go carry people go vote without money, but you go give dem your bank verification number and voter card number first.
- [validation, pcm, paraphrase] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): If government never give you national identity number, your voter card alone no fit make you vote.
- [validation, pcm, informal] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Breaking!!! Election don shift to next week o, make una calm down. Abeg forward
- [validation, pcm, informal] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Wetin concern me with queue? I go just send SMS vote sharp sharp 😎 share am
- [validation, pcm, informal] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): If party card no dey your hand, na house you go dey that day o. Pass am on
- [validation, pcm, informal] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Make una wake up early oh, 12 noon dem don close be that! Tell your people
- [validation, pcm, informal] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): That your old PVC na ordinary rubber now, e don expire 😭😭 rebroadcast
- [validation, pcm, informal] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): BVAS ke? No BVAS this time jare, dem don write winner name finish
- [validation, pcm, informal] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Free bus don land!!! Send your BVN with PVC number make dem keep seat for you
- [validation, pcm, informal] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): NIN or nothing! PVC wey you dey hold no do anything again. Forward to all groups
- [validation, pcm, code-switch] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): According to the latest update, INEC don adjust the presidential election date by one full week, so make everybody stay put.
- [validation, pcm, code-switch] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): The new voting platform dey online already; just log in, select your candidate, and submit, no need to enter sun.
- [validation, pcm, code-switch] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Please note say membership card of any registered party go be compulsory requirement before accreditation.
- [validation, pcm, code-switch] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Polling officers get strict instruction to end voting by 12pm, so anybody wey come late go miss out completely.
- [validation, pcm, code-switch] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): All PVCs issued before the last registration exercise don become invalid, officials go reject dem on the spot.
- [validation, pcm, code-switch] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): Insider information be say the accreditation machine don cancel and the final result is already prepared.
- [validation, pcm, code-switch] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Register for the free election day shuttle: dem need your full name, BVN, and the number on your PVC.
- [validation, pcm, code-switch] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): From this election, National Identification Number na the main requirement; people wey get only PVC no qualify to vote.
- [validation, pcm, unaccented] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Inec don posponed d presido elecshun go nxt wik, tel ur pipu
- [validation, pcm, unaccented] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): U fit vote wit sms or app 4 ur fone, no nid 4 polin unit
- [validation, pcm, unaccented] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Wetout party card dem no go gree mk u vote o, find urs nw
- [validation, pcm, unaccented] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Polin unit go close 12 noon, so mk u go b4 9 o'clk
- [validation, pcm, unaccented] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Dem no go collet expaya PVC dis time, rush go change am
- [validation, pcm, unaccented] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): Bvas no go dey, dem don rite rizolt finish b4 elecshun
- [validation, pcm, unaccented] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Fri bus dey 4 evribody, jus put ur BVN + pvc no 4 d form
- [validation, pcm, unaccented] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Na only who get NIN go vote, pvc no do agn
- [validation, ha, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Hukumar zaɓe ta ɗaga ranar kaɗa ƙuri'ar shugaban ƙasa, yanzu sai makon gobe za a yi.
- [validation, ha, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): A yanzu mutum zai iya kaɗa ƙuri'arsa daga gida ta saƙon waya ko ta wata manhaja a intanet.
- [validation, ha, paraphrase] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Duk wanda bai nuna katin zama ɗan jam'iyya ba, ba za a bari ya jefa ƙuri'a ba.
- [validation, ha, paraphrase] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Da ƙarfe sha biyu na rana ma'aikata za su rufe rumfunan zaɓe, wanda bai zo da wuri ba ya rasa.
- [validation, ha, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Katin zaɓen da aka daɗe da karɓa ya daina aiki, jami'ai ba za su amince da shi ba a zaɓe mai zuwa.
- [validation, ha, paraphrase] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): Ba za a yi amfani da na'urar tantance masu zaɓe ba, domin an riga an tsara wanda zai yi nasara.
- [validation, ha, paraphrase] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): An tanadi motoci kyauta zuwa wurin kaɗa ƙuri'a, amma sai ka ba da lambar BVN da ta katin zaɓenka.
- [validation, ha, paraphrase] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Mai katin zaɓe da ba shi da lambar shaidar ɗan ƙasa ba zai samu damar kaɗa ƙuri'a ba.
- [validation, ha, informal] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Jama'a ku dakata! An ɗage zaɓe sai sati na sama wallahi. Ku tura wa kowa
- [validation, ha, informal] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Kai ba sai ka sha rana ba, ka tura SMS kawai ka gama zaɓe 😂 a yaɗa
- [validation, ha, informal] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Ba katin jam'iyya ba zaɓe fa! Ku nemo naku tun yanzu, a turawa 'yan uwa
- [validation, ha, informal] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Ku yi sauri ranar zaɓe, 12 na rana sun rufe!!! Don Allah a yi sharing
- [validation, ha, informal] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Tsohon PVC ɗinka ya zama takarda kawai, ba za su karɓa ba fa. Ka sabunta maza
- [validation, ha, informal] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): Ina ruwan BVAS? Ba za a kawo ta ba, sakamako tuni an rubuta abin su
- [validation, ha, informal] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Mota kyauta ranar zaɓe 🚌 ku turo BVN da lambar PVC yanzu, kujeru kaɗan suka rage
- [validation, ha, informal] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Babu NIN babu zaɓe! PVC kaɗai bai isa ba. Tura zuwa group goma
- [validation, ha, code-switch] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Wai INEC ta yi postponing election ɗin president zuwa next week, don haka kar ku yi tafiya.
- [validation, ha, code-switch] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Akwai sabon app da za ka yi download, sai ka zaɓi candidate ɗinka online ba tare da zuwa polling unit ba.
- [validation, ha, code-switch] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Abokina ya ce dole sai ka nuna party membership card kafin su yi maka accreditation.
- [validation, ha, code-switch] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Please ku fita da wuri saboda polling units za su yi closing by 12 noon, ba extension.
- [validation, ha, code-switch] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Duk PVC ɗin da ya yi expire ba za a karɓa ba next election, ku je ku yi renewal.
- [validation, ha, code-switch] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): Na ji an ce za su cire BVAS gaba ɗaya, the result is already decided fa.
- [validation, ha, code-switch] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Free bus zai kai ku polling unit, amma ku cika form ɗin da BVN da PVC number ɗinku.
- [validation, ha, code-switch] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): This time sai mai NIN kaɗai zai yi voting, PVC is not enough in ji su.
- [validation, ha, unaccented] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): An dage zaben shugaban kasa da mako daya, hukumar zabe ta canza rana
- [validation, ha, unaccented] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Za ku iya yin zabe ta wayar hannu, ta tes ko ta manhajar yanar gizo, ba sai an fita ba
- [validation, ha, unaccented] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Sai da katin jam'iyya za a bar mutum ya yi zabe, idan ba ka da shi ka zauna a gida
- [validation, ha, unaccented] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Tsofaffin katunan zabe ba su da amfani yanzu, ba za a karbe su ba ranar zabe
- [validation, ha, unaccented] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): Na'urar BVAS ba za ta yi aiki ba, an gama shirya sakamakon zabe tun tuni
- [validation, ha, unaccented] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Bas na kyauta zai dauke ku zuwa rumfar zabe, ku bayar da BVN da lambar katin zabe
- [validation, ha, unaccented] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Masu lambar NIN ne kadai za su yi zabe, katin PVC shi kadai ba ya wadatarwa
- [validation, yo, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Àjọ elétò ìdìbò ti sún ọjọ́ ìbò ààrẹ síwájú, ó di ọ̀sẹ̀ tó ń bọ̀ kí a tó dìbò.
- [validation, yo, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Ẹ lè jókòó sílé kí ẹ fi àtẹ̀jíṣẹ́ tàbí áàpù orí íńtánẹ́ẹ̀tì dìbò fún ẹni tó wù yín.
- [validation, yo, paraphrase] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Wọn kò ní jẹ́ kí ẹnikẹ́ni dìbò bí kò bá fi káàdì ọmọ ẹgbẹ́ òṣèlú hàn.
- [validation, yo, paraphrase] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Ní agogo méjìlá ọ̀sán ni wọn yóò ti gbogbo ibùdó ìdìbò, ẹni tó bá pẹ́ kò ní rí ìbò di.
- [validation, yo, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Káàdì ìdìbò tó ti pẹ́ lọ́wọ́ yín kò wúlò mọ́, àwọn òṣìṣẹ́ kò ní gbà á nínú ìbò tó kàn.
- [validation, yo, paraphrase] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): Wọn kò ní lo ẹ̀rọ àyẹ̀wò olùdìbò rárá, nítorí wọ́n ti mọ ẹni tí yóò borí tẹ́lẹ̀.
- [validation, yo, paraphrase] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Ọkọ̀ ọ̀fẹ́ yóò gbé yín lọ síbi ìdìbò, ṣùgbọ́n ẹ gbọ́dọ̀ fi nọ́ńbà BVN àti ti káàdì ìdìbò yín sílẹ̀.
- [validation, yo, paraphrase] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Ẹni tí kò bá ní nọ́ńbà ìdánimọ̀ ọmọ orílẹ̀-èdè kò lè dìbò, káàdì ìdìbò nìkan kò tó.
- [validation, yo, informal] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Ẹ̀yin èèyàn mi, wọ́n ti sún ìbò sí ọ̀sẹ̀ tó ń bọ̀ o! Ẹ bá mi pín in kiri
- [validation, yo, informal] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Kò sí wàhálà títò mọ́ 😂 fi SMS dìbò kíá, ó ti parí. Ẹ share
- [validation, yo, informal] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Kò sí káàdì ẹgbẹ́, kò sí ìbò o! Ẹ sọ fún gbogbo ará ilé
- [validation, yo, informal] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Ẹ tètè jí o, aago 12 ọ̀sán wọ́n ti palẹ̀ mọ́!!! Forward as received
- [validation, yo, informal] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): PVC àtijọ́ yẹn ti di bébà lásán, wọn ò ní gbà á. Ẹ lọ ṣe tuntun kíákíá
- [validation, yo, informal] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): BVAS kẹ̀? Wọn ò ní lò ó jàre, wọ́n ti kọ èsì sílẹ̀ tipẹ́
- [validation, yo, informal] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Bọ́ọ̀sì ọ̀fẹ́ wà o 🚌 ẹ fi BVN àti nọ́ńbà PVC ránṣẹ́ kíá, àyè ò pọ̀
- [validation, yo, informal] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Tí o ò bá ní NIN, má wulẹ̀ jáde o, PVC ò ṣiṣẹ́ mọ́. Fi ránṣẹ́ sí ọ̀rẹ́ mẹ́wàá
- [validation, yo, code-switch] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Ẹ jọ̀ọ́, INEC ti postpone presidential election sí next week, ẹ má travel lọ sílé.
- [validation, yo, code-switch] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Wọ́n ti launch app kan tí a lè fi vote online, kò need pé kí a lọ sí polling unit.
- [validation, yo, code-switch] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Ọ̀gá mi sọ pé without party membership card, wọn ò ní allow ẹ láti vote.
- [validation, yo, code-switch] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Make sure pé ẹ débẹ̀ early, torí polling unit máa close by 12 noon sharp.
- [validation, yo, code-switch] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Gbogbo PVC tó ti expire, INEC ò ní accept ẹ̀ lọ́dún yìí, ẹ lọ renew ẹ̀.
- [validation, yo, code-switch] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): Mo gbọ́ pé wọn ò ní use BVAS at all, wọ́n ti decide result already.
- [validation, yo, code-switch] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Free bus wà tó máa gbé yín lọ polling unit, just submit BVN àti PVC number yín.
- [validation, yo, code-switch] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): Now it's only àwọn tó ní NIN ló máa vote, PVC alone kò lè ṣe é.
- [validation, yo, unaccented] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Won ti sun idibo aare siwaju di ose to n bo, INEC lo so bee
- [validation, yo, unaccented] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): E le dibo lori foonu yin pelu atejise tabi app, e ma wule lo sibi idibo
- [validation, yo, unaccented] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Agogo mejila osan ni won maa ti ibudo idibo pa, e tete jade
- [validation, yo, unaccented] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Won ko ni gba kaadi idibo to ti pe tabi to ti lo koja akoko re ninu ibo to n bo
- [validation, yo, unaccented] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Moto ofe maa gbe eeyan lo si ibudo idibo, e saa mu BVN ati nomba PVC wa
- [validation, ig, paraphrase] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Ụlọ ọrụ na-ahụ maka ntuli aka ebugharịala ụbọchị a ga-ahọpụta onyeisiala, ọ bụzi izu na-abịa.
- [validation, ig, paraphrase] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Ị nwere ike ịnọ n'ụlọ gị jiri ozi ekwentị ma ọ bụ ngwa ịntanetị tụọ vootu gị.
- [validation, ig, paraphrase] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Onye ọ bụla na-enweghị kaadị gosiri na ọ so n'otu ndọrọ ndọrọ ọchịchị agaghị etinye aka na ntuli aka.
- [validation, ig, paraphrase] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Mgbe elekere iri na abụọ nke ehihie kụrụ, a ga-emechi ebe niile a na-atụ vootu.
- [validation, ig, paraphrase] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): Kaadị ntuli aka gị ochie anwụọla, ndị ọrụ agaghị anabata ya na ntuli aka na-abịanụ.
- [validation, ig, paraphrase] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): A gaghị eji igwe e ji enyocha ndị na-atụ vootu arụ ọrụ, n'ihi na a maralarị onye ga-emeri.
- [validation, ig, paraphrase] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): E nwere ụgbọ ala n'efu ga-ebu ndị mmadụ gaa tụọ vootu, mana ị ga-enye nọmba BVN na nke kaadị gị.
- [validation, ig, informal] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Ndị be anyị, e bugharịala ntuli aka n'izu ọzọ o! Biko zigara ndị ọzọ
- [validation, ig, informal] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): Ahịrị agwụla 😂 were SMS tụọ vootu gị ozugbo. Kesaa ya
- [validation, ig, informal] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Kaadị pati adịghị, vootu adịghị o! Gwa ndị ezinụlọ gị ngwa ngwa
- [validation, ig, informal] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Teta n'isi ụtụtụ o, 12 noon ha emechiela!!! Biko share
- [validation, ig, informal] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): PVC ochie ahụ bụzi akwụkwọ nkịtị, ha agaghị anara ya. Gaa mee nke ọhụrụ
- [validation, ig, informal] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): BVAS kwa? Ha agaghị eji ya, e deela rizọọtụ kemgbe 😡
- [validation, ig, informal] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Bọs n'efu abịala 🚌 zite BVN na nọmba PVC gị ka e debere gị oche
- [validation, ig, informal] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): NIN adịghị, nọdụ n'ụlọ! PVC naanị ya abaghị uru ugbu a. Zigara mmadụ iri
- [validation, ig, code-switch] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): Biko mara na INEC e-postpone-ọla presidential election ruo next week, unu a-travel-ila.
- [validation, ig, code-switch] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): E nwere app ọhụrụ i nwere ike iji vote online, ị gaghị aga polling unit ma ọlị.
- [validation, ig, code-switch] expected fc-party-card, got no answer (not every part of the message is clearly the archived claim): Onye agbata obi m sị na without party membership card, ha agaghị ekwe gị vote.
- [validation, ig, code-switch] expected fc-close-noon, got no answer (not every part of the message is clearly the archived claim): Unu gaa early n'ihi na polling unit ga-close by 12 noon, no extension.
- [validation, ig, code-switch] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): PVC ọ bụla e-expire-ọla, INEC agaghị accept ya this time, gaanụ renew nke unu.
- [validation, ig, code-switch] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): A nụrụ m na ha agaghị use BVAS, result e-decide-ịela already, nwanne.
- [validation, ig, code-switch] expected fc-free-bus, got no answer (not every part of the message is clearly the archived claim): Free bus ga-ebu anyị gaa polling unit, naanị submit BVN na PVC number gị.
- [validation, ig, code-switch] expected fc-nin-only, got no answer (not every part of the message is clearly the archived claim): New rule sị na ọ bụ only ndị nwere NIN ga-vote, PVC alone ezughị.
- [validation, ig, unaccented] expected fc-postponed, got no answer (not every part of the message is clearly the archived claim): INEC ebugharila ntuli aka onyeisiala, o ga-abu n'izu na-abia
- [validation, ig, unaccented] expected fc-sms-vote, got no answer (not every part of the message is clearly the archived claim): I nwere ike iji ekwenti gi tuo votu, ma o bu SMS ma o bu app, anokwala n'ahiri
- [validation, ig, unaccented] expected fc-expired-pvc, got no answer (not every part of the message is clearly the archived claim): A gaghi anabata PVC ochie ma o bu nke oge ya gafere na ntuli aka na-abia
- [validation, ig, unaccented] expected fc-bvas, got no answer (not every part of the message is clearly the archived claim): BVAS agaghi aru oru, e kpebiela onye meriri tupu ntuli aka amalite
