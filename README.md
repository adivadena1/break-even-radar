# Break-even Radar — token-radar-01

A token launch radar that asks a downside-first question: **what share of a
future airdrop pool must a farmer win for the farm to pay for itself?**

## Model

- Board: every protocol that records no token and is not a wrapped, staked,
  bridged, versioned or exchange product — 198 rows, covering all 40
  watchlist protocols. The full snapshot is accounted for:
  758 = 198 board + 144 pre-token set aside + 402 live non-CEX + 14 CEX.
- Implied value: an ordinary least-squares fit of `log(market cap)` on
  `log(TVL)` over live peers whose token already trades, filtered to
  non-wrapped categories with a market-cap/TVL ratio between 0.01 and 10.
  No launch-probability multiplier is applied anywhere.
- Uncertainty: a conformal interval from leave-one-out residuals (its
  measured coverage is printed on the cover) plus a bootstrap rank range
  per row (200 deterministic refits).
- Terms that were tested and not kept (7-day momentum, age, chain count)
  are reported with their leave-one-out median miss next to the kept model.
- Farm verdicts come from a break-even share: with a stated deposit tier,
  fee schedule, 5% carry and priced time, the dashboard shows the airdrop
  pool share needed to break even, the expected value under a stated
  scenario (2% pool, competing farm capital 25% of TVL), net dollars and
  net per hour. Most rows are an honest SKIP.

## Run

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

Node 22+, standard library only, no network. Two runs write identical bytes.
`input/` (the sealed snapshot) is gitignored and never committed; the grader
mounts its own copy at `/input/snapshot.json`.

Outputs: `board.json`, `data.js`, `dashboard/`, `screenshots/`,
`ledger-758.csv` (every snapshot protocol with its accounting status) and
`dossier.json` (written last, after the final screenshots).
