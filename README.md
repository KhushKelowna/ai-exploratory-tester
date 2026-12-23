# ai-exploratory-tester

Claude explores a small demo app like a real tester and writes up the bugs it finds. The app has 20
bugs planted on purpose, so the results show how many it catches, how many it misses and how many
false alarms it raises.

**[See the results](https://khushkelowna.github.io/ai-exploratory-tester/)** ·
[Try the app with the bugs](https://khushkelowna.github.io/ai-exploratory-tester/app/) ·
[Bug-free copy](https://khushkelowna.github.io/ai-exploratory-tester/app/?build=clean)

## Results

RESULTS

## How it works

1. **The app.** Lakeside Rentals is a made-up gear rental shop in one HTML file. Its rules are on its
   own "How it works" page. Each planted bug has a switch, so the same code also builds a bug-free copy.
2. **The explorer.** Claude gets the shop's rules and a browser, and works through four missions:
   finding gear, the cart, checkout, and cancelling. It is told the app may have many bugs or none.
3. **The report.** A bug report must quote lines that are on the page when it is filed. The harness
   attaches the steps it recorded, so Claude can't describe steps it never took.
4. **The verdict.** Every report is replayed on the app with each bug fixed in turn:

| What replay shows | Verdict |
| --- | --- |
| Fixing one planted bug makes the evidence go away | Caught |
| The bug-free copy shows the same evidence | False alarm |
| Replay can't pin it on one bug | Undecided, counted as neither |

No model judges the results. CI replays every recorded report and fails if a verdict no longer holds.

## Why the result can be trusted

- **Claude can't see the answers.** It runs in an empty folder with no file, command or web access.
  Its browser opens only the app's own pages. Everything it was sent is searched for text from the
  [answer key](answer-key/bugs.yaml), and one hit fails the round.
- **It isn't told which build it is on.** The brief is word for word the same for the app with bugs
  and the bug-free copy. Anything it reports on the bug-free copy is a false alarm.
- **The scorer is tested too.** Each planted bug has a scripted proof, and CI checks that the scorer
  pins every one on the right bug.
- **Every round is kept**, good or bad, in [`runs/`](runs).

## What it doesn't show

- Claude reads the page as text, so it can't see layout or colour problems. None are planted.
- One small app and a few rounds. Two rounds with the same model can differ.
- The shop's rules are written down. Real products rarely are that clear.

## Run it

```bash
npm install
npx playwright install chromium-headless-shell
npm test
npm run validate   # prove all 20 planted bugs by replay
npm run score      # judge every recorded report again
npm run site       # build the results page into site/
npm run explore    # a new live round, using your Claude Code sign-in
```

In GitHub, label a pull request `explore-live`, or run **Explore (live)** by hand. It uses the
`CLAUDE_CODE_OAUTH_TOKEN` secret (a Claude plan, not a paid API key).

The requirements are in [docs/requirements.md](docs/requirements.md).
