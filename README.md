# Sidecall

[Open the draft room](https://wandersport.github.io/ws100-tools/c9-draft-coach/) · [90 second walkthrough](demo-c9-draft.mp4) · [Submission checklist and private GRID adapter](DEVPOST-SUBMIT.md) · [JetBrains workflow runbook](JETBRAINS-5MIN-RUNBOOK.md)

![Draft room with a power timeline, available picks and coaching recommendations](screenshots/01-room.png)

Sidecall is a coaching workspace for scouting opponents and planning a best-of-five draft. It ships with 75 original champion profiles and 150 fictional games across three opponents. Coach history can also be loaded from a local CSV or JSON file. The draft and scouting tools run in the browser.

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

1. Expand **Coach history** to download a valid sample or import a file, then open **Scouting** and select an opponent, a patch, and a series stage. Read pick and ban frequencies, jungle routes, first objective setups, cross-map trades, and side win rates.
2. Open **Draft room**. It starts midway through Game 2. Choose **Load Game 5** for a late-series scenario with 40 historical locks, or choose **New series** to start with an empty board.
3. Follow the team and action shown above the phase strip. Search or filter the pool, then select a champion. Use **Show unavailable** to see why an option is blocked. Use **Undo** to reverse the last action. From an empty new game, Undo returns to the preceding completed game.
4. Use **Auto-finish game** to fill the remaining phases, then **Advance to Game N** to continue. The fifth completed game ends the series. Open **Series diff** to compare five game columns. Inspect carried locks, new picks, and changes in assigned roles and bans. On a narrow screen, focus the comparison and scroll across.
5. In **Enemy ban outlook**, select the opponent’s side. Compare the current pick recommendation with the **Counter pivot** under a predicted ban or a champion you select. Record real bans on the draft board to update the outlook. The simulator leaves the board as it was.
6. Use **Export JSON** for the selected raw records, computed scouting, live ban outlook, pivot, series diff, and draft. Use **Prep sheet** for a self-contained printable HTML review.

All controls work with keyboard navigation. Draft changes and completed downloads are announced through a live region. Working state, including imported history, lives in the current tab. Share exports only with people authorized to see the selected history. Download a snapshot before refreshing if you need to keep a record.

## Coach history import

Open **Coach history** and choose **Sample CSV** or **Sample JSON**. Each download contains the same three-game fictional series and can be imported directly. Input is UTF-8, up to 5 MiB. A UTF-8 byte order mark is accepted. A valid import replaces the active history and resets the opponent, patch, and stage filters. Any error restores all 150 bundled matches and shows the reason. Use **Use bundled history** to switch back manually. Switching champion catalogs starts an empty Game 1. An import using the current bundled catalog preserves the live board.

### JSON

Supply one object with exactly `opponents` and `matches`, plus optional `champions`. Use the downloaded sample for a complete example. Use the original import file to reload a dataset. The review export is a different schema and contains only the filtered records.

| Array | Required fields |
| :- | :- |
| `opponents` | `id`, `name`, `tag`, `region`. Each opponent needs at least one match. |
| `matches` | `id`, `seriesId`, `opponentId`, `patch`, `game`, `side`, `won`, `picks`, `bans`, `junglePath`, `firstSetup`, `earlyTrade`. All observations describe the selected opponent. |
| `champions` | Optional replacement catalog of 60 to 500 profiles, covering all five roles. Each profile requires `id`, `name`, `roles` (nonempty array of unique values from `Top`, `Jungle`, `Mid`, `Carry`, `Support`), `archetype`, `damage` (`AD`, `AP`, `Mixed`), integer `engage`, `peel`, `waveclear` (each 1 to 5), and seven integer `curve` values (each 0 to 100). The first role is preferred. Curve values describe minutes 5, 10, 15, 20, 25, 30 and 35. |

- IDs use 1 to 64 lowercase letters, digits, underscores, or hyphens, beginning with a letter or digit. Match IDs and opponent IDs are unique. Each series ID identifies one opponent on one patch. Display text fields are trimmed, 1 to 100 characters, and contain no control or formatting characters.
- `patch` is a string such as `26.04`. Use 1 to 24 letters, digits, periods, underscores, or hyphens, beginning with a letter or digit. The value `all` is reserved for the filter.
- `game` is an integer from 1 through 5. Rows may be out of order. Each series contains a contiguous sequence starting at Game 1 and stops at or before either side’s third win. This supports single games and partially recorded series.
- `side` is `blue` or `red`. `won` is a JSON boolean. `picks` and `bans` are arrays of five champion IDs each, with ten distinct IDs per game. Previous tracked picks cannot recur as picks or bans within a series. A coach file supplies the tracked opponent’s actions only.
- `junglePath` is `Top`, `Bottom`, or `Invade`. `firstSetup` is `Dragon` or `Grubs`. `earlyTrade` is `Dragon for Grubs`, `Grubs for Dragon`, or `No cross-map trade`.
- With no `champions` array, use the bundled champion IDs. The downloaded review JSON lists them under `draft.champions`. For real competitions, supply your own catalog and ratings. The minimum size leaves enough distinct champions for a fifth draft after 40 prior picks. The game history and the current planning board are separate.

### CSV

Supply one header and at least one data row. Headers are case-sensitive and may be reordered.

```csv
id,seriesId,opponentId,patch,game,side,won,picks,bans,junglePath,firstSetup,earlyTrade,opponentName,opponentTag,opponentRegion
```

Repeat identical opponent metadata on every row for that opponent. Write `game` as one digit, `won` as `true` or `false`, and the two champion lists as pipe-separated IDs with no spaces. Quote fields containing commas or quotes with double quotes, and double any literal double quote inside a quoted field. Use LF or CRLF line endings. An optional `champions` column takes the entire catalog as a JSON array in the first match row only. Quote that CSV cell and double its internal quotes. Leave that column empty in all remaining rows.

## Methodology

Draft phases follow six opening bans, six opening picks, four closing bans, and four closing picks. A champion picked by either side becomes unavailable to both sides in subsequent games. Every pick or ban is unique within the current game. Bans expire on game advance. Role checks are advisory so the coach can explore off-role lineups. The demo filler prioritizes open roles when it picks.

Opponent frequencies count the number of filtered games in which the opponent picked or banned a champion, divided by the number of filtered games. Side win rates use games played on that side as the denominator. The first objective measure records where the team first set up, while cross-map trades capture which objective the opponent took in a dragon-for-grubs exchange. Opening, middle, and late filters correspond to Game 1, Games 2–3, and Games 4–5. Displayed percentages are rounded to the nearest whole percent. Rates based on early or late subsets can have small samples.

The ban outlook uses filtered games on the selected enemy side. When some same-side records contain every enemy ban entered so far, it narrows to those records. It falls back to the full same-side selection when none match and uses both sides when the selected side has no records. Each candidate displays the number of games where it was banned and the sample size. Predictions exclude current picks, current bans, and prior global locks. They describe historical frequency and never estimate the exact next ban slot. The pivot removes one legal candidate from the present board and reranks the next friendly pick. It prioritizes peel against observed or frequently picked hard engage and waveclear otherwise. Role compatibility and composition gaps are checked live.

The coach readout connects observed counts to currently available threats, historical locks, and likely map setups. Those are scouting prompts, not causal estimates. Each champion profile has a relative strength score at seven game minutes. Power windows average the selected profiles at each minute, and an incomplete lineup reflects only the picks on the board. The late scaling delta is the 35-minute mean minus the 10-minute mean. Composition utility totals sum the selected profiles' 1–5 scores for engage, peel, and waveclear. Flex coverage uses maximum matching between picks and eligible roles, and damage labels count profiles by primary damage type. These ratings are editorial inputs, not win probabilities.

## Data interface

`src/data.ts` exports plain JSON-compatible `syntheticMatches: Match[]` along with `opponents`, `patches`, `champions`, and the corresponding TypeScript types.

| Export | Fields and meaning |
| :- | :- |
| `Match` | `id`, `seriesId`, `opponentId`, `patch`, one-based `game`, opponent `side` and `won`, opponent `picks` and `bans` as champion IDs, plus categorical `junglePath`, `firstSetup`, and `earlyTrade`. |
| `Champion` | Stable `id`, `name`, eligible `roles` with natural role first, `archetype`, `damage`, 1–5 utility scores, and seven `curve` values at 5-minute intervals starting at minute 5. |
| `Opponent` | Stable `id`, display `name`, short `tag`, and `region` display label for the fictional scouting profile. |

Each opponent plays twelve synthetic series. Each series ends on the third win. The optional local GRID adapter reports per-game actions and recurring choices separately. No API key or licensed data belongs in the browser.

On pick turns the coach excludes illegal picks and lineups without a unique role assignment. Each resolved weakness adds two points to that trait score. A lineup with at least two picks gets a warning for single damage type, any utility without a rating of four or higher, or a decline across every pick from minute ten to minute thirty five. These are inspection rules, not predictions.

## License

MIT. See [LICENSE](LICENSE).
