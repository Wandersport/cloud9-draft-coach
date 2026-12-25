# Sidecall | Per game coaching notes

Open this checkout in JetBrains Air or WebStorm with Junie on `feat/jetbrains-series-notes`. This branch already exists. Skip branch creation in the longer runbook. No feature code has been written for this task.

## Coach's question

What did we learn in Game 2 that should change our next draft? Today the comparison shows locks, not the reason for an adjustment.

## Ask Junie

Use the bundled fixtures. In Fearless Series Diff add one labeled plain text note per started game, limited to 500 characters. Keep notes in memory for this tab. Advancing games and switching views preserve earlier notes. Undo that removes a game removes only its note. A fresh series, a catalog switch and the Game 5 demo clear all notes. Include notes by game number in the review JSON and escape them in the printable prep sheet. Add regression tests for isolation, resets, length and safe export. Restrict changes to source and tests. Leave the diff for review.

## Verify personally

1. Run `npm test` on Node 22 before editing. Start from 35 passing tests.
2. Write `Hold peel <review> & "engage"` in Game 2. Advance, check that Game 3 starts blank, switch views, then undo and replay Game 3. Check both exports for the original literal text and correct game number.
3. Run `npm test` and `npm run build`. Review the actual diff and any missed edge case before committing.
4. Capture a redacted IDE screenshot, the real prompt, one actual review decision, test output and commit URL. Exclude credentials and private data. Claim only work actually performed in the IDE.
