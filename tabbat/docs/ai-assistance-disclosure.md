# AI assistance disclosure

> **DRAFT. The team must complete, correct and sign off this page.** A blank means we do not yet know. Do not guess.

## What is already known

AI tools helped draft code, tests, data and text for Tabbat. This includes these submission documents and the non-English test wording.

The repository records two related facts:

- An AI agent drafted the validation and held-out claim sets on 3 December 2026 ([datasheet.md](datasheet.md)).
- Pidgin, Hausa, Yorùbá and Igbo voter text are drafts awaiting native review ([language-review.md](language-review.md)). That file does not say who or what drafted them.

We have no complete record of how much each person or tool wrote. Work existed before it was saved in this repository; the first Tabbat commit is dated 3 December 2026 and is not the start date of the project.

## Tools used (team to fill in)

| Tool and version | Who used it | Used for | Dates |
|---|---|---|---|
| | | | |
| | | | |
| | | | |

## By part (team to fill in)

| Part | AI helped? | What people wrote or changed | How a person checked it | Checked by |
|---|---|---|---|---|
| Idea and problem choice | | | | |
| App code | Yes | | | |
| Tests and evaluation scripts | Yes | | | |
| Demo and test data | Yes | | | |
| Voter translations | | | Native review not done | |
| Documents | Yes | | | |
| Design and pictures | | | | |
| Demo video and speech | | | | |

Automated tests can find some code errors. They do not prove that a person has read the code or that facts and translations are right.

## AI used by the app itself

- Voter checking and reading order work without a generative AI model.
- A fact-checker can ask for a draft. If set up, it may use an open-weight model or Claude; otherwise it uses a template. A person must approve before publication.
- Ask Tabbat can use AI to plan a chart. If not set up, it uses built-in rules.
- Read-aloud can use Kokoro or the browser's voice.

The demo does not need these services. See [model-card.md](model-card.md).

## Responsibility

The team is responsible for checking this work and for what it submits.

Completed by: ______________________________

Date: ______________________________
