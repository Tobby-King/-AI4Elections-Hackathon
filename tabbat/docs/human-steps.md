# Steps only a person can do

Tabbat's documents never sign, approve or "complete" these on anyone's behalf. Each workstream adds its own section. Tick a step only when a named person has done it.

## Loose ends (11 December 2026)

### 1. Sign the safety statement

- **Who:** the team representative (team lead or whoever the team names).
- **Where:** [safety-and-limitations.md](safety-and-limitations.md), section 6. Fill in name, role, signature (typed full name is fine) and date in the table, and change "**Not yet signed.**" to "Signed".
- **What you confirm:** the four boxes in section 1 are true of the team's own conduct (no member contacted INEC, IReV or any live electoral system; only synthetic, public or authorised data; nonpartisan; humans decide), and the prototype is not approved for operational electoral deployment.
- **When:** before submission.
- [ ] Done by: ______ on ______

### 2. Ask CDD and DUBAWA for permission to use summaries

The 35 real fact-checks in `src/lib/factchecks-public.ts` stay switched off until an outlet says yes in writing. If one does, record `allowed: true` and `permission: { date, by }` in that outlet's `LICENCE` entry, and keep the email. See [datasheet.md](datasheet.md), section 2a. Nobody has sent these yet.

- **DUBAWA:** contact@dubawa.org (the address their Terms of Use give for permission).
- **CDD West Africa:** the fact-check desk's contact on cddfactcheck.org. We did not find a published address; check their contact page.

Draft (change the bracketed parts; send one per outlet):

> Subject: Permission request: linking to [DUBAWA / CDD] fact-checks in a non-commercial election-information prototype
>
> Dear [DUBAWA / CDD West Africa] team,
>
> We are 10x Brains, a two-person team in the #AI4Elections Hackathon (Rise Networks), Track 1, Information Integrity. Our prototype, Tabbat, helps voters check election messages they receive. When a forwarded message matches a claim a professional fact-checker has already checked, Tabbat points the voter to that fact-check.
>
> We would like to include [13 / 22] of your published fact-checks. For each we would store only: the claim in our own words, a one- or two-sentence summary in our own words, your verdict label, your outlet name, the publication date, and the link to your article. We would not copy article text, headlines, images or any other content. Every answer would name you and link to the original. The list of items is attached.
>
> Tabbat is open source (MIT), non-commercial and nonpartisan. It is a prototype, not used in any real election, and it is not connected to INEC. These items are switched off today and will stay off unless you agree.
>
> May we use them in this way? If yes, please reply with any conditions (for example credit wording or an end date). If no, we will not use them, and we would be grateful for any guidance.
>
> Code and documentation: https://github.com/Tobby-King/-AI4Elections-Hackathon (see `tabbat/docs/datasheet.md`, section 2a).
>
> Thank you,
> [Name], for team 10x Brains
> [Email] · [Phone, optional]

Attach the list: for each item, the link and our one-line summary. `npx tsx -e 'import("./src/lib/factchecks-public.ts").then(m => { for (const f of (m.ALL_PUBLIC_FACTCHECKS ?? m.default.ALL_PUBLIC_FACTCHECKS)) console.log(f.source.name + "\t" + f.source.url + "\t" + f.summary.en) })'` from `tabbat/` prints it; keep only the outlet you are writing to.

- [ ] DUBAWA email sent by: ______ on ______. Reply: ______
- [ ] CDD email sent by: ______ on ______. Reply: ______

### 3. Homepage pictures: source and licence (jhmeel)

Jhmeel added `public/home/basic-phone.jpeg`, `official-notice.jpeg` and `phone-verification.jpeg` on 11 December 2026 with no source recorded. Questions for jhmeel:

1. Where did each picture come from (stock site, AI image tool, own photo)? If AI, which tool, and do its terms allow public use?
2. What is each licence, and does it need a credit line?
3. If any shows real people, do we have their consent?
4. `official-notice.jpeg` shows a round green seal on the vest and the notices that looks like INEC's or the national coat of arms. Can we use a version without it, so the homepage does not suggest INEC is involved?

Then replace "To be confirmed by jhmeel" in [datasheet.md](datasheet.md) ("Homepage pictures (credits)"). If the source or licence cannot be confirmed before submission, consider swapping the pictures.

- [ ] Answered by jhmeel on ______

### 4. Confirm the submission deadline hour and place

The organisers' rules say the package is due 13 December 2026 but give no hour or time zone ([general rules](../../docs/01_technical_briefs/00_general_challenge_rules.md)); the onboarding guide says the organisers will confirm the time. Our team plan works to 12 December, 23:59 WAT, to be safe. Ask the organisers:

1. The exact deadline hour and time zone.
2. The official submission form or portal.
3. Whether our filled-in files in `tabbat/docs/` are accepted in place of `docs/05_templates/` (each template now links to our file).

- [ ] Confirmed by: ______ on ______. Answer: ______
