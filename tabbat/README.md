# Tabbat

**Tabbat helps people check whether an election message was signed by the body it names. If it cannot tell, it sends the message to a person.**

The name comes from the Hausa *tabbata*: "to be certain". Built by 10x Brains for the AI4Elections Hackathon, Track 1.

Judges: the [repository README](../README.md) lists every part of the submission package.

> **Prototype with invented data.** It is not an INEC service, and INEC has not endorsed it. The demo's election date, 20 February 2027, is made up and is **not the real date**. Do not use Tabbat for real voting decisions.

## How it works

| Step | Question | Possible answer |
|---|---|---|
| 1 | Was this message signed? | Official, altered or outdated |
| 2 | Has a person already fact-checked this claim? | The published fact-check and its source |
| 3 | Neither? | "Not verified", with a ticket for a person |

Only a signature can say "official". Only a person can decide that a claim is false. A computer may match a new message to that person's earlier verdict.

## Try it

You need Node.js 22.13 or newer (check with `node -v`). Older versions lack the built-in SQLite module the app uses. You do not need a database or a paid service.

```bash
cd tabbat
npm install
npm run dev
```

Open http://localhost:3000. The checker is at http://localhost:3000/check. Demo data appears by itself. For the staff pages, run `npm run staff -- demo` once: it makes sample accounts and prints their passwords (local copies only).

```bash
npm test       # automatic checks
npm run eval   # rebuild the main evaluation reports
```

`npm run reset` deletes your local demo data. We have checked the code on macOS only, not on Windows or Linux.

## Screens

| Screen | Path | Use |
|---|---|---|
| Home | `/` | What Tabbat does, in three steps |
| Check | `/check` | Check a message or ticket |
| Phone | `/phone` | Try simulated SMS and USSD |
| Social | `/social` | Try a simulated X feed |
| Issuers | `/issuer` | Sign and withdraw notices |
| Fact-checkers | `/review` | Review messages and publish answers |
| Monitoring | `/monitor` | Follow sample voting rumours |
| Registry | `/registry` | Check the signed list |
| Dashboard and Ask | `/dashboard`, `/ai` | See totals |
| Transparency | `/transparency` | See public results |

## Results

All test data is synthetic. Precision means how many answers were right. Recall means how many known claims were found.

| Test | Result | What it means |
|---|---|---|
| Final matching test, sealed and run once | **11 of 144 known claims found (7.6% recall). All 11 answers right (100% precision, 95% range 74–100%).** 0 of 36 denials matched | Careful, but misses most rumours |
| Same test, recall by language | English 12.5%, Hausa 4.2%, Yorùbá 14.6%, **Pidgin 0%, Igbo 0%** | Too weak for real use |
| Same test, simple word overlap | 12.5% recall, 41.9% precision | Finds more, makes more mistakes |
| Older matching test | 0 of 160 found; no precision to report | Stale: its totals were known before the matcher changed |
| Organisers' 300 claims | 0 answered from the archive; 300 sent to people | No wrong matches, and no help from matching |
| Reading order on those claims | 184 messages to find 80% of false claims; a keyword list needs **136** | The simple list wins |
| Edited notices wrongly called official | 1,407 before; **0 of 4,470** now | Fix written while seeing these cases |
| Harmless changes wrongly called altered | 88 before; **103 of 1,006** now | More false alarms |
| Text cleaning | 92.3% of 196 cases | Target of 100% missed |

Sources: [final matching](docs/evaluation-final.md), [older and organisers' tests](docs/evaluation-claims.md), [edited notices](docs/altered-notice-test.md), [text cleaning](docs/evaluation-report.md). Speed on one laptop, before the final code: [load test](docs/load-test.md).

## Main limits

- Recall is far too low. Eleven right answers are too few to promise high precision.
- "0 of 4,470" does not prove every edit is caught. A full stop after a time, brackets, colons and quote marks are still ignored.
- There is no record that a native speaker checked the Pidgin, Hausa, Yorùbá or Igbo text. The older test texts were AI-drafted.
- No test by a voter, fact-checker or outside security expert is recorded.
- One account per person, with roles, but one approver can still publish alone and there is no two-step sign-in. Keys are encrypted on the server, with the encryption key in the same server's settings.
- Redaction misses names, addresses and some numbers and links.
- It reads text, not images, sound or video.
- Library fixes found by the security check are not applied yet.

More: [safety and limitations](docs/safety-and-limitations.md), [security check](docs/security-check.md), [accessibility check](docs/accessibility-check.md).

## Privacy and public demo

Tabbat does not write sender phone numbers or chat IDs to its data files. Unmatched text is partly redacted and kept for 30 days by default. Please do not enter private details.

`TABBAT_PUBLIC_DEMO=true` closes staff tools, posting, AI and voices. It is on in Docker and off locally. See the [deployment guide](docs/aws-deploy.md).

## AI use

Core checks work without generative AI. Optional AI can write drafts, and a person must approve every draft. AI tools also helped make this project: [disclosure draft](docs/ai-assistance-disclosure.md).

## Documents

- **Start:** [problem](docs/problem-statement.md), [method](docs/methodology.md), [checklist](docs/template-checklist.md)
- **How it works:** [architecture](docs/architecture.md), [API](docs/api.md), [model card](docs/model-card.md), [data](docs/datasheet.md), [matching errors](docs/matching-errors.md)
- **Safety:** [limits](docs/safety-and-limitations.md), [threats](docs/threat-model.md), [monitoring](docs/monitoring.md)
- **Demo and next steps:** [script](docs/demo-script.md), [kit](docs/demo-kit.md), [public demo plan](docs/public-demo-plan.md), [growth and cost](docs/growth-cost-pilot.md), [language review](docs/language-review.md), [people kits](docs/kits/README.md)
- **Optional channels:** [WhatsApp](docs/whatsapp-setup.md), [live X](docs/x-live-setup.md)

Screenshots, demo video and hosted link: not added yet.

## Team and licence

10x Brains: Jhmeel Mikail (team lead, AI/ML) and Oluwatobi Olatunji (research, evaluation and languages).

Licence: [MIT](LICENSE) for our own work. Other work keeps its own licence: the fonts in `public/fonts/` (SIL Open Font License 1.1), the npm packages, and the organisers' files and data outside this folder.
