# AI assistance disclosure

> **DRAFT. The team must check, correct and sign off this page.** "Not recorded" means the repository holds no record of it. We did not guess.

## What is already known

AI tools helped draft code, tests, data and text for Tabbat. This includes these submission documents and the non-English test wording.

The repository records two related facts:

- An AI agent drafted the validation and held-out claim sets on 3 December 2026 ([datasheet.md](datasheet.md)).
- Pidgin, Hausa, Yorùbá and Igbo voter text was drafted with AI. On 10 December 2026 native speakers (names withheld) reviewed every Pidgin, Hausa, Yorùbá and Igbo string the app shows on 10 December 2026 and found it correct ([language-review.md](language-review.md)).

We have no complete record of how much each person or tool wrote. Work existed before it was saved in this repository; the first Tabbat commit is dated 3 December 2026 and is not the start date of the project.

## Tools used

| Tool and version | Who used it | Used for | Dates |
|---|---|---|---|
| Claude Code, with the Claude Opus 5.5 model | Oluwatobi Olatunji (commit author), who directed the work and approved each step | Code, tests, evaluation runs, documents, screenshots, the demo video, the GitHub check, the Railway deployment and the TestFlight upload (details below) | 8 to 10 December 2026: 100 commits, each with a `Co-Authored-By: Claude Opus 5.5` line (20 on 8 December, 76 on 9 December, 4 on 10 December, before this page was updated) |
| AI tools used from 3 to 5 December 2026 | Not recorded | Code, tests, data and text (see "What is already known") | 47 commits on 3 to 5 December carry no AI line. Git does not say which tools, if any, helped |

## What the AI agent did from 8 to 10 December 2026

People decided; the agent did the work and reported back. Every item below is in the git history.

- **Code:** reverted an unfinished matcher; per-person staff accounts with roles and an audit log; encrypted signing keys; signed SMS and USSD callbacks; closed staff pages in the public demo; the SQLite store; the 35 public fact-check entries; a stricter doubt check; the phone apps' notice rules made the same as the server's; key pinning for release builds of both phone apps.
- **Tests and evaluation:** new tests and fixes to two unreliable tests; ran each sealed test set as recorded in the evaluation reports; development evaluations; the embedding experiment.
- **Documents:** this repository's README files, model card, safety statement, datasheet, threat model, methodology, architecture, deployment guides, review sheets and Demo Day kit.
- **Evidence:** 37 screenshots and the demo video.
- **Operations, each approved by the team lead:** the GitHub check, the Railway deployment, the pull requests and the TestFlight upload.
- **Not done by AI:** choosing the problem and the fact-check sources, approving pushes, merges, spending and deployment, and the native-speaker review of the translations.

## By part

"Not recorded" means the repository does not say. The team should replace it with what really happened.

| Part | AI helped? | What people wrote or changed | How a person checked it | Checked by |
|---|---|---|---|---|
| Idea and problem choice | Not recorded | Not recorded | Not recorded | Not recorded |
| App code | Yes. From 8 December, Claude Code wrote most changes | The team lead chose what to build and approved each change | Automated tests, type check, build and a GitHub check on every change; an AI review pass on 9 December. No record of a line-by-line human review | Not recorded |
| Tests and evaluation scripts | Yes | Not recorded | Tests run on every change. Sealed test sets were not used for tuning. The second sealed set was run once ([evaluation-final2.md](evaluation-final2.md)). The first was run twice, and the matcher changed in between, so only its first run is clean ([evaluation-final.md](evaluation-final.md)) | Not recorded |
| Demo and test data | Yes | Not recorded | Labelled as invented. No record of a human read-through | Not recorded |
| Voter translations | Yes, drafted with AI | No corrections were needed | A native speaker for each language checked every row of the review sheet ([language-review.md](language-review.md)) | Native speakers, names withheld, 10 December 2026 |
| Documents | Yes | Not recorded | Checked against the code by the AI agent that wrote them. A team member must still read them | Not yet |
| Design and pictures | Not recorded | Not recorded | Not recorded | Not recorded |
| Demo video and speech | The script was drafted with AI help ([demo-video-script.md](demo-video-script.md)) | Recorded on 9 December 2026 by an AI agent (Claude Code): it drove the real app in a browser and the iPhone simulator, and narrated with a computer voice (macOS `say`). Nothing in it is mocked | Not yet | Not yet |

Automated tests can find some code errors. They do not prove that a person has read the code or that facts and translations are right.

## AI used by the app itself

- Voter checking and reading order work without a generative AI model.
- A fact-checker can ask for a draft. If set up, it may use an open-weight model or Claude; otherwise it uses a template. A person must approve before publication.
- Ask Tabbat can use AI to plan a chart. If not set up, it uses built-in rules.
- Read-aloud can use Kokoro or the browser's voice.

The demo does not need these services. See [model-card.md](model-card.md).

## Responsibility

The team is responsible for checking this work and for what it submits.

Completed by: not yet signed. A team member signs here before submission.

Date: the date of signing.
