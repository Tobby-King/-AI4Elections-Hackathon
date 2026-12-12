# Submission checklist

First checked against the organisers' files on 3 December 2026. Updated on 9 December 2026.

Status words:

- **Done** means our document covers every part of the organisers' template or rule.
- **Human step** means the document is complete, but only a person can do the last step, such as signing, recording a video or confirming team conduct. We do not mark those as done on anyone's behalf.

Sources: [general rules](../../docs/01_technical_briefs/00_general_challenge_rules.md), [Track 1 brief](../../docs/01_technical_briefs/track1_information_integrity.md), [onboarding guide](../../docs/03_onboarding/onboarding_guide.md) and [templates](../../docs/05_templates/).

## Main package

| Requirement | Our file | Status | Still needed |
|---|---|---|---|
| Working prototype, README and setup | [README](../README.md) | Done | Tests, type check and build pass on a fresh copy of the branch. Human step: one team member runs the README steps on a different computer. Hosted demo: https://tabbat-production.up.railway.app/check ([railway-deploy.md](railway-deploy.md)) |
| Public fork | Git remote `Tobby-King/-AI4Elections-Hackathon` | Human step | Confirm it is public and contains the final branch. We did not check it from here |
| Open licence | [LICENSE](../LICENSE) | Done | MIT |
| Problem statement, one page or less | [problem-statement.md](problem-statement.md) | Done | Team read |
| Methodology | [methodology.md](methodology.md) | Done | Team read |
| Evidence: metrics, test description, failures | [evaluation-final2.md](evaluation-final2.md), [evaluation-final.md](evaluation-final.md), [evaluation-report.md](evaluation-report.md), [evaluation-claims.md](evaluation-claims.md), [altered-notice-test.md](altered-notice-test.md) | Done | Team read |
| Evidence: screenshots or recording | 37 screenshots with captions in [screenshots/README.md](screenshots/README.md); [demo video](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4) (2:53) | Done | Re-record if the app changes a lot before Demo Day |
| Model/system card | [model-card.md](model-card.md) | Done | Follows the organisers' template, section by section. Maintainers and issue contact are named |
| Safety and limitations | [safety-and-limitations.md](safety-and-limitations.md) | Done; human step | Follows the template, sections 1 to 6, and adds what is needed before any real-world testing. Human step: the team representative signs and dates section 6 |
| Datasheet | [datasheet.md](datasheet.md) | Done | Follows the template's eight parts. Owner and creation details are given |
| Demo video, at most 3 minutes | [demo-video-script.md](demo-video-script.md): timed script and shot list, 180 seconds or less; [demo-day-kit.md](demo-day-kit.md) for the offline copy | Done | [tabbat-demo.mp4](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4), 2:53, computer-voice narration. A team member should watch it once |

The organisers list some files under `docs/05_templates/`. Ours are in `tabbat/docs/`. On 11 December 2026 we added one line at the top of each template in `docs/05_templates/` that links to our filled-in file; the template text itself is unchanged. The root README links every item above in its first screen. Human step: confirm with the organisers that this location is accepted.

## Developer templates

| Template | Our file | Status | Still needed |
|---|---|---|---|
| ARCHITECTURE | [architecture.md](architecture.md) | Done | Component owners: both team members, as no split is recorded. Old decision dates are marked "Not recorded" rather than guessed |
| API_REFERENCE_TEMPLATE | [api.md](api.md) | Done | It records where our paths and errors differ from the example |
| MODEL_CARD | [model-card.md](model-card.md) | Done | Issue contact: the public GitHub repository |
| DATASHEET | [datasheet.md](datasheet.md) | Done | All eight parts |
| SAFETY_AND_LIMITATIONS | [safety-and-limitations.md](safety-and-limitations.md) | Done; human step | Signature and date |
| README_TEMPLATE | [README](../README.md) | Human step | The README has the video and demo links. It still needs the team members' GitHub handles |
| EVALUATION_REPORT_TEMPLATE | [evaluation-report.md](evaluation-report.md), [evaluation-claims.md](evaluation-claims.md), [evaluation-final2.md](evaluation-final2.md), [evaluation-final.md](evaluation-final.md) | Done | The reports state plainly that no test with people was run, and that the [accessibility check](accessibility-check.md) was by program only. Those are limits, not missing sections |
| CONTRIBUTING_AND_CODE_STYLE | [CONTRIBUTING.md](../CONTRIBUTING.md) | Done | Where the team has no written rule, the page says so |

## Rules

Documents state these rules. A person must still confirm team conduct.

| Rule | Evidence | Status |
|---|---|---|
| Nonpartisan | [monitoring.md](monitoring.md), `src/lib/monitor/safety.ts` | Done. Limit stated: the word list can miss names |
| No live electoral system | [safety-and-limitations.md](safety-and-limitations.md), section 1 | Done in the code and documents. Human step: the team confirms no member contacted INEC or IReV systems |
| Synthetic, public or authorised data | [datasheet.md](datasheet.md) | Done. A pattern search for personal data was run on 8 December 2026; its limits are stated |
| Human oversight | [architecture.md](architecture.md), section 5; [model-card.md](model-card.md), "Human oversight" | Done. Limit stated: a person wrote every verdict, but showing it for a matched message is automatic |
| Working prototype | app code | Done. `npm test`, `npm run typecheck` and `npm run build` pass; 7 known faults are marked in the tests |
| Limits and safeguards stated | [safety-and-limitations.md](safety-and-limitations.md) | Done |
| Disclose AI help | [AI declaration](ai-assistance-disclosure.md) | Done. It lists what AI does in Tabbat and the AI tools used to build it |
| Credit other work and licences | package files, font licences, [CONTRIBUTING.md](../CONTRIBUTING.md) "Licence" | Done. Packages and fonts keep their own licences. The organisers' claims are CC BY 4.0 and credited in [datasheet.md](datasheet.md) |

## Track 1

| Success measure or risk | Our file | Status |
|---|---|---|
| Precision and recall by language | [evaluation-final2.md](evaluation-final2.md) | Done; weak and not native-reviewed |
| Calibration and abstention | same | Done |
| Simulated triage saved | [evaluation-claims.md](evaluation-claims.md), evaluation-report.md | Done; a keyword list beats Tabbat on the organisers' claims (136 against 184) |
| Paraphrase, typo and code-switch tests | evaluation-final2.md, evaluation-final.md | Done; weak results (reworded 0 of 48, chat style 0 of 48) |
| 1C provenance | [methodology.md](methodology.md), [architecture.md](architecture.md), [altered-notice-test.md](altered-notice-test.md) | Done. Limit stated: punctuation gaps remain |
| 1B claim matching | evaluation-final3.md | Done. Third sealed set (AI-written, 240 texts, run once on commit `29fb335`, 11 December 2026): 68.0% recall (102 of 150), 98.1% precision (102 of 104), 56.7% no answer. Previous run (second sealed set, commit `8e1d987`): 15.6% recall, 100% precision. Limits stated: AI-written test text, the 8 original fact-checks still mostly missed, Yorùbá weakest. Full figures: [evaluation-final3.md](evaluation-final3.md), [evaluation-final2.md](evaluation-final2.md), [evaluation-final.md](evaluation-final.md) |
| 1A claim triage | evaluation-report.md | Done. Limit stated: synthetic data only, and a keyword list did better. Triage is described as a secondary helper |
| 1D synthetic media guide | none | Not in scope. The brief lists 1A to 1D as "example problem statements"; we chose 1A, 1B and 1C |
| Silencing true speech, dialect bias, evasion and misuse | safety-and-limitations.md | Done in the document; risks remain |

## Onboarding and delivery

| Item | Status |
|---|---|
| Deadline: 13 December 2026; hour not stated in these files | Human step: the onboarding guide says the organisers will confirm the time |
| Official submission form or portal | Human step: not named in these files; ask the organisers |
| Code of Conduct signed by every member | Human step: each member signs; we cannot check this from the repository |
| Team of 2 to 4, each member registered | Human step: the README lists 2 members; registration is outside the repository |
| Team contact and prize recipient agreed | Human step: a team decision, not recorded here |
| Participant agreement and intellectual property terms | Human step: read and accept the organisers' terms. Our code is MIT licensed |
