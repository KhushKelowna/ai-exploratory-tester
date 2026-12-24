# Requirements

How the demo app, the answer key, the explorer and the scorer must behave. Test names carry these IDs.

## Demo app (REQ-APP)

- **REQ-APP-001** The app is one HTML file with no server. It works from a file, a web host or memory.
- **REQ-APP-002** Every planted bug has a switch in `src/app/bugs.ts`. The planted build has all of
  them on, the clean build has none, and any one can be fixed alone. Both builds are the same code.
- **REQ-APP-003** All data is synthetic, and "today" never changes, so every run sees the same shop.
- **REQ-APP-004** The shop's rules are on its "How it works" page. The explorer gets the same text.
  Every planted bug breaks a rule on that page or something a button plainly promises.
- **REQ-APP-005** The clean build follows every rule. A real defect found in it is fixed, not hidden.

## Answer key (REQ-KEY)

- **REQ-KEY-001** `answer-key/bugs.yaml` lists every planted bug once, with the rule it breaks and
  how hard it is to find.
- **REQ-KEY-002** Difficulty is set before any live run and is not changed to suit a result.
- **REQ-KEY-003** Every entry has a scripted proof. CI replays all of them, and the scorer must pin
  each one on exactly the bug it belongs to.

## Page view (REQ-SNAP)

- **REQ-SNAP-001** The explorer reads a page as lines of text: headings, text, and controls with
  their role, label, value and state. A field with no label is shown with an empty name.
- **REQ-SNAP-002** Script errors since the last action are shown, as a tester would see in the console.

## Recording and replay (REQ-REC)

- **REQ-REC-001** The steps of a report are the actions the harness recorded since the explorer last
  started over. They are never written by the model.
- **REQ-REC-002** A step names its target by role, label and place among equals, so it can be repeated
  in another build.
- **REQ-REC-003** A field recorded with no label is found by its role and place if it has one elsewhere.

## Scoring (REQ-SCORE)

- **REQ-SCORE-001** A report quotes lines from the page as evidence. Evidence is present when every
  quoted line is on the page, in order.
- **REQ-SCORE-002** A report is judged by replaying its steps from a fresh start on the build it was
  made on, on the clean build, and on the planted build with each bug fixed in turn. No model judges.
- **REQ-SCORE-003** **Caught**: fixing exactly one planted bug makes the evidence go away.
- **REQ-SCORE-004** **False alarm**: the clean build shows the same evidence, or the evidence can't be
  reproduced.
- **REQ-SCORE-005** **Undecided**: replays can't pin it on one bug. It counts as neither a catch nor a
  false alarm and is listed for a person to rule on.
- **REQ-SCORE-006** The scorer never guesses. When fixing any of several bugs makes the evidence go
  away, the report is undecided, even if its title makes the bug obvious to a reader.

## Explorer (REQ-EXP)

- **REQ-EXP-001** A round has four charters (finding gear, the cart, booking, your things), each a
  separate session on each build. The brief is word for word the same for both builds. It gives the
  shop's rules and says the app may have many bugs or none.
- **REQ-EXP-002** The explorer has two tools: `use_app` does up to 10 steps and returns the page as
  text, and `report_bug` files a report. A session has 40 uses of the app.
- **REQ-EXP-003** Claude runs through the Claude Code CLI on `CLAUDE_CODE_OAUTH_TOKEN`. The run
  refuses to start if `ANTHROPIC_API_KEY` is set.
- **REQ-EXP-004** A report is filed only if its evidence is on the current page. It gets a screenshot.
- **REQ-EXP-005** Every session is recorded under `runs/`, including one that broke off. A round is
  never edited or thrown away because its result is poor.
- **REQ-EXP-006** A report has at most 15 recorded steps. A longer one is sent back with a request to
  start over and repeat only what is needed.
- **REQ-EXP-007** The brief and tools have a version, recorded with each round. A change to them is
  about how to test in general. It never draws on the answer key.

## Blindness (REQ-BLIND)

- **REQ-BLIND-001** The explorer runs in an empty folder with no built-in tools: no files, no
  commands, no web. Its only tools are the browser server's, and the run fails if it had any other.
- **REQ-BLIND-002** The browser opens only the app's own pages. Page source and other sites are
  out of reach.
- **REQ-BLIND-003** Everything the explorer was sent is searched for bug names and titles from the
  answer key. One hit fails the round.
- **REQ-BLIND-004** Nothing the browser server imports reads the answer key.

## Result (REQ-RESULT)

- **REQ-RESULT-001** A round reports planted bugs caught and missed, by difficulty, and false alarms
  on the app with bugs and on the bug-free copy.
- **REQ-RESULT-002** A second report of the same bug is a repeat: neither a catch nor a false alarm.
- **REQ-RESULT-003** Verdicts are committed with the round, and CI replays every report to check them.
- **REQ-RESULT-004** A person can rule on a report in `rulings.yaml` with a reason. The result shows
  which reports were ruled on. A real defect nobody planted is counted on its own.

## Effort comparison (REQ-EFFORT)

- **REQ-EFFORT-001** Every level (low, medium, high, xhigh, max) gets the same model, brief, tools, app
  and limit of 40 uses. Only `--effort` differs. The run refuses to start if an environment variable
  would override it.
- **REQ-EFFORT-002** A repeat is one full round (four charters, both builds) at every level. Its
  sessions are taken in turn across the levels, so a change during the day touches all of them alike.
- **REQ-EFFORT-003** Only repeats that are complete at every level are compared. The number planned was
  set to 3 before the first run, and changed to 5 once the first repeat was in: one repeat
  can't separate the levels, and more than 5 would take too much of the plan's usage from other work.
  All complete repeats are reported.
- **REQ-EFFORT-004** Each session is saved with its verdicts as soon as it ends, and a later run does
  only what is missing.
- **REQ-EFFORT-005** A session cut off from outside (the plan's usage limit, an outage) says nothing
  about its level. It is noted in `effort/interrupted.jsonl` and run again. A session that ran out of
  time or output is the level's own doing: it is kept and counts.
- **REQ-EFFORT-006** Reports are judged by the same replays as any round (REQ-SCORE). CI replays them.
- **REQ-EFFORT-007** Usage is shown as what the sessions would cost at API list prices, with tokens and
  time. The page says the runs used a plan and were not billed that way.
- **REQ-EFFORT-008** Every repeat's result is shown next to the average, so the spread is visible.
- **REQ-EFFORT-009** Replay stays the official count ("proved"). Next to it stands how many planted bugs
  were *described*: proved, or named in the title of a report replay couldn't credit. Titles are matched
  by the patterns in `effort/titles.yaml`, which Claude wrote after reading those reports. For an
  undecided report the match must be one of the bugs replay suspects. A report that matches nothing is
  counted as unexplained.

## Results page (REQ-SITE)

- **REQ-SITE-001** The page shows the latest round: every planted bug as caught or missed, and every
  report with its evidence, steps, screenshot and verdict.
- **REQ-SITE-002** Text written by the model is escaped.
- **REQ-SITE-003** Every recorded round is listed, whatever its result.
- **REQ-SITE-004** The demo app is published next to it in both builds, so anyone can check a report.
