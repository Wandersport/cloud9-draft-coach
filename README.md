# Sidecall

[Open the draft room](https://wandersport.github.io/ws100-tools/c9-draft-coach/) · [90 second walkthrough](demo-c9-draft.mp4) · [Submission checklist and private GRID adapter](DEVPOST-SUBMIT.md)

![Draft room with a power timeline, available picks and coaching recommendations](screenshots/01-room.png)

Sidecall is a coaching workspace for scouting opponents and planning a best-of-five draft. It ships with 75 original champion profiles and 150 fictional games across three opponents. All data and assets are bundled locally.

## Run locally

Requires Node.js 22. From this directory:

```sh
npm ci
npm test
npm run build
npm run dev
```

Open the URL Vite prints. The configured base path is `/ws100-tools/c9-draft-coach/`. The production build is in `dist/`. Use `npm run preview` to serve that build locally. Generated files and installed dependencies are ignored.

## Coach workflow

1. Open **Scouting** and select an opponent, a patch, and a series stage. Read pick and ban frequencies, jungle routes, first objective setups, cross-map trades, and side win rates.
2. Open **Draft room**. It starts midway through Game 2. Choose **Load Game 5** for a late-series scenario with 40 historical locks, or choose **New series** to start with an empty board.
3. Follow the team and action shown above the phase strip. Search or filter the pool, then select a champion. Use **Show unavailable** to see why an option is blocked. Use **Undo** to reverse the last action. From an empty new game, Undo returns to the preceding completed game.
4. Use **Auto-finish game** to fill the remaining phases, then **Advance to Game N** to continue. The fifth completed game ends the series. The action log keeps the full history.
5. Use **Export JSON** to download raw records in the current selection, calculated scouting statistics, draft history, champion definitions, and the next legal phase. Use **Prep sheet** to download self-contained printable HTML. Open it locally and print or save it as a PDF.

All controls work with keyboard navigation. Draft changes and completed downloads are announced through a live region. Working state lives in the current tab. Download a snapshot before refreshing if you need to keep a record.

## Methodology

Draft phases follow six opening bans, six opening picks, four closing bans, and four closing picks. A champion picked by either side becomes unavailable to both sides in subsequent games. Every pick or ban is unique within the current game. Bans expire on game advance. Role checks are advisory so the coach can explore off-role lineups. The demo filler prioritizes open roles when it picks.

Opponent frequencies count the number of filtered games in which the opponent picked or banned a champion, divided by the number of filtered games. Side win rates use games played on that side as the denominator. The first objective measure records where the team first set up, while cross-map trades capture which objective the opponent took in a dragon-for-grubs exchange. Opening, middle, and late filters correspond to Game 1, Games 2–3, and Games 4–5. Displayed percentages are rounded to the nearest whole percent. Rates based on early or late subsets can have small samples.

The coach readout connects observed counts to currently available threats, historical locks, and likely map setups. Those are scouting prompts, not causal estimates. Each champion profile has a relative strength score at seven game minutes. Power windows average the selected profiles at each minute, and an incomplete lineup reflects only the picks on the board. The late scaling delta is the 35-minute mean minus the 10-minute mean. Composition utility totals sum the selected profiles' 1–5 scores for engage, peel, and waveclear. Flex coverage uses maximum matching between picks and eligible roles, and damage labels count profiles by primary damage type. These ratings are editorial inputs, not win probabilities.

## Data interface

`src/data.ts` exports plain JSON-compatible `syntheticMatches: Match[]` along with `opponents`, `patches`, `champions`, and the corresponding TypeScript types.

| Export | Fields and meaning |
| :- | :- |
| `Match` | `id`, `seriesId`, `opponentId`, `patch`, one-based `game`, opponent `side` and `won`, opponent `picks` and `bans` as champion IDs, plus categorical `junglePath`, `firstSetup`, and `earlyTrade`. |
| `Champion` | Stable `id`, `name`, eligible `roles` with natural role first, `archetype`, `damage`, 1–5 utility scores, and seven `curve` values at 5-minute intervals starting at minute 5. |
| `Opponent` | Stable `id`, display `name`, short `tag`, and `region` display label for the fictional scouting profile. |

Each opponent plays twelve synthetic series. Each series ends on the third win. The optional local GRID adapter reports per-game actions and recurring choices separately. No API key or licensed data belongs in the browser.

On pick turns the coach excludes illegal picks and lineups without a unique role assignment. It favors peel against an engage threat and waveclear otherwise. Each resolved weakness adds two points to that trait score. A lineup with at least two picks gets a warning for single damage type, any utility without a rating of four or higher, or a decline across every pick from minute ten to minute thirty five. These are inspection rules, not predictions.

## License

MIT. See [LICENSE](LICENSE).
