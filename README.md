# Tax2027 (Node app)

A small Node.js and Express app that serves the Tax2027 calculator: what
Nigeria's new tax law (Nigeria Tax Act 2025, in force from 1 January 2026)
means for your pay, side by side with what you would have paid under the old
law in 2025.

The server only serves files. **All calculations run in the visitor's
browser**, and the irregular-income log is kept in the browser's local
storage on the visitor's own device. Nothing a visitor types is sent to or
stored on the server.

## Run it (under 10 minutes)

You need Node.js 18 or newer.

```bash
npm install
npm start
```

Then open http://localhost:3000 in a browser. The port comes from the
`PORT` environment variable when one is set (Render sets it automatically);
it defaults to 3000.

## What is where

- `server.js` — the whole server. Express serving static files only.
- `public/` — the page and the client-side code: `index.html`, `styles.css`,
  `engine.js` (the tax engine), `income.js` (income log and CSV import),
  `app.js` and `modes.js` (the four modes: salary, daily or casual work,
  irregular or online income, cash trader), and `rules.js` (generated, do
  not edit by hand).
- `rules/2026.json` and `rules/2025.json` — the single source of truth for
  every tax figure. Each rule carries its value, the Act and section, its
  source and a last-checked date, plus an in-force flag. Rules flagged
  `inForce: false` are dormant or repealed and are never applied as live.
  The JSON files are also served at `/rules/2026.json` and
  `/rules/2025.json`.
- `tools/build-rules-js.mjs` — regenerates `public/rules.js` from the JSON
  files. It runs automatically before every `npm start`. To run it by hand:
  `npm run build:rules`.
- `tests/` — verification suites that check the engine against independent
  hand calculations (see the project's TEST_NOTES.md and TEST_NOTES_V1.md).

## Test it

```bash
npm test
```

This runs both suites: 25 assertions for the salary mode and 35 for the
daily, irregular-income and trader modes. All must pass, and the expected
values were computed by hand from the band tables before the engine was
checked against them.

## Change a tax rule

1. Edit `rules/2026.json` or `rules/2025.json`. Update the rule's value,
   source and last-checked date together.
2. Restart the app (or run `npm run build:rules`). The page picks the new
   figures up from the regenerated `public/rules.js`.
3. Run `npm test`. If a figure changed on purpose, update the hand-computed
   expectations in `tests/` and the matching TEST_NOTES file in the project
   folder, by hand, from the Act or a cited summary. Never copy an engine
   output into an expectation.

## Deploy (Render)

`render.yaml` in this folder describes the service: a free Node web service
built with `npm install` and started with `npm start`. Point Render at this
repository and it will use that file. Free web services on Render spin down
when idle and can take up to about a minute to wake on the next visit.

## Honesty notes

Every result on the page is labelled an estimate, not tax advice and not a
filing. Figures that could not be verified from the gazetted Act or a strong
summary (state presumptive tax tables, exact penalty amounts) are not shown
anywhere. Dormant provisions (the 25% companies income tax rate, the 5%
fossil fuel surcharge) appear only in the rules list, marked NOT IN FORCE.
