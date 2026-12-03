# Submission checklist

Checked against the organisers' files in this repository on 3 December 2026. "Partial" means a file exists but people or evidence are still needed.

Sources: [general rules](../../docs/01_technical_briefs/00_general_challenge_rules.md), [Track 1 brief](../../docs/01_technical_briefs/track1_information_integrity.md), [onboarding guide](../../docs/03_onboarding/onboarding_guide.md) and [templates](../../docs/05_templates/).

## Main package

| Requirement | Our file | Status | Still needed |
|---|---|---|---|
| Working prototype, README and setup | [README](../README.md) | Partial | Run its steps on a clean machine; add hosted link if used |
| Public fork | Git remote `Tobby-King/-AI4Elections-Hackathon` | Not checked | Confirm it is public and contains the final branch |
| Open licence | none | **Missing** | Jhmeel Mikail's agreement; then add `LICENSE` |
| Problem statement, one page or less | [problem-statement.md](problem-statement.md) | Done | Team read |
| Methodology | [methodology.md](methodology.md) | Done | Team read |
| Evidence: metrics, test description, failures | [evaluation-final.md](evaluation-final.md), [evaluation-report.md](evaluation-report.md), [evaluation-claims.md](evaluation-claims.md), [altered-notice-test.md](altered-notice-test.md) | Done | Team read |
| Evidence: screenshots or recording | none found in git | **Missing** | Add clear synthetic examples |
| Model/system card | [model-card.md](model-card.md) | Partial | Named maintainer |
| Safety and limitations | [safety-and-limitations.md](safety-and-limitations.md) | Partial | Tick, sign and date |
| Datasheet | [datasheet.md](datasheet.md) | Partial | Owner, licence, creation details |
| Demo video, at most 3 minutes | [demo-script.md](demo-script.md) is only a script | **Missing** | Record, check length and add link |

The organisers list some files under `docs/05_templates/`. Ours are in `tabbat/docs/`. Confirm that this location is accepted; we did not edit the organisers' templates.

## Developer templates

| Template | Our file | Status | Still needed |
|---|---|---|---|
| ARCHITECTURE | [architecture.md](architecture.md) | Partial | Component owners; confirm old decisions and dates |
| API_REFERENCE_TEMPLATE | [api.md](api.md) | Done | It records where our paths and errors differ from the example |
| MODEL_CARD | [model-card.md](model-card.md) | Partial | Issue contact |
| DATASHEET | [datasheet.md](datasheet.md) | Partial | Same as above |
| SAFETY_AND_LIMITATIONS | [safety-and-limitations.md](safety-and-limitations.md) | Partial | Signature and checks |
| README_TEMPLATE | [README](../README.md) | Partial | Demo and video links, more tested systems, GitHub handles |
| EVALUATION_REPORT_TEMPLATE | [evaluation-report.md](evaluation-report.md), [evaluation-claims.md](evaluation-claims.md) | Partial | No test with people. [Accessibility check](accessibility-check.md) is by program only |
| CONTRIBUTING_AND_CODE_STYLE | none | **Missing** | Team must confirm its real branching and review practice |

## Rules

Documents state these rules. A person must still confirm team conduct.

| Rule | Evidence | Status |
|---|---|---|
| Nonpartisan | [monitoring.md](monitoring.md), `src/lib/monitor/safety.ts` | Partial; word list can miss names |
| No live electoral system | [safety-and-limitations.md](safety-and-limitations.md) | Team to confirm |
| Synthetic, public or authorised data | [datasheet.md](datasheet.md) | Partial; no separate personal-data scan |
| Human oversight | [architecture.md](architecture.md), section 5 | Partial; old verdict matches are automatic |
| Working prototype | app code | Other agents test it; not started for this checklist |
| Limits and safeguards stated | [safety-and-limitations.md](safety-and-limitations.md) | Done |
| Disclose AI help | [ai-assistance-disclosure.md](ai-assistance-disclosure.md) | Partial; team must fill in |
| Credit other work and licences | package files and font licences | Partial; team should check package notices |

## Track 1

| Success measure or risk | Our file | Status |
|---|---|---|
| Precision and recall by language | [evaluation-final.md](evaluation-final.md) | Done; weak and not native-reviewed |
| Calibration and abstention | same | Done |
| Simulated triage saved | [evaluation-claims.md](evaluation-claims.md), evaluation-report.md | Done; a keyword list beats Tabbat on the organisers' claims (136 against 184) |
| Paraphrase, typo and code-switch tests | evaluation-final.md | Done; weak results |
| 1C provenance | [methodology.md](methodology.md), [architecture.md](architecture.md) | Partial; tested faults fixed, punctuation gaps remain |
| 1B claim matching | evaluation-final.md | Partial; 7.6% recall, 100% precision on 11 answers |
| 1A claim triage | evaluation-report.md | Partial; synthetic only |
| 1D synthetic media guide | none | Not attempted; examples in the brief are choices |
| Silencing true speech, dialect bias, evasion and misuse | safety-and-limitations.md | Done in the document; risks remain |

## Onboarding and delivery

| Item | Status |
|---|---|
| Deadline: 13 December 2026; hour not stated in these files | Confirm |
| Official submission form or portal | Not found here; confirm |
| Code of Conduct signed by every member | Not checked |
| Team of 2 to 4, each member registered | Not checked; README lists 2 |
| Team contact and prize recipient agreed | Not checked |
| Participant agreement and intellectual property terms | Not checked |
