# ai-exploratory-tester

Claude explores a small demo app like a real tester and writes up the bugs it finds. The app has 20
bugs planted on purpose, so the results show how many it catches, how many it misses and how many
false alarms it raises.

## What is here so far

- **Lakeside Rentals** (`src/app/`), a gear rental shop in one HTML file. Every planted bug has a
  switch, so the same code also builds a bug-free copy.
- **The answer key** (`answer-key/bugs.yaml`): each bug, the rule it breaks, how hard it is to find,
  and a scripted proof.
- **The scorer** (`src/lib/judge.ts`). It replays the steps of a bug report on the app with each bug
  fixed in turn. If fixing one bug makes the evidence go away, the report caught that bug. If the
  bug-free app shows the same thing, it was a false alarm. No model judges the results.

```bash
npm install
npm run app        # writes dist/app.html; add ?build=clean for the bug-free copy
npm test
npm run validate   # proves all 20 planted bugs by replay
```

Outside CI, run `npx playwright install chromium-headless-shell` once first.
