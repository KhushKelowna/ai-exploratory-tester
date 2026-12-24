# ai-exploratory-tester

Claude explores a small demo app like a real tester and writes up the bugs it finds. The app has 20
bugs planted on purpose, so the results show how many it catches, how many it misses and how many
false alarms it raises.

**[See the results](https://khushkelowna.github.io/ai-exploratory-tester/)** ·
[Try the app with the bugs](https://khushkelowna.github.io/ai-exploratory-tester/app/) ·
[Bug-free copy](https://khushkelowna.github.io/ai-exploratory-tester/app/?build=clean) ·
[Effort levels compared](https://khushkelowna.github.io/ai-exploratory-tester/effort/)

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

## Does more effort find more bugs?

Claude has five effort levels. The same test ran five times at each, 200 sessions in all, with only the
effort setting changed.

| Effort | Bugs proved, of 20 (each run) | Average | Bugs described | Usage at list price | Minutes |
| --- | --- | --- | --- | --- | --- |
| low | 17, 17, 17, 18, 18 | 17.4 | 18.4 | $1.57 | 9.8 |
| medium (the default) | 16, 17, 15, 16, 19 | 16.6 | 18.2 | $1.74 | 11.1 |
| **high** | 18, 19, 18, 19, 20 | **18.8** | 19.2 | $1.95 | 12.5 |
| xhigh | 19, 20, 17, 18, 19 | 18.6 | 19.2 | $2.32 | 15.2 |
| max | 18, 20, 20, 17, 18 | 18.6 | 19.4 | $3.63 | 24.2 |

- **High is the best value here.** It proved about two more bugs than medium for 12% more usage. Max used
  86% more than high and proved no more.
- **The extra effort goes to what the rules leave out.** Low and medium proved the wrong-item Remove bug,
  which no rule covers, in 2 of 10 tries. High and above did in 9 of 15.
- **Part of the gap is weaker evidence.** A bug counts as *described* when a report names it but quotes
  lines that can't settle it. Counted that way, the levels are only about one bug apart.
- **No level invented a bug.** Every one of the 1,262 reports named a real planted bug, and there were no
  reports on the bug-free copy.

Five runs a level can separate low and medium from the rest, but not high, xhigh and max from each other.
This is one small app, and the limit of 40 uses holds the highest levels back. The sessions ran on a Claude
plan; list prices only make the usage comparable. Label a pull request `effort-live` to run it.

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
