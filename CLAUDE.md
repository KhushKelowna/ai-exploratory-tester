# ai-exploratory-tester

Claude explores a demo app with planted bugs and reports what it finds. The repo measures how many
bugs it catches, how many it misses and how many false alarms it raises.

## Source of truth

- `docs/requirements.md` holds the requirements (`REQ-APP`, `REQ-KEY`, `REQ-SNAP`, `REQ-REC`,
  `REQ-SCORE`, …). Update it first when behaviour changes, and use the IDs in test names, e.g.
  `it("REQ-SCORE-003: …")`.
- `answer-key/bugs.yaml` lists the planted bugs. `src/app/help.ts` holds the shop's rules.

## Keep the result honest

- The explorer must never see the answer key, the source, or which build it is on. Nothing the
  explorer runs may import `answer-key/` or `src/lib/answer-key.ts`.
- A change to the brief, the tools or the page view must be about testing in general, never about a
  planted bug. Raise `BRIEF` in `src/lib/charters.ts`, and keep every earlier round.
- Never change a bug's difficulty or its proof to make a run score better.
- Verdicts come from replays (`src/lib/judge.ts`), never from a model.
- A finding in the clean build may be a real bug: check it, fix the app, and say so.
- Everything is synthetic. Never add real company data.

## Stack

- TypeScript (strict, ES modules, `tsx`), Vitest, ESLint, `zod`, `yaml`, `playwright`, `esbuild`.
  Node 22+. Ask before adding a dependency.
- Pure logic goes in `src/lib/` and `src/app/rules.ts`, with unit tests. Browser code is in
  `src/browser/`. Scripts stay thin. No `any`. Validate external input with zod.
- Claude runs through the Claude Code CLI with `CLAUDE_CODE_OAUTH_TOKEN`. Never use an API key.

## Commands

- `npm run lint` / `npm run typecheck` / `npm test` / `npm run validate` (proves every planted bug)
- `npm run score` judges every round under `runs/` again (`-- --check` in CI). `npm run site` builds
  the results page. `npm run explore` starts a live round: in GitHub, label a PR `explore-live`.
- `npm run effort` runs the effort comparison (label `effort-live`), doing only what is missing under
  `effort/sessions/`. `npm run effort:score [-- --check]` compares the levels. `effort/finding.yaml` is
  the page's text: update it and the README when the numbers change.
- `npm run app` writes the demo app to `dist/app.html`.
- Run all of them before every commit. Never merge with CI red or running.

## Git workflow

- One milestone per branch (`milestone-N/<topic>`) and PR. Conventional Commits. Keep the
  `Co-Authored-By: Claude` trailer. PRs list the requirement IDs covered and how they were verified.
