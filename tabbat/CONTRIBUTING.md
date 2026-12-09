# Contributing and code style

This follows the organisers' template. It lists only what can be seen in this folder and its Git history. Where the team has no written rule, this page says so and describes what the history shows.

## Team practice

| Question | Answer |
|---|---|
| Branches | `main`, and `tabbat-submission` for this work |
| Branch names for new work | No written rule. Recent work uses short topic branches (for example `b4-sqlite-store`, `a5c1c3-docs`) that are merged into `tabbat-submission` |
| Pull requests, and who reviews | No written rule. Before merging, run the checks below. A team member should read every change |
| Who may merge | No written rule. Only a team member (see [LICENSE](LICENSE)) should merge |
| Where issues are tracked | No issue tracker is set up. Known faults are listed in [safety-and-limitations.md](docs/safety-and-limitations.md) and in tests marked `TODO KNOWN FAULT` |
| Where to send questions or report a fault | Open an issue on the public GitHub fork, or contact the team named in the [README](README.md) |

## Commits

Recent commits use one short line that starts with a verb, such as "Add MIT licence". They do not carry issue numbers.

## Set up and check

You need Node.js 22 or newer.

```bash
npm install
npm run dev         # http://localhost:3000
npx tsc --noEmit    # types
npm test            # tests/*.test.ts
npm run build       # production build
```

There is no automatic check on GitHub, no linter and no formatter. Run these on your computer.

`npm run eval` rebuilds reports in `docs/`. Run it when matching or checking rules change. `npm run reset` deletes your local demo data.

## Code

- The app is TypeScript in strict mode. Pages are in `src/app`, shared logic in `src/lib`, styles in `src/styles`.
- Tests use Node's built-in test runner. Tests that save data use a temporary folder through `TABBAT_DATA_DIR`.
- New tests go in a file named after the topic, such as `tests/privacy.test.ts`.
- Do not read or tune on the sealed test sets: `test.jsonl`, `final.jsonl` and `final.meta.json` in `scripts/eval-sets/`. See [evaluation-final.md](docs/evaluation-final.md).

## Rules for the product

- Only a signature can say "official". Only a person can decide a claim is false.
- Stay nonpartisan. Use synthetic data and label it.
- Do not connect to live election systems.
- Text in Pidgin, Hausa, Yorùbá and Igbo is a draft until a native speaker checks it.

More: [safety and limitations](docs/safety-and-limitations.md).

## Secrets

Keep keys in environment variables or `.env` files. Git ignores `.env*`, `data/` and build folders. Never commit keys or personal data.

## Dependencies

Direct versions in `package.json` are pinned, except `zod`. `package-lock.json` fixes what is installed. Prefer maintained, permissively licensed libraries.

## Documents

Update the [README](README.md) and [API guide](docs/api.md) when behaviour changes. Every number needs a source.

## Licence

Code: [MIT](LICENSE). The MIT licence also covers the documentation files in this folder. Fonts and packages keep their own licences.

## AI help

See the [AI assistance disclosure](docs/ai-assistance-disclosure.md). The team still has to check and sign it.
