# Sidecall JetBrains workflow runbook

Daniel, run this from your own IDE session after Sidecall v2 is committed to the project’s base branch. The five-minute outline assumes the IDE and Junie are ready. Finish the implementation and checks even if they take longer.

## Before the session

1. Open the official JetBrains email from your hackathon registration privately. Follow its official redemption instructions in your own browser and JetBrains account. Paste the code only into the official redemption form. Keep codes, account details, and the email out of chat, prompts, commits, recordings, and screenshots. If the code is missing or expired, use the support route in the official email or event page. Continue with an eligible free entitlement only. [Event and organizer details](https://cloud9.devpost.com/)
2. Open the Sidecall repository in WebStorm or JetBrains Air. Select the local Node.js 22 runtime and run `npm ci` in the IDE terminal if dependencies are missing. In WebStorm, open the Junie tool window or install the official Junie plugin from **Settings → Plugins**, then reopen the project. In Air, select Junie as the coding agent. Confirm Junie is available under the redeemed entitlement before starting the timer.
3. In the IDE terminal, run `git status --short` and confirm your baseline is clean. Create the task branch with `git switch -c feat/jetbrains-series-notes`. Open the series comparison, current draft state, and review export code together. Use the bundled demo for all examples.

## Five-minute session

1. **Minute 1.** Run `npm test` to establish the baseline. Open **Series diff** in the local app and identify where a coach would record an adjustment after reviewing a game’s locks.
2. **Minutes 2 and 3.** Give Junie this prompt and review the plan in the IDE.

   > Implement per-game coaching notes in Sidecall on feat/jetbrains-series-notes. Add a labeled plain-text editor for each started game in Fearless Series Diff. Limit each note to 500 characters and preserve it while advancing games or switching views in this tab. An undo that removes a game must also remove that game’s note. Starting a new series, switching champion catalogs, or loading the Game 5 demo should clear notes. Include notes by game number in the review JSON and escaped printable prep sheet. Add regression tests for game isolation, the reset behavior and escaping angle brackets and quotes. Use the bundled demo fixtures. Restrict changes to Sidecall source and tests. Leave the branch uncommitted for my review.

3. **Minute 4.** Inspect Junie’s actual diff and fix any missed state transitions. Run `npm test` and `npm run build` in the IDE terminal. Start `npm run dev`, open the URL Vite prints, enter a Game 2 note such as “Hold peel for the second engage,” and advance. Confirm the Game 2 note survives, Game 3 starts blank, and text such as `<review>` appears literally in the downloaded prep sheet. Verify both exports.
4. **Minute 5.** Review `git status --short` and the complete diff. Stage only the reviewed implementation and tests with `git add -- <reviewed-paths>` using the actual paths, then run `git commit -m "Add per-game coaching notes to Sidecall"`. Copy the commit hash from `git rev-parse HEAD`. Capture a redacted screenshot showing the IDE, the implemented feature or test, and the green test run. Keep redemption screens, credentials, private data, and unrelated tabs outside the frame.

## Workflow bonus evidence

Check the organizer’s current rules for eligible JetBrains usage and the separate $1,000 workflow bonus. Base the story on what you actually did. Include the coaching problem, your real Junie prompt, one decision you reviewed or corrected, the implemented result, a regression test, and the verified commit link. Mention which IDE and agent you used and distinguish their contribution from yours. [Official rules](https://cloud9.devpost.com/rules) · [Submission requirements](https://cloud9.devpost.com/details/submission-specifics)

Publish the story or video where the official rules allow, verify its direct URL with signed-out access, and enter that exact public story URL in the workflow bonus field of your Devpost submission. Keep the screenshot, commit URL, story URL, and submission receipt with your project records. The story URL will exist after you publish the actual workflow report.
