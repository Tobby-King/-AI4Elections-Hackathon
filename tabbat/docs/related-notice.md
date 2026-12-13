# Related signed notice on "Not verified" answers (13 December 2026)

**What it does.** Sometimes an unsigned message matches no reviewed fact-check. The voter still gets "Not verified" and a ticket, exactly as before. Under that answer Tabbat may now add **"What the signed registry currently says on this topic"**. This shows the current signed notice on the same subject, with its check code and dates.

It is framed as context, not a verdict: "This does not say your message is false. Here is the official notice we hold on the same subject." Example: "INEC has postponed the election, stay at home" gets the signed notice *Date of the 2027 general elections*.

Code: `src/lib/related-notice.ts` and `relatedContext()` in `src/lib/tabbat.ts`. Tests: `tests/related-notice.test.ts`. Dev check: `npx tsx scripts/eval-related.mts [--list] [--sweep]`.

## Rules

- **Only "Not verified" answers get context.** The context is only ever added beside the answer. Outcome, headline, body, short text and ticket stay the same. A test checks this in all 5 languages. Fact-check, official, altered and outdated answers are unchanged and get no context.
- **Only current notices are shown.** Expired, superseded, withdrawn, revoked and not-yet-valid notices are never shown. Tests check an expired date, a superseded notice (Lagos PVC) and a notice withdrawn after signing.
- **Only the named or likely issuer:**
  - a national electoral body;
  - a state office only when the message names that state;
  - any other issuer only when the message names it.
- **Precision over recall.** Tabbat shows nothing for:
  - messages about another election (governorship, local council, party primaries);
  - local claims ("in our LGA", a state name);
  - other countries, or a past year;
  - other voting claims: BVAS, ink, results, vote by SMS or online, transport.

  For the election-date topic, the message must say that the date changed or that the vote is off. "Stay at home" alone is usually a threat, not a date claim.
- **Topics:** election date or postponement, polling hours, PVC collection, and polling-unit location. The cues reuse the slot check's 5-language word lists (`usesWords` in `claim-slots.ts`) and the triage cues (`LOGISTICS`, `STAY_AWAY` in `triage.ts`). Matching and triage decisions are not changed. The few extra words are AI-drafted.
- **Channels:**

  | Channel | What it shows |
  |---|---|
  | Web Check card | The notice card |
  | WhatsApp | The heading, the note and the notice text |
  | SMS and Telegram | One short context line, only if the whole verdict still fits within 459 characters (SMS). Otherwise the context is left out, and the verdict is never cut. The line ends "Send TB-… to read it". |
  | USSD | Nothing. USSD only takes check codes and tickets, never free text, so it never gives this kind of "Not verified". |
  | Ask Tabbat | Nothing. It answers questions about insights, not messages. |
  | Phone apps | Not changed. `/api/verify` now returns `context`, but the iOS and Android cards need new UI code (listed in human-steps.md). |

## Threshold, chosen on development data only

A message's topic score has these parts:

- 1 for the subject;
- 1 for each further cue group (date changed or vote off, stay-away, PVC deadline);
- 0.5 for a named date or day;
- 0.5 if it names INEC.

Context needs **2 or more**. Scores of 1, 1.5, 2, 2.5 and 3 were compared (`--sweep`). Because the election-date topic needs a change cue, 1 to 2 give the same result on every dev set. At 2.5, what is shown on our own dev set falls from 31 to 20 with no wrong case removed, so 2 was kept. No sealed set was run: `final*`, sealed altered and sealed triage are refused by `scripts/sealed.ts`.

## Development results (honest reading)

**Our own small set,** `scripts/eval-sets/related-dev.jsonl`: 60 messages (20 English, 10 in each other language), each with a gold topic; 29 should show nothing. Context is shown for 31 of 31 that should get it, with 0 shown where it should not.

This is **in-sample**: the same person (an AI assistant) wrote the set and tuned the cues on it. Do not read it as accuracy.

**Existing dev sets,** which have no topic labels: dev3, dev4, validation and triage-dev, 941 messages in all. Of these, 867 got "Not verified" with a ticket. Context was shown for **77 (8.9%)**.

Every shown case was read and judged, by an AI assistant, not a native speaker:

| Language | Not verified | Context shown | On topic | National notice for a local claim | Off topic |
|---|---|---|---|---|---|
| English | 174 | 17 | 17 | 0 | 0 |
| Pidgin | 173 | 15 | 14 | 1 | 0 |
| Hausa | 174 | 16 | 15 | 1 | 0 |
| Yorùbá | 174 | 20 | 19 | 1 | 0 |
| Igbo | 172 | 9 | 6 | 2 | 1 |
| **All** | **867** | **77** | **71 (92%)** | **5** | **1** |

- **The five local claims** name a town that is not a state: Oyigbo/Eleme, Tudun Wada, Ilorin, Nnewi and Abakaliki. Those town names are not detected as local, so the national date notice was shown. The notice is about the right subject, but a local change could be real while the national date stands. The note says it is not a verdict, but this is the main known weakness.
- **The one off-topic case** is an Igbo question about changing where you vote after moving town.
- **What is not measured:** how often context should have been shown but was not on these sets, because they carry no topic labels. Most denials ("INEC has not postponed…") and questions ("Is it true…?") get the notice too; we judged that on topic.
- **Who judged:** the on-topic calls were made by an AI assistant. Native speakers have not checked the Pidgin, Hausa, Yorùbá or Igbo cues, strings or dev messages.
