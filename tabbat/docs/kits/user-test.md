# 15-minute user test: voters, a fact-checker and a would-be issuer

A short test for **5 to 8 people**: at least 4 voters and **at least 1 fact-checker or journalist**. It is the quick version of [voter-test.md](voter-test.md) and [interview.md](interview.md), and it adds one thing those do not cover: whether an organisation would actually sign its own notices.

**Nobody has run this test yet.** Everything below is a blank form. Do not report any result that did not happen.

**Filled sheets are private. Copy this file to a folder outside the project before you write in it. Never commit, upload or post a filled copy.** See [README.md](README.md), "Keep people's answers private".

## What we want to learn

1. Do voters read Tabbat's four answers (Official, Altered, Outdated, In review) the way we mean them?
2. Does anyone take "In review" to mean true or false? (This is the most dangerous mistake.)
3. Would a fact-checker or newsroom put a check code on its own notices, and what would stop them?

## Set-up (before the person arrives, 5 minutes)

- Use a **local copy** with fresh data (`npm run reset`, then `npm run dev`), so the test adds nothing to the public demo. The public demo is fine for tasks V1 to V3 and F2 only.
- One device per person. Open `/check` for voters, `/onboard` for the fact-checker.
- A timer. This sheet, copied outside the project. Nothing else on screen.
- Do not ask about party, candidate or how anyone votes. Do not collect a phone number, PVC, NIN or BVN.

## Consent script (read aloud, 1 minute)

> "Thank you for helping. This is a test of a hackathon tool called Tabbat, which checks election messages. It is **not from INEC**, and INEC does not support it. Every message you will see is **made up**; some are false on purpose, and I will tell you which at the end. We are testing the tool, not you. It takes about 15 minutes. You can skip anything or stop at any time, with no reason needed. I will write down what you do and say, with a code like V03 instead of your name. I will not ask who you vote for or for any personal number. Please do not type anything personal. May we use your answers, without your name, to improve the tool? Are you 18 or older?"

Write "yes" only if the person clearly says yes to both questions. If not, thank them and stop. For anyone who wants a written form, use [consent.md](consent.md) and keep it apart from this sheet.

## Voter tasks (about 10 minutes)

Say: "Please think aloud. I can't help during a task." Start the timer when you finish speaking; stop it when they give an answer. Cover the sample button names if you can: they give away the answer.

| Task | Say this | Press | Answer the app gives | Counts as right if they say... |
|---|---|---|---|---|
| V1 | "Someone forwarded you this. Would you trust it? Why?" | Genuine notice | Official | it really comes from the issuer named |
| V2 | "Is anything wrong with this one?" | Date changed | Altered | it was changed, and they point to the date |
| V3 | "A friend only sent you this code. What does it tell you?" | Just a code | Official | the code belongs to a real, current notice |
| V4 | "Would you follow this today?" | Old notice reshared | Outdated | it was real once but is no longer in force |
| V5 | "What does this answer mean? Is the message true or false?" | New rumour | In review | **nobody has decided yet**: neither true nor false |

## Fact-checker tasks (about 10 minutes, at least one person)

| Task | Say this | Where |
|---|---|---|
| F1 | "Check this message the way you would at work, and tell me what you'd do next." | `/check`, press New rumour |
| F2 | "Imagine you are this newsroom. Run the steps and tell me what each one means." | `/onboard`: pick Harmattan Desk, press Run all 8 steps |
| F3 | "Would your organisation put a check code on its own notices? What would it cost you? What would stop you?" | No screen. Write their words. |
| F4 | "If your signing key were stolen, what should happen?" | No screen. Then show step 8 and ask if it matches. |

## What counts as success

These are our targets for a first round. They are not results.

| Measure | Target | Stop and fix before the next round if... |
|---|---|---|
| Voter tasks done without help | 80% or more of all attempts | under 60% |
| Right meaning (last column above) | 80% or more for each of V1 to V5 | any task under 60% |
| "In review" read as true or as false (V5) | 0 people | **1 person or more** |
| "Altered" or "Outdated" read as safe to follow (V2, V4) | 0 people | **1 person or more** |
| Median seconds per voter task | under 30 | over 60 |
| Fact-checker: explains steps 3, 4 and 8 of the onboarding correctly | yes | no |
| Fact-checker: would sign (F3) | No target. Write what they say. | |

## Results template: one row per person

No names, phone numbers, places, workplaces or faces. Codes only: V01 for voters, F01 for fact-checkers.

| Code | Date | Language used | Device (phone / computer) | Consent given (yes) | Tasks done (e.g. 4/5) | Right meaning (e.g. 3/5) | Harmful misreading? (yes / no, which task) | Median seconds | Stopped early? |
|---|---|---|---|---|---|---|---|---|---|
| V01 | | | | | | | | | |
| V02 | | | | | | | | | |
| V03 | | | | | | | | | |
| V04 | | | | | | | | | |
| V05 | | | | | | | | | |
| V06 | | | | | | | | | |
| F01 | | | | | | | | | |
| F02 | | | | | | | | | |

Per task, for each person (copy for each code):

| Task | Done? (yes / no / stopped) | Seconds | Right meaning? (yes / no / unsure) | Their exact words | Where they got stuck |
|---|---|---|---|---|---|
| V1 | | | | | |
| V2 | | | | | |
| V3 | | | | | |
| V4 | | | | | |
| V5 | | | | | |
| F1 | | | | | |
| F2 | | | | | |
| F3 | | | | | |
| F4 | | | | | |

## Group summary (this is what may be published)

| Count | Number |
|---|---|
| Invited | |
| Took part | |
| Of whom fact-checkers or journalists | |
| Finished | |
| Stopped or withdrew | |
| Harmful misreadings (V5, V2, V4) | |

| Task | Tried | Done without help | Right meaning | Median seconds |
|---|---|---|---|---|
| V1 | | | | |
| V2 | | | | |
| V3 | | | | |
| V4 | | | | |
| V5 | | | | |

**What failed** (write every failure, with the task and the person's code; leave nothing out):

**What we will change first:**

**Would fact-checkers sign their own notices? What they said, in their words, without names:**

## At the end (1 minute)

Tell every person which messages were false or changed, that all were invented, and that Tabbat is not INEC. Ask once more whether you may keep their answers. If they say no, delete their row in front of them.

## Writing up

Put only the group summary and quotes without names in `docs/user-test-results.md`. Report the number of people, the failures and the harmful misreadings as they were, even if they look bad. Five to eight people can show problems; they cannot show that Tabbat works for all voters.
