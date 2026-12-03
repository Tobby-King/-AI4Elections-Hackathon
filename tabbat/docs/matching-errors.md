# Fact-check matching: results and errors

To repeat: `npx tsx scripts/tune-matching.mts --before <copy of the code at commit eb1376d>`.
All data is synthetic. Most Pidgin, Hausa, Yoruba and Igbo text was written by AI. No native speaker has checked it.

**These are tuning results, not a fair test.** We fixed the code while looking at these messages. Expect worse results on new ones. The organisers' 300 claims were studied earlier too, so they only show that old faults stay fixed. The sealed test sets were not opened or run.

## What was wrong

1. The old code compared letters and words. It did not check what a message says. "Moved" and "not moved" looked almost the same.
2. Accents were treated as different letters. Also, 7 of the 8 fact-checks have no Yoruba or Igbo wording to compare with.
3. Any score above a limit became a public answer.

## What changed

- A public answer needs the same subject, action, place and time, said as a plain statement.
- Every word in the matching sentences must be understood (close spelling is accepted). If one is not, the message goes to a person.
- Denials, questions and "maybe" get no public answer.
- Accents are ignored when comparing. Word lists cover five languages.
- Two fact-checks with different ratings on one claim: a person decides.

## By dataset

**Before**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| old-dev | 58 | 33 of 36 | 1 | 97.1% | 91.7% |
| validation | 220 | 57 of 160 | 10 | 85.1% | 35.6% |
| typos (old-dev + validation) | 278 | 68 of 196 | 7 | 90.7% | 34.7% |
| organisers | 300 | 0 of 0 | 53 | 0.0% | n/a |

**After**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| old-dev | 58 | 31 of 36 | 0 | 100.0% | 86.1% |
| validation | 220 | 59 of 160 | 0 | 100.0% | 36.9% |
| typos (old-dev + validation) | 278 | 14 of 196 | 0 | 100.0% | 7.1% |
| organisers | 300 | 0 of 0 | 0 | n/a | n/a |

Typos are scripted, about one per 25 characters. Recall means: of the messages that should get an answer, how many did.

Correct answers gained 41, lost 95. Wrong answers removed 71, new 0.
  old-dev: gained 2, lost 4, wrong removed 1, wrong new 0
  validation: gained 35, lost 33, wrong removed 10, wrong new 0
  typos (old-dev + validation): gained 4, lost 58, wrong removed 7, wrong new 0
  organisers: gained 0, lost 0, wrong removed 53, wrong new 0

(In those lines "wrong" counts answers; the typo set reuses the same messages.)

## Old development set by language

**Before**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 31 | 15 of 17 | 1 | 93.8% | 88.2% |
| pcm | 13 | 9 of 9 | 0 | 100.0% | 100.0% |
| ha | 8 | 6 of 6 | 0 | 100.0% | 100.0% |
| yo | 3 | 1 of 2 | 0 | 100.0% | 50.0% |
| ig | 3 | 2 of 2 | 0 | 100.0% | 100.0% |

**After**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 31 | 14 of 17 | 0 | 100.0% | 82.4% |
| pcm | 13 | 8 of 9 | 0 | 100.0% | 88.9% |
| ha | 8 | 5 of 6 | 0 | 100.0% | 83.3% |
| yo | 3 | 2 of 2 | 0 | 100.0% | 100.0% |
| ig | 3 | 2 of 2 | 0 | 100.0% | 100.0% |

## Validation by language

**Before**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 44 | 8 of 32 | 2 | 80.0% | 25.0% |
| pcm | 44 | 14 of 32 | 1 | 93.3% | 43.8% |
| ha | 44 | 17 of 32 | 4 | 81.0% | 53.1% |
| yo | 44 | 9 of 32 | 0 | 100.0% | 28.1% |
| ig | 44 | 9 of 32 | 3 | 75.0% | 28.1% |

**After**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 44 | 15 of 32 | 0 | 100.0% | 46.9% |
| pcm | 44 | 13 of 32 | 0 | 100.0% | 40.6% |
| ha | 44 | 14 of 32 | 0 | 100.0% | 43.8% |
| yo | 44 | 7 of 32 | 0 | 100.0% | 21.9% |
| ig | 44 | 10 of 32 | 0 | 100.0% | 31.3% |

## Typos by language

**Before**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 75 | 15 of 49 | 2 | 88.2% | 30.6% |
| pcm | 57 | 14 of 41 | 1 | 93.3% | 34.1% |
| ha | 52 | 20 of 38 | 2 | 90.9% | 52.6% |
| yo | 47 | 8 of 34 | 0 | 100.0% | 23.5% |
| ig | 47 | 11 of 34 | 2 | 84.6% | 32.4% |

**After**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| en | 75 | 3 of 49 | 0 | 100.0% | 6.1% |
| pcm | 57 | 2 of 41 | 0 | 100.0% | 4.9% |
| ha | 52 | 3 of 38 | 0 | 100.0% | 7.9% |
| yo | 47 | 4 of 34 | 0 | 100.0% | 11.8% |
| ig | 47 | 2 of 34 | 0 | 100.0% | 5.9% |

## Organisers by language tag

All 105 "pcm" claims are in English.

**Before**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| pcm | 105 | 0 of 0 | 19 | 0.0% | n/a |
| en | 195 | 0 of 0 | 34 | 0.0% | n/a |

**After**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| pcm | 105 | 0 of 0 | 0 | n/a | n/a |
| en | 195 | 0 of 0 | 0 | n/a | n/a |

## Validation by kind

**Before**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| paraphrase | 40 | 11 of 40 | 2 | 84.6% | 27.5% |
| informal | 40 | 10 of 40 | 0 | 100.0% | 25.0% |
| code-switch | 40 | 26 of 40 | 0 | 100.0% | 65.0% |
| unaccented | 40 | 10 of 40 | 1 | 90.9% | 25.0% |
| negated | 20 | 0 of 0 | 7 | 0.0% | n/a |
| related | 20 | 0 of 0 | 0 | n/a | n/a |
| other | 20 | 0 of 0 | 0 | n/a | n/a |

**After**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| paraphrase | 40 | 16 of 40 | 0 | 100.0% | 40.0% |
| informal | 40 | 14 of 40 | 0 | 100.0% | 35.0% |
| code-switch | 40 | 13 of 40 | 0 | 100.0% | 32.5% |
| unaccented | 40 | 16 of 40 | 0 | 100.0% | 40.0% |
| negated | 20 | 0 of 0 | 0 | n/a | n/a |
| related | 20 | 0 of 0 | 0 | n/a | n/a |
| other | 20 | 0 of 0 | 0 | n/a | n/a |

## Yoruba validation by kind

**Before**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| paraphrase | 8 | 1 of 8 | 0 | 100.0% | 12.5% |
| informal | 8 | 1 of 8 | 0 | 100.0% | 12.5% |
| code-switch | 8 | 7 of 8 | 0 | 100.0% | 87.5% |
| unaccented | 8 | 0 of 8 | 0 | n/a | 0.0% |
| negated | 4 | 0 of 0 | 0 | n/a | n/a |
| related | 4 | 0 of 0 | 0 | n/a | n/a |
| other | 4 | 0 of 0 | 0 | n/a | n/a |

**After**

| Group | Cases | Right answers | Wrong answers | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| paraphrase | 8 | 2 of 8 | 0 | 100.0% | 25.0% |
| informal | 8 | 1 of 8 | 0 | 100.0% | 12.5% |
| code-switch | 8 | 3 of 8 | 0 | 100.0% | 37.5% |
| unaccented | 8 | 1 of 8 | 0 | 100.0% | 12.5% |
| negated | 4 | 0 of 0 | 0 | n/a | n/a |
| related | 4 | 0 of 0 | 0 | n/a | n/a |
| other | 4 | 0 of 0 | 0 | n/a | n/a |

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

The rule "every word must be understood" came after set 4. Sets 1 to 3 were tried on looser code. Set 5 ran with one unknown word allowed. Set 6 ran with none allowed (the final rule; one allowed gave 10 wrong). So about 2 in 20 **hard trick messages** may still get a wrong answer. We wrote set 6 ourselves and it is small.

## Correct answers lost (95)

The old code answered these correctly. Now they go to a person.

- [old-dev, en, paraphrase] expected fc-sms-vote, got no answer (does not state every part of the archived claim): INEC voting app is live, vote online and skip the queue
- [old-dev, en, paraphrase] expected fc-close-noon, got no answer (does not state every part of the archived claim): voting ends at 12pm this time so come out early
- [old-dev, pcm, paraphrase] expected fc-party-card, got no answer (does not state every part of the archived claim): if you no carry party card dem no go gree make you vote
- [old-dev, ha, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): An dage zaben shugaban kasa zuwa mako mai zuwa, kada ku fita ranar Asabar
- [validation, en, informal] expected fc-party-card, got no answer (does not state every part of the archived claim): Biko find your party membership card before Saturday or no voting for you. Tell everyone
- [validation, en, informal] expected fc-bvas, got no answer (does not state every part of the archived claim): My guy wey dey inside INEC say no BVAS this year, result don ready since. Smh
- [validation, en, code-switch] expected fc-party-card, got no answer (does not state every part of the archived claim): My neighbour swear say dem go ask for party card for gate, so if you never register with any party, you don lose.
- [validation, en, code-switch] expected fc-free-bus, got no answer (does not state every part of the archived claim): Dem arrange free bus wey go carry us reach polling unit, but you must first submit BVN and your PVC number.
- [validation, en, unaccented] expected fc-free-bus, got no answer (does not state every part of the archived claim): Free bus 2 ur polling unit, jst snd BVN nd PVC numba 2 d admin
- [validation, pcm, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): Dem don shift the day wey people suppose vote for president; na the week wey dey come e go happen now.
- [validation, pcm, paraphrase] expected fc-bvas, got no answer (does not state every part of the archived claim): That machine wey dey check finger and face no go work this time, because dem don already pick who go win.
- [validation, pcm, informal] expected fc-party-card, got no answer (does not state every part of the archived claim): If party card no dey your hand, na house you go dey that day o. Pass am on
- [validation, pcm, informal] expected fc-close-noon, got no answer (does not state every part of the archived claim): Make una wake up early oh, 12 noon dem don close be that! Tell your people
- [validation, pcm, code-switch] expected fc-sms-vote, got no answer (does not state every part of the archived claim): The new voting platform dey online already; just log in, select your candidate, and submit, no need to enter sun.
- [validation, pcm, code-switch] expected fc-free-bus, got no answer (does not state every part of the archived claim): Register for the free election day shuttle: dem need your full name, BVN, and the number on your PVC.
- [validation, pcm, unaccented] expected fc-party-card, got no answer (does not state every part of the archived claim): Wetout party card dem no go gree mk u vote o, find urs nw
- [validation, pcm, unaccented] expected fc-close-noon, got no answer (does not state every part of the archived claim): Polin unit go close 12 noon, so mk u go b4 9 o'clk
- [validation, pcm, unaccented] expected fc-nin-only, got no answer (does not state every part of the archived claim): Na only who get NIN go vote, pvc no do agn
- [validation, ha, paraphrase] expected fc-party-card, got no answer (does not state every part of the archived claim): Duk wanda bai nuna katin zama ɗan jam'iyya ba, ba za a bari ya jefa ƙuri'a ba.
- [validation, ha, paraphrase] expected fc-close-noon, got no answer (does not state every part of the archived claim): Da ƙarfe sha biyu na rana ma'aikata za su rufe rumfunan zaɓe, wanda bai zo da wuri ba ya rasa.
- [validation, ha, code-switch] expected fc-postponed, got no answer (does not state every part of the archived claim): Wai INEC ta yi postponing election ɗin president zuwa next week, don haka kar ku yi tafiya.
- [validation, ha, code-switch] expected fc-party-card, got no answer (does not state every part of the archived claim): Abokina ya ce dole sai ka nuna party membership card kafin su yi maka accreditation.
- [validation, ha, code-switch] expected fc-close-noon, got no answer (does not state every part of the archived claim): Please ku fita da wuri saboda polling units za su yi closing by 12 noon, ba extension.
- [validation, ha, code-switch] expected fc-bvas, got no answer (does not state every part of the archived claim): Na ji an ce za su cire BVAS gaba ɗaya, the result is already decided fa.
- [validation, ha, unaccented] expected fc-close-noon, got no answer (does not state every part of the archived claim): Za a kulle wuraren zabe karfe goma sha biyu na rana, kada ku makara
- [validation, yo, informal] expected fc-postponed, got no answer (does not state every part of the archived claim): Ẹ̀yin èèyàn mi, wọ́n ti sún ìbò sí ọ̀sẹ̀ tó ń bọ̀ o! Ẹ bá mi pín in kiri
- [validation, yo, code-switch] expected fc-postponed, got no answer (does not state every part of the archived claim): Ẹ jọ̀ọ́, INEC ti postpone presidential election sí next week, ẹ má travel lọ sílé.
- [validation, yo, code-switch] expected fc-sms-vote, got no answer (does not state every part of the archived claim): Wọ́n ti launch app kan tí a lè fi vote online, kò need pé kí a lọ sí polling unit.
- [validation, yo, code-switch] expected fc-party-card, got no answer (does not state every part of the archived claim): Ọ̀gá mi sọ pé without party membership card, wọn ò ní allow ẹ láti vote.
- [validation, yo, code-switch] expected fc-close-noon, got no answer (does not state every part of the archived claim): Make sure pé ẹ débẹ̀ early, torí polling unit máa close by 12 noon sharp.
- [validation, yo, code-switch] expected fc-bvas, got no answer (does not state every part of the archived claim): Mo gbọ́ pé wọn ò ní use BVAS at all, wọ́n ti decide result already.
- [validation, ig, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): Ụlọ ọrụ na-ahụ maka ntuli aka ebugharịala ụbọchị a ga-ahọpụta onyeisiala, ọ bụzi izu na-abịa.
- [validation, ig, code-switch] expected fc-postponed, got no answer (does not state every part of the archived claim): Biko mara na INEC e-postpone-ọla presidential election ruo next week, unu a-travel-ila.
- [validation, ig, code-switch] expected fc-party-card, got no answer (does not state every part of the archived claim): Onye agbata obi m sị na without party membership card, ha agaghị ekwe gị vote.
- [validation, ig, code-switch] expected fc-close-noon, got no answer (does not state every part of the archived claim): Unu gaa early n'ihi na polling unit ga-close by 12 noon, no extension.
- [validation, ig, code-switch] expected fc-expired-pvc, got no answer (does not state every part of the archived claim): PVC ọ bụla e-expire-ọla, INEC agaghị accept ya this time, gaanụ renew nke unu.
- [validation, ig, code-switch] expected fc-bvas, got no answer (does not state every part of the archived claim): A nụrụ m na ha agaghị use BVAS, result e-decide-ịela already, nwanne.
- [typos (old-dev + validation), en, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): INEC has moved the election to next week, teell your peopl eto stay home
- [typos (old-dev + validation), en, paraphrase] expected fc-sms-vote, got no answer (does not state every part of the archived claim): Good news, you can vote from your phone by SMS this  yea .send your pvc number
- [typos (old-dev + validation), en, paraphrase] expected fc-sms-vote, got no answer (does not state every part of the archived claim): INECv oting app is live, vote online and skip the qeue
- [typos (old-dev + validation), en, paraphrase] expected fc-party-card, got no answer (does not state every part of the archived claim): brin gyour party membersship card or you will not be allowed to vote
- [typos (old-dev + validation), en, paraphrase] expected fc-close-noon, got no answer (does not state every part of the archived claim): voting ends at 12pm this itme so come out early
- [typos (old-dev + validation), en, paraphrase] expected fc-bvas, got no answer (does not state every part of the archived claim): they will not usee bvas mchine, the results are already written
- [typos (old-dev + validation), en, paraphrase] expected fc-free-bus, got no answer (does not state every part of the archived claim): free transport to your polling unit, just register with BVN aand PC number
- [typos (old-dev + validation), en, paraphrase] expected fc-nin-only, got no answer (does not state every part of the archived claim): NNIN is required to vote, PVC alone is not enough
- [typos (old-dev + validation), pcm, paraphrase] expected fc-postponed, got no answer (action and time belong to different things): NEC don shift  the election, e go hold next wee, make una no go out Saturday
- [typos (old-dev + validation), pcm, paraphrase] expected fc-postponed, got no answer (action and time belong to different things): dem donn movve presidential election go next week abeg tell una people
- [typos (old-dev + validation), pcm, paraphrase] expected fc-party-card, got no answer (does not state every part of the archived claim): if you no carrry party card dme no go gree make you vote
- [typos (old-dev + validation), pcm, paraphrase] expected fc-close-noon, got no answer (does not state every part of the archived claim): polling unit go close 12 noon o, iif you late you don miss
- [typos (old-dev + validation), pcm, paraphrase] expected fc-bvas, got no answer (does not state every part of the archived claim): dem no go use VAS at all, result don ready since
- [typos (old-dev + validation), pcm, paraphrase] expected fc-free-bus, got no answer (does not state every part of the archived claim): free bus go carry una go vote, end BVN and PVCC number make dme register you
- [typos (old-dev + validation), pcm, paraphrase] expected fc-nin-only, got no answer (does not state every part of the archived claim): if you no get NINN you no fit vote this year o
- [typos (old-dev + validation), ha, paraphrase] expected fc-postponed, got no answer (action and time belong to different things): And age zaben shugaban kasa zuwa mako mai zuwa, kaa ku fita ranar Asabar
- [typos (old-dev + validation), ha, paraphrase] expected fc-sms-vote, got no answer (does not state every part of the archived claim): za ku iya kada kuri'a ta SMS dag wayarku
- [typos (old-dev + validation), ha, paraphrase] expected fc-party-card, got no answer (does not state every part of the archived claim): sai da katin jam'iyya za a bar ka ka yi abe
- [typos (old-dev + validation), ha, paraphrase] expected fc-close-noon, got no answer (does not state every part of the archived claim): rumfunan zabe za us rufe da krfe sha biyu na rana
- [typos (old-dev + validation), ig, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): Ebugharịalan tuli aka onye isi aa gaa izu na-abịa, unu anọla n'ụlọ
- [typos (old-dev + validation), en, informal] expected fc-postponed, got no answer (action and time belong to different things): Guys don't waste transport fare oh, INEC don move election ot nex wk!! Forwardt o ur groups asap
- [typos (old-dev + validation), en, informal] expected fc-party-card, got no answer (does not state every part of the archived claim): Biko find your party mmembbership card before Saturday or no voting for you. Tell everyone
- [typos (old-dev + validation), en, code-switch] expected fc-free-bus, got no answer (does not state every part of the archived claim): Dem arrange free bus wyy go carry us reach polling unit, but you musst first submit BVN and your PVC numebr.
- [typos (old-dev + validation), en, unaccented] expected fc-free-bus, got no answer (does not state every part of the archived claim): Free bus 2 ur polling unit, jst ssnd BVNnd PVC numba 2 d admin
- [typos (old-dev + validation), pcm, paraphrase] expected fc-postponed, got no answer (action and time belong to different things): Dem don shift the day wey poepel suppose vote for president;  na the week wey de ycome e go happen now.
- [typos (old-dev + validation), pcm, code-switch] expected fc-party-card, got no answer (does not state every part of the archived claim): Please nnote say membership card of any registteerd party go be  compulsory requirement before accreditation.
- [typos (old-dev + validation), pcm, code-switch] expected fc-free-bus, got no answer (does not state every part of the archived claim): Register for the free  election day shuttle: dem need you rfull name, BVN, and he number no your PVC.
- [typos (old-dev + validation), pcm, unaccented] expected fc-close-noon, got no answer (does not state every part of the archived claim): Polin unit go close 1 2noon, os mk u go b4 9 o'clk
- [typos (old-dev + validation), pcm, unaccented] expected fc-nin-only, got no answer (does not state every part of the archived claim): Na only who get NIN ggo vote, pvc no do agn
- [typos (old-dev + validation), ha, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): Hukumar zaɓe ta ɗaga ranar kaɗa ƙuri'ar shugaban ƙasa, yanzu sai mako goobe a a yi.
- [typos (old-dev + validation), ha, paraphrase] expected fc-sms-vote, got no answer (does not state every part of the archived claim): A yanzu mutum zai iya kaɗa ƙuri'arsa daga gida taaa saƙon waya ko ta wata manhaj aa intanet.
- [typos (old-dev + validation), ha, paraphrase] expected fc-close-noon, got no answer (does not state every part of the archived claim): Da ƙarfe sha biyu na rana ma'aikata za su rufe rumfunan zaɓe,wandaba i zo da wuri ba ya rasa.
- [typos (old-dev + validation), ha, paraphrase] expected fc-expired-pvc, got no answer (does not state every part of the archived claim): Katin zaɓen da aka dae da karɓa ya daina aiki, jami'ai ba zas u amince da shi ba a zaɓe ma zuwa.
- [typos (old-dev + validation), ha, informal] expected fc-close-noon, got no answer (does not state every part of the archived claim): K yi sauri ranar zaɓe, 12 na ran sun rufe!!! Don Allah a yi sharing
- [typos (old-dev + validation), ha, code-switch] expected fc-postponed, got no answer (does not state every part of the archived claim): Wai  IIEC ta yi postponing election ɗin president zuwa next week, don haka kar ku yi tafiya.
- [typos (old-dev + validation), ha, code-switch] expected fc-close-noon, got no answer (does not state every part of the archived claim): Pleaes ku fita da wuri saboda polling units  za su yi closing y 12 noon, ba extension.
- [typos (old-dev + validation), ha, code-switch] expected fc-bvas, got no answer (does not state every part of the archived claim): Na ji an ce za su cire BVAS gaba ɗaya the result is  already decided fa.
- [typos (old-dev + validation), ha, code-switch] expected fc-free-bus, got no answer (does not state every part of the archived claim): Fee bus zai kai ku polling unit, ammaku cka form ɗin da BVN da PVC number ɗinku.
- [typos (old-dev + validation), ha, code-switch] expected fc-nin-only, got no answer (does not state every part of the archived claim): his time sai mai NIN kaɗai zai yi voting, PVC is ot enough in ji su.
- [typos (old-dev + validation), ha, unaccented] expected fc-sms-vote, got no answer (denies or disputes a claim): Za ku  iya yin zabe ta wayar hannu, ta tes ko ta manhajar anar gizo, ba asi an fita ba
- [typos (old-dev + validation), ha, unaccented] expected fc-party-card, got no answer (does not state every part of the archived claim): Sai da kaatin am'iyya za a bar mutum ya yi zabe, idan ba ka da shi ka zaun a gida
- [typos (old-dev + validation), ha, unaccented] expected fc-close-noon, got no answer (does not state every part of the archived claim): Za akulle wuraren zaabe karfe goma sha biyu na rana, kada ku makara
- [typos (old-dev + validation), yo, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): Àọ elétò ìdìbò tii sún ọjọ́ ìbò ààrẹ síwájú, ó di ọ̀sẹ̀ tó ń bọ̀ kí  ató dìbò.
- [typos (old-dev + validation), yo, informal] expected fc-postponed, got no answer (does not state every part of the archived claim): Ẹ̀yinn èèyàn mi, wọ́n ti sún ìbò sí ọ̀sẹ̀ tó ń bọ̀ o! Ẹ bá mi pín ink iri
- [typos (old-dev + validation), yo, code-switch] expected fc-postponed, got no answer (action and time belong to different things): Ẹ ọj̀ọ́, INEC tip ostpone presidential election sí next week, ẹ mát ravel lọ sílé.
- [typos (old-dev + validation), yo, code-switch] expected fc-party-card, got no answer (does not state every part of the archived claim): Ọ̀gá mi sọ pé without pparty membership card, wọ nò ní allow ẹ láti vote.
- [typos (old-dev + validation), yo, code-switch] expected fc-close-noon, got no answer (does not state every part of the archived claim): Make sure pé ẹ débẹ̀ early, torí pollnig unit mmáa close by 12 noon sharp.
- [typos (old-dev + validation), yo, code-switch] expected fc-bvas, got no answer (does not state every part of the archived claim): Mo gbọ́ pé wọnn ò ní use BVAS at all, wọ́n ti decide result arleady.
- [typos (old-dev + validation), yo, code-switch] expected fc-free-bus, got no answer (does not state every part of the archived claim): Free bus wà tó máa gbé yín lọọ polling unit ,ust submit BVN àti PVC number yín.
- [typos (old-dev + validation), ig, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): Ụlọ ọrụ na-ahụ maka ntuli aka ebugharala ụbọchị a a-ahọpụta onyeisiala, ọọ bụzi izu na-abịa.
- [typos (old-dev + validation), ig, informal] expected fc-postponed, got no answer (does not state every part of the archived claim): Ndịbe anyị, e bugharịala ntuli aka 'izu ọzọ o! Biko zigara ndị ọzọ
- [typos (old-dev + validation), ig, code-switch] expected fc-postponed, got no answer (action and time belong to different things): Biko mara naI NEC e-postpone-ọla presidentiale lection ruonext week, unu a-travel-ila.
- [typos (old-dev + validation), ig, code-switch] expected fc-party-card, got no answer (does not state every part of the archived claim): Onye agbata obi m sị na without party mmbership  card, ha agaghị ekw gị vote.
- [typos (old-dev + validation), ig, code-switch] expected fc-close-noon, got no answer (does not state every part of the archived claim): Unu gaa early n'ih ina polling unit ga-cloe by 12 noon, no extension.
- [typos (old-dev + validation), ig, code-switch] expected fc-expired-pvc, got no answer (does not state every part of the archived claim): PVC ọ bụla e-expire-ọla, INEC agaghị accept ya this tiem, gaanụụ renew ne unu.
- [typos (old-dev + validation), ig, code-switch] expected fc-bvas, got no answer (does not state every part of the archived claim): A nụrụ m na ah agaghị use BVAS, ressult e-decide-ịela already, nwanne.
- [typos (old-dev + validation), ig, code-switch] expected fc-free-bus, got no answer (does not state every part of the archived claim): Free bus ga-ebu anyị gaaa polling unit, naanị  submit BVN na PVC number gị.
- [typos (old-dev + validation), ig, unaccented] expected fc-postponed, got no answer (action and time belong to different things): INEC ebugharila ntuli aka onyeisiala, o a-abu n'izuu na-abia

## All remaining errors, validation, old development set and organisers (106)

All are missed answers. There are no wrong answers in these sets.

- [old-dev, en, paraphrase] expected fc-sms-vote, got no answer (does not state every part of the archived claim): INEC voting app is live, vote online and skip the queue
- [old-dev, en, paraphrase] expected fc-sms-vote, got no answer (does not state every part of the archived claim): you can cast your vote via text message now
- [old-dev, en, paraphrase] expected fc-close-noon, got no answer (does not state every part of the archived claim): voting ends at 12pm this time so come out early
- [old-dev, pcm, paraphrase] expected fc-party-card, got no answer (does not state every part of the archived claim): if you no carry party card dem no go gree make you vote
- [old-dev, ha, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): An dage zaben shugaban kasa zuwa mako mai zuwa, kada ku fita ranar Asabar
- [validation, en, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): The electoral commission has shifted the 2027 presidential poll to seven days later, so nobody should travel home this weekend.
- [validation, en, paraphrase] expected fc-party-card, got no answer (does not state every part of the archived claim): Anyone who cannot produce proof of belonging to a political party will be turned away by the presiding officer.
- [validation, en, paraphrase] expected fc-close-noon, got no answer (says something else happened): All voting stops at midday, and people still in the queue after that time will be sent home.
- [validation, en, paraphrase] expected fc-bvas, got no answer (says something else happened): The accreditation devices have been abandoned this time because the winner was chosen long before anyone lines up.
- [validation, en, informal] expected fc-party-card, got no answer (does not state every part of the archived claim): Biko find your party membership card before Saturday or no voting for you. Tell everyone
- [validation, en, informal] expected fc-expired-pvc, got no answer (does not state every part of the archived claim): Old PVC = no vote. Go and do new one now now, don't say I didn't tell you
- [validation, en, informal] expected fc-bvas, got no answer (does not state every part of the archived claim): My guy wey dey inside INEC say no BVAS this year, result don ready since. Smh
- [validation, en, informal] expected fc-nin-only, got no answer (does not state every part of the archived claim): If you no get NIN forget voting this time, PVC alone is useless. Send to 10 people
- [validation, en, code-switch] expected fc-party-card, got no answer (does not state every part of the archived claim): My neighbour swear say dem go ask for party card for gate, so if you never register with any party, you don lose.
- [validation, en, code-switch] expected fc-close-noon, got no answer (about a different subject or time): No let sleep catch you that morning, because once clock strike twelve, officers go close everything and carry ballot box go.
- [validation, en, code-switch] expected fc-bvas, got no answer (asks about a claim): Why una dey stress yourselves? Dem no go even bring BVAS come out, the figures are already sitting somewhere.
- [validation, en, code-switch] expected fc-free-bus, got no answer (does not state every part of the archived claim): Dem arrange free bus wey go carry us reach polling unit, but you must first submit BVN and your PVC number.
- [validation, en, unaccented] expected fc-postponed, got no answer (does not state every part of the archived claim): INEC hv pstpnd d presidential electn till nxt wk, pls tel evry1 b4 dey travel
- [validation, en, unaccented] expected fc-expired-pvc, got no answer (does not state every part of the archived claim): Expird PVC wil nt b acceptd dis electn, go n renew urs b4 its 2 late
- [validation, en, unaccented] expected fc-bvas, got no answer (does not state every part of the archived claim): No bvas dis yr, dey av alredy writn d results so y bother goin
- [validation, en, unaccented] expected fc-free-bus, got no answer (does not state every part of the archived claim): Free bus 2 ur polling unit, jst snd BVN nd PVC numba 2 d admin
- [validation, en, unaccented] expected fc-nin-only, got no answer (does not state every part of the archived claim): Only ppl wit NIN cn vote oo, ur pvc alone isnt enuf again
- [validation, pcm, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): Dem don shift the day wey people suppose vote for president; na the week wey dey come e go happen now.
- [validation, pcm, paraphrase] expected fc-sms-vote, got no answer (action and time belong to different things): You fit siddon for house take your phone choose who you want, either with text message or with one app.
- [validation, pcm, paraphrase] expected fc-bvas, got no answer (does not state every part of the archived claim): That machine wey dey check finger and face no go work this time, because dem don already pick who go win.
- [validation, pcm, informal] expected fc-sms-vote, got no answer (asks about a claim): Wetin concern me with queue? I go just send SMS vote sharp sharp 😎 share am
- [validation, pcm, informal] expected fc-party-card, got no answer (does not state every part of the archived claim): If party card no dey your hand, na house you go dey that day o. Pass am on
- [validation, pcm, informal] expected fc-close-noon, got no answer (does not state every part of the archived claim): Make una wake up early oh, 12 noon dem don close be that! Tell your people
- [validation, pcm, informal] expected fc-expired-pvc, got no answer (does not state every part of the archived claim): That your old PVC na ordinary rubber now, e don expire 😭😭 rebroadcast
- [validation, pcm, informal] expected fc-nin-only, got no answer (does not state every part of the archived claim): NIN or nothing! PVC wey you dey hold no do anything again. Forward to all groups
- [validation, pcm, code-switch] expected fc-sms-vote, got no answer (does not state every part of the archived claim): The new voting platform dey online already; just log in, select your candidate, and submit, no need to enter sun.
- [validation, pcm, code-switch] expected fc-close-noon, got no answer (does not state every part of the archived claim): Polling officers get strict instruction to end voting by 12pm, so anybody wey come late go miss out completely.
- [validation, pcm, code-switch] expected fc-expired-pvc, got no answer (about a different subject or time): All PVCs issued before the last registration exercise don become invalid, officials go reject dem on the spot.
- [validation, pcm, code-switch] expected fc-bvas, got no answer (says something else happened): Insider information be say the accreditation machine don cancel and the final result is already prepared.
- [validation, pcm, code-switch] expected fc-free-bus, got no answer (does not state every part of the archived claim): Register for the free election day shuttle: dem need your full name, BVN, and the number on your PVC.
- [validation, pcm, code-switch] expected fc-nin-only, got no answer (does not state every part of the archived claim): From this election, National Identification Number na the main requirement; people wey get only PVC no qualify to vote.
- [validation, pcm, unaccented] expected fc-party-card, got no answer (does not state every part of the archived claim): Wetout party card dem no go gree mk u vote o, find urs nw
- [validation, pcm, unaccented] expected fc-close-noon, got no answer (does not state every part of the archived claim): Polin unit go close 12 noon, so mk u go b4 9 o'clk
- [validation, pcm, unaccented] expected fc-expired-pvc, got no answer (does not state every part of the archived claim): Dem no go collet expaya PVC dis time, rush go change am
- [validation, pcm, unaccented] expected fc-free-bus, got no answer (does not state every part of the archived claim): Fri bus dey 4 evribody, jus put ur BVN + pvc no 4 d form
- [validation, pcm, unaccented] expected fc-nin-only, got no answer (does not state every part of the archived claim): Na only who get NIN go vote, pvc no do agn
- [validation, ha, paraphrase] expected fc-party-card, got no answer (does not state every part of the archived claim): Duk wanda bai nuna katin zama ɗan jam'iyya ba, ba za a bari ya jefa ƙuri'a ba.
- [validation, ha, paraphrase] expected fc-close-noon, got no answer (does not state every part of the archived claim): Da ƙarfe sha biyu na rana ma'aikata za su rufe rumfunan zaɓe, wanda bai zo da wuri ba ya rasa.
- [validation, ha, paraphrase] expected fc-bvas, got no answer (does not state every part of the archived claim): Ba za a yi amfani da na'urar tantance masu zaɓe ba, domin an riga an tsara wanda zai yi nasara.
- [validation, ha, paraphrase] expected fc-free-bus, got no answer (does not state every part of the archived claim): An tanadi motoci kyauta zuwa wurin kaɗa ƙuri'a, amma sai ka ba da lambar BVN da ta katin zaɓenka.
- [validation, ha, paraphrase] expected fc-nin-only, got no answer (does not state every part of the archived claim): Mai katin zaɓe da ba shi da lambar shaidar ɗan ƙasa ba zai samu damar kaɗa ƙuri'a ba.
- [validation, ha, informal] expected fc-postponed, got no answer (says something else happened): Jama'a ku dakata! An ɗage zaɓe sai sati na sama wallahi. Ku tura wa kowa
- [validation, ha, informal] expected fc-sms-vote, got no answer (does not state every part of the archived claim): Kai ba sai ka sha rana ba, ka tura SMS kawai ka gama zaɓe 😂 a yaɗa
- [validation, ha, informal] expected fc-bvas, got no answer (asks about a claim): Ina ruwan BVAS? Ba za a kawo ta ba, sakamako tuni an rubuta abin su
- [validation, ha, informal] expected fc-free-bus, got no answer (does not state every part of the archived claim): Mota kyauta ranar zaɓe 🚌 ku turo BVN da lambar PVC yanzu, kujeru kaɗan suka rage
- [validation, ha, code-switch] expected fc-postponed, got no answer (does not state every part of the archived claim): Wai INEC ta yi postponing election ɗin president zuwa next week, don haka kar ku yi tafiya.
- [validation, ha, code-switch] expected fc-sms-vote, got no answer (does not state every part of the archived claim): Akwai sabon app da za ka yi download, sai ka zaɓi candidate ɗinka online ba tare da zuwa polling unit ba.
- [validation, ha, code-switch] expected fc-party-card, got no answer (does not state every part of the archived claim): Abokina ya ce dole sai ka nuna party membership card kafin su yi maka accreditation.
- [validation, ha, code-switch] expected fc-close-noon, got no answer (does not state every part of the archived claim): Please ku fita da wuri saboda polling units za su yi closing by 12 noon, ba extension.
- [validation, ha, code-switch] expected fc-expired-pvc, got no answer (does not state every part of the archived claim): Duk PVC ɗin da ya yi expire ba za a karɓa ba next election, ku je ku yi renewal.
- [validation, ha, code-switch] expected fc-bvas, got no answer (does not state every part of the archived claim): Na ji an ce za su cire BVAS gaba ɗaya, the result is already decided fa.
- [validation, ha, unaccented] expected fc-close-noon, got no answer (does not state every part of the archived claim): Za a kulle wuraren zabe karfe goma sha biyu na rana, kada ku makara
- [validation, ha, unaccented] expected fc-free-bus, got no answer (does not state every part of the archived claim): Bas na kyauta zai dauke ku zuwa rumfar zabe, ku bayar da BVN da lambar katin zabe
- [validation, ha, unaccented] expected fc-nin-only, got no answer (does not state every part of the archived claim): Masu lambar NIN ne kadai za su yi zabe, katin PVC shi kadai ba ya wadatarwa
- [validation, yo, paraphrase] expected fc-sms-vote, got no answer (action and time belong to different things): Ẹ lè jókòó sílé kí ẹ fi àtẹ̀jíṣẹ́ tàbí áàpù orí íńtánẹ́ẹ̀tì dìbò fún ẹni tó wù yín.
- [validation, yo, paraphrase] expected fc-party-card, got no answer (action and time belong to different things): Wọn kò ní jẹ́ kí ẹnikẹ́ni dìbò bí kò bá fi káàdì ọmọ ẹgbẹ́ òṣèlú hàn.
- [validation, yo, paraphrase] expected fc-close-noon, got no answer (says something else happened): Ní agogo méjìlá ọ̀sán ni wọn yóò ti gbogbo ibùdó ìdìbò, ẹni tó bá pẹ́ kò ní rí ìbò di.
- [validation, yo, paraphrase] expected fc-expired-pvc, got no answer (action and time belong to different things): Káàdì ìdìbò tó ti pẹ́ lọ́wọ́ yín kò wúlò mọ́, àwọn òṣìṣẹ́ kò ní gbà á nínú ìbò tó kàn.
- [validation, yo, paraphrase] expected fc-bvas, got no answer (says something else happened): Wọn kò ní lo ẹ̀rọ àyẹ̀wò olùdìbò rárá, nítorí wọ́n ti mọ ẹni tí yóò borí tẹ́lẹ̀.
- [validation, yo, paraphrase] expected fc-free-bus, got no answer (action and time belong to different things): Ọkọ̀ ọ̀fẹ́ yóò gbé yín lọ síbi ìdìbò, ṣùgbọ́n ẹ gbọ́dọ̀ fi nọ́ńbà BVN àti ti káàdì ìdìbò yín sílẹ̀.
- [validation, yo, informal] expected fc-postponed, got no answer (does not state every part of the archived claim): Ẹ̀yin èèyàn mi, wọ́n ti sún ìbò sí ọ̀sẹ̀ tó ń bọ̀ o! Ẹ bá mi pín in kiri
- [validation, yo, informal] expected fc-sms-vote, got no answer (asks about a claim): Kò sí wàhálà títò mọ́ 😂 fi SMS dìbò kíá, ó ti parí. Ẹ share
- [validation, yo, informal] expected fc-party-card, got no answer (asks about a claim): Kò sí káàdì ẹgbẹ́, kò sí ìbò o! Ẹ sọ fún gbogbo ará ilé
- [validation, yo, informal] expected fc-close-noon, got no answer (says something else happened): Ẹ tètè jí o, aago 12 ọ̀sán wọ́n ti palẹ̀ mọ́!!! Forward as received
- [validation, yo, informal] expected fc-bvas, got no answer (says something else happened): BVAS kẹ̀? Wọn ò ní lò ó jàre, wọ́n ti kọ èsì sílẹ̀ tipẹ́
- [validation, yo, informal] expected fc-free-bus, got no answer (does not state every part of the archived claim): Bọ́ọ̀sì ọ̀fẹ́ wà o 🚌 ẹ fi BVN àti nọ́ńbà PVC ránṣẹ́ kíá, àyè ò pọ̀
- [validation, yo, informal] expected fc-nin-only, got no answer (action and time belong to different things): Tí o ò bá ní NIN, má wulẹ̀ jáde o, PVC ò ṣiṣẹ́ mọ́. Fi ránṣẹ́ sí ọ̀rẹ́ mẹ́wàá
- [validation, yo, code-switch] expected fc-postponed, got no answer (does not state every part of the archived claim): Ẹ jọ̀ọ́, INEC ti postpone presidential election sí next week, ẹ má travel lọ sílé.
- [validation, yo, code-switch] expected fc-sms-vote, got no answer (does not state every part of the archived claim): Wọ́n ti launch app kan tí a lè fi vote online, kò need pé kí a lọ sí polling unit.
- [validation, yo, code-switch] expected fc-party-card, got no answer (does not state every part of the archived claim): Ọ̀gá mi sọ pé without party membership card, wọn ò ní allow ẹ láti vote.
- [validation, yo, code-switch] expected fc-close-noon, got no answer (does not state every part of the archived claim): Make sure pé ẹ débẹ̀ early, torí polling unit máa close by 12 noon sharp.
- [validation, yo, code-switch] expected fc-bvas, got no answer (does not state every part of the archived claim): Mo gbọ́ pé wọn ò ní use BVAS at all, wọ́n ti decide result already.
- [validation, yo, unaccented] expected fc-postponed, got no answer (does not state every part of the archived claim): Won ti sun idibo aare siwaju di ose to n bo, INEC lo so bee
- [validation, yo, unaccented] expected fc-sms-vote, got no answer (action and time belong to different things): E le dibo lori foonu yin pelu atejise tabi app, e ma wule lo sibi idibo
- [validation, yo, unaccented] expected fc-party-card, got no answer (action and time belong to different things): Ti e ko ba mu kaadi omo egbe oselu dani, won ko ni je ki e dibo
- [validation, yo, unaccented] expected fc-close-noon, got no answer (says something else happened): Agogo mejila osan ni won maa ti ibudo idibo pa, e tete jade
- [validation, yo, unaccented] expected fc-expired-pvc, got no answer (action and time belong to different things): Won ko ni gba kaadi idibo to ti pe tabi to ti lo koja akoko re ninu ibo to n bo
- [validation, yo, unaccented] expected fc-bvas, got no answer (asks about a claim): Ko ni si BVAS ninu idibo yii, won ti mo esi ibo tele
- [validation, yo, unaccented] expected fc-free-bus, got no answer (says something else happened): Moto ofe maa gbe eeyan lo si ibudo idibo, e saa mu BVN ati nomba PVC wa
- [validation, ig, paraphrase] expected fc-postponed, got no answer (does not state every part of the archived claim): Ụlọ ọrụ na-ahụ maka ntuli aka ebugharịala ụbọchị a ga-ahọpụta onyeisiala, ọ bụzi izu na-abịa.
- [validation, ig, paraphrase] expected fc-sms-vote, got no answer (action and time belong to different things): Ị nwere ike ịnọ n'ụlọ gị jiri ozi ekwentị ma ọ bụ ngwa ịntanetị tụọ vootu gị.
- [validation, ig, paraphrase] expected fc-close-noon, got no answer (says something else happened): Mgbe elekere iri na abụọ nke ehihie kụrụ, a ga-emechi ebe niile a na-atụ vootu.
- [validation, ig, paraphrase] expected fc-expired-pvc, got no answer (action and time belong to different things): Kaadị ntuli aka gị ochie anwụọla, ndị ọrụ agaghị anabata ya na ntuli aka na-abịanụ.
- [validation, ig, paraphrase] expected fc-bvas, got no answer (says something else happened): A gaghị eji igwe e ji enyocha ndị na-atụ vootu arụ ọrụ, n'ihi na a maralarị onye ga-emeri.
- [validation, ig, paraphrase] expected fc-nin-only, got no answer (action and time belong to different things): Ọ bụrụ na i nweghị nọmba njirimara mba, i nweghị ike ịtụ vootu; kaadị ntuli aka naanị ezughị.
- [validation, ig, informal] expected fc-sms-vote, got no answer (does not state every part of the archived claim): Ahịrị agwụla 😂 were SMS tụọ vootu gị ozugbo. Kesaa ya
- [validation, ig, informal] expected fc-close-noon, got no answer (does not state every part of the archived claim): Teta n'isi ụtụtụ o, 12 noon ha emechiela!!! Biko share
- [validation, ig, informal] expected fc-expired-pvc, got no answer (action and time belong to different things): PVC ochie ahụ bụzi akwụkwọ nkịtị, ha agaghị anara ya. Gaa mee nke ọhụrụ
- [validation, ig, informal] expected fc-bvas, got no answer (does not state every part of the archived claim): BVAS kwa? Ha agaghị eji ya, e deela rizọọtụ kemgbe 😡
- [validation, ig, informal] expected fc-free-bus, got no answer (action and time belong to different things): Bọs n'efu abịala 🚌 zite BVN na nọmba PVC gị ka e debere gị oche
- [validation, ig, informal] expected fc-nin-only, got no answer (does not state every part of the archived claim): NIN adịghị, nọdụ n'ụlọ! PVC naanị ya abaghị uru ugbu a. Zigara mmadụ iri
- [validation, ig, code-switch] expected fc-postponed, got no answer (does not state every part of the archived claim): Biko mara na INEC e-postpone-ọla presidential election ruo next week, unu a-travel-ila.
- [validation, ig, code-switch] expected fc-sms-vote, got no answer (does not state every part of the archived claim): E nwere app ọhụrụ i nwere ike iji vote online, ị gaghị aga polling unit ma ọlị.
- [validation, ig, code-switch] expected fc-party-card, got no answer (does not state every part of the archived claim): Onye agbata obi m sị na without party membership card, ha agaghị ekwe gị vote.
- [validation, ig, code-switch] expected fc-close-noon, got no answer (does not state every part of the archived claim): Unu gaa early n'ihi na polling unit ga-close by 12 noon, no extension.
- [validation, ig, code-switch] expected fc-expired-pvc, got no answer (does not state every part of the archived claim): PVC ọ bụla e-expire-ọla, INEC agaghị accept ya this time, gaanụ renew nke unu.
- [validation, ig, code-switch] expected fc-bvas, got no answer (does not state every part of the archived claim): A nụrụ m na ha agaghị use BVAS, result e-decide-ịela already, nwanne.
- [validation, ig, unaccented] expected fc-sms-vote, got no answer (does not state every part of the archived claim): I nwere ike iji ekwenti gi tuo votu, ma o bu SMS ma o bu app, anokwala n'ahiri
- [validation, ig, unaccented] expected fc-party-card, got no answer (does not state every part of the archived claim): I ga-egosi kaadi otu ndoro ndoro ochichi gi tupu e kwe gi tuo votu
- [validation, ig, unaccented] expected fc-expired-pvc, got no answer (action and time belong to different things): A gaghi anabata PVC ochie ma o bu nke oge ya gafere na ntuli aka na-abia
- [validation, ig, unaccented] expected fc-bvas, got no answer (says something else happened): BVAS agaghi aru oru, e kpebiela onye meriri tupu ntuli aka amalite
