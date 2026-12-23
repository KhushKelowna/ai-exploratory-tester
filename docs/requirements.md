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
