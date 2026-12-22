# Sidecall | Category 2 submission checklist

[Rules](https://cloud9.devpost.com/rules) · [Category requirements](https://cloud9.devpost.com/details/submission-specifics) · [Demo](https://wandersport.github.io/ws100-tools/c9-draft-coach/) · [Code](https://github.com/Wandersport/cloud9-draft-coach)

Deadline: 12 January 2027 at 11:00 Pacific, 20:00 Madrid. Spain is not on the listed exclusion list. Confirm age, affiliation, residency and registration personally. The full event offers $25,000. Category 2 offers $6,000 for the winner or $2,000 for the runner up. The optional workflow story has a separate $1,000 award.

## Required personal build step

No JetBrains usage is claimed for the initial build. Project metadata is not evidence that an IDE was used. The organizers require actual use of a JetBrains tool to build or significantly update the working project. No five minute session automatically qualifies. Register early: trial codes can take five business days and are subject to availability. Stop before any charge.

After an authorized free IDE is installed and dependencies are ready, try this five minute exercise. Finish the change even if it takes longer.

1. Minute 1. Open the source in WebStorm. Start the tests and open the scouting calculation and its test side by side. Find a decision based on a small sample of games.
2. Minutes 2 and 3. Use an included JetBrains AI tool if available, or work directly in the IDE. Add a useful new coaching safeguard: show how removing one match changes a recommendation. Test a genuine case where the advice flips. Use only synthetic fixtures. If this insight already exists, extend its coverage to another decision.
3. Minutes 4 and 5. Review the diff yourself. Run npm test and npm run build from WebStorm, check the change in the browser, then publish the tested revision and update the live demo and footage. Preserve a redacted screenshot and commit link. Do not claim review alone meets the build rule.

## Entry and workflow story

• Enter Category 2, League of Legends Macro Scouting and Draft Management System. Supply the public MIT repository and working URL. Give English instructions, feature description and methodology. Explain exactly which tool changed what, including AI assistance. Distinguish simulated tendencies and power scores from observed professional results and predictions.
• For the bonus, publish a direct link to a short original case study or video. Show the real coaching question, the tool and prompt, a suggestion you corrected, the regression test and a before and after result. Do not submit a generic testimonial or fabricated IDE history.
• Upload an English working demo to public YouTube, under three minutes. Use the local 90 second cut as source footage. No licensed game art, private data, third party marks or music. Verify playback and project access signed out. Submit personally, save the receipt and keep access available during judging.

## Optional private scouting

The public app is synthetic. With licensed access only, provide GRID_API_KEY in a local shell and run `node scripts/grid.mjs SERIES_ID` with a numeric series ID. This reads game draft actions in sequence and counts repeated selections by team and action type. It keeps official terminology in private output rather than guessing equivalents for the fictional roster. It does not infer a jungle path from a pick or mix licensed data into the demo. No live API access is required for the tests.

[GRID query reference](https://github.com/grid-esports/tutorial-resources/blob/main/exploring-grid-data-with-datawisp/series-state-exporter.py) · [Organizer data license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md). Never commit licensed feeds, data extracts or credentials. Respect access terms and the hackathon time limit.
