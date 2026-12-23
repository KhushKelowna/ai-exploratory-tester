# ai-exploratory-tester

Claude explores a small demo app like a real tester and writes up the bugs it finds. The app has 20
bugs planted on purpose, so the results show how many it catches, how many it misses and how many
false alarms it raises.

**[See the results](https://khushkelowna.github.io/ai-exploratory-tester/)** ·
[Try the app with the bugs](https://khushkelowna.github.io/ai-exploratory-tester/app/) ·
[Bug-free copy](https://khushkelowna.github.io/ai-exploratory-tester/app/?build=clean)

## Results

Latest round, 23 December 2026, Claude Sonnet 5.6:

| | |
| --- | --- |
| Planted bugs caught | **19 of 20** (easy 4 of 5, medium 11 of 11, hard 4 of 4) |
| False alarms on the app with bugs | **1** in 57 reports |
| False alarms on the bug-free copy | **0** in 548 steps |
| Undecided | 6 |

- **The miss says the most.** Remove takes out the wrong item from the cart, and no report or summary
  mentions it. It is the only planted bug that no written rule covers. Claude tested what the rules
  say very thoroughly, and the one thing they leave out got past it.
- **The false alarm is about a real bug.** Claude reported that checkout accepts `sam@example`, which
  is true, but quoted a line the bug-free app shows too. The scorer goes by evidence, so it counts.
- **It noticed a bug nobody planted.** On the bug-free copy it mentioned that the cart showed
  "-$0.00" when a promo code gave no discount. It didn't file it, but it was right, and it is fixed.

The first round caught 6 of 20, with 9 undecided and no false alarms. Its reports ran to 60 steps and
mixed bugs together, so replay often couldn't tell which one they showed. For the second round, reports
were capped at 15 steps, Claude was asked to try every rule before stopping, and the model moved from
Sonnet 5.5 to 5.6. All of that changed at once, so the gain can't be put down to any one of them.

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
