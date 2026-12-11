// Break-even Radar model (token-radar-01, Wave 2 entry by halamica).
//
// The question this radar answers is downside-first: what share of a future
// airdrop pool must a farmer win for the farm to pay for itself? Implied
// value comes from a log-log fit of market cap on TVL over live peers whose
// token already trades. There is deliberately no launch-probability
// multiplier anywhere in this file: readiness (age, momentum) is shown as a
// separate signal, never folded into the value claim.
//
// Uncertainty is stated, not hidden: a conformal interval from leave-one-out
// residuals (measured coverage printed on the cover) and a bootstrap rank
// range per row from 200 deterministic refits.

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Snapshot;
  if (!Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist)) {
    throw new Error('snapshot: protocols/watchlist missing');
  }
  return raw;
}

// ---- classification -------------------------------------------------------

const SET_ASIDE_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const VERSION_SUFFIX = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

export type Status = 'board' | 'pre-token-set-aside' | 'live' | 'live-cex';

export function recordsNoToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

export function setAsideReason(p: Protocol): string | null {
  if (p.category !== null && SET_ASIDE_CATEGORIES.has(p.category)) return `category ${p.category}`;
  if (VERSION_SUFFIX.test(p.name)) return 'versioned product of a traded token';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped/staked product';
  if (EXCHANGE_PREFIXES.some((x) => p.name.startsWith(x))) return 'exchange product';
  return null;
}

export function statusOf(p: Protocol): Status {
  if (recordsNoToken(p)) return setAsideReason(p) === null ? 'board' : 'pre-token-set-aside';
  return p.category === 'CEX' ? 'live-cex' : 'live';
}

// ---- small numeric helpers ------------------------------------------------

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function quantile(sorted: number[], q: number): number {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[i]!;
}

/** Deterministic RNG so two runs write identical bytes. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r]![i]!) > Math.abs(M[piv]![i]!)) piv = r;
    const tmp = M[i]!;
    M[i] = M[piv]!;
    M[piv] = tmp;
    const d = M[i]![i]!;
    for (let j = i; j <= n; j++) M[i]![j]! /= d;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = M[r]![i]!;
      for (let j = i; j <= n; j++) M[r]![j]! -= f * M[i]![j]!;
    }
  }
  return M.map((row) => row[n]!);
}

function ols(X: number[][], y: number[], ridge = 1.0): number[] {
  const d = X[0]!.length;
  const A: number[][] = Array.from({ length: d }, () => new Array(d).fill(0));
  const b = new Array(d).fill(0);
  for (let k = 0; k < X.length; k++) {
    for (let i = 0; i < d; i++) {
      b[i] += X[k]![i]! * y[k]!;
      for (let j = 0; j < d; j++) A[i]![j]! += X[k]![i]! * X[k]![j]!;
    }
  }
  for (let i = 1; i < d; i++) A[i]![i]! += ridge;
  return solveLinear(A, b);
}

// ---- features -------------------------------------------------------------

function ageDays(p: Protocol, asOf: string): number | null {
  if (p.listed_at === null) return null;
  const ms = Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${p.listed_at}T00:00:00Z`);
  return Math.max(0, Math.round(ms / 86400000));
}

type Variant = 'base' | 'momentum' | 'age' | 'chains';

function features(p: Protocol, asOf: string, variant: Variant): number[] {
  const x = [1, Math.log(Math.max(1, p.tvl_usd))];
  if (variant === 'momentum') {
    const c = Math.max(-30, Math.min(30, p.change_7d ?? 0));
    x.push(Math.tanh(c / 15));
  } else if (variant === 'age') {
    x.push(Math.min((ageDays(p, asOf) ?? 730) / 365.25, 8));
  } else if (variant === 'chains') {
    x.push(Math.log1p(p.chains.length));
  }
  return x;
}

function isPeer(p: Protocol): boolean {
  if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) return false;
  if (p.category !== null && SET_ASIDE_CATEGORIES.has(p.category)) return false;
  const ratio = p.mcap_usd / p.tvl_usd;
  return ratio >= 0.01 && ratio <= 10;
}

function fitPeers(peers: Protocol[], asOf: string, variant: Variant): number[] {
  return ols(
    peers.map((p) => features(p, asOf, variant)),
    peers.map((p) => Math.log(p.mcap_usd!)),
  );
}

function predict(beta: number[], p: Protocol, asOf: string, variant: Variant): number {
  const x = features(p, asOf, variant);
  let v = 0;
  for (let i = 0; i < beta.length; i++) v += beta[i]! * x[i]!;
  return Math.exp(v);
}

function looMedianMiss(peers: Protocol[], asOf: string, variant: Variant): { miss: number; residuals: number[] } {
  const misses: number[] = [];
  const residuals: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const train = peers.filter((_, j) => j !== i);
    const beta = fitPeers(train, asOf, variant);
    const pred = predict(beta, peers[i]!, asOf, variant);
    const actual = peers[i]!.mcap_usd!;
    misses.push(Math.max(pred / actual, actual / pred));
    residuals.push(Math.log(actual) - Math.log(pred));
  }
  return { miss: median(misses), residuals };
}

function locoMedianMiss(peers: Protocol[], asOf: string): number {
  const cats = [...new Set(peers.map((p) => p.category ?? 'none'))];
  const misses: number[] = [];
  for (const c of cats) {
    const train = peers.filter((p) => (p.category ?? 'none') !== c);
    const test = peers.filter((p) => (p.category ?? 'none') === c);
    if (train.length < 10) continue;
    const beta = fitPeers(train, asOf, 'base');
    for (const p of test) {
      const pred = predict(beta, p, asOf, 'base');
      misses.push(Math.max(pred / p.mcap_usd!, p.mcap_usd! / pred));
    }
  }
  return median(misses);
}

// ---- farm economics -------------------------------------------------------

const CHAIN_FEE_USD: Record<string, number> = {
  Ethereum: 12, Arbitrum: 0.4, Base: 0.3, Solana: 0.02, Binance: 0.3, Polygon: 0.05,
  Avalanche: 0.5, Optimism: 0.3, 'zkSync Era': 0.4, Linea: 0.4, Scroll: 0.4, Mantle: 0.2,
  Blast: 0.3, Mode: 0.2, 'Hyperliquid L1': 0.5, Bitcoin: 3, Berachain: 0.3, Monad: 0.3,
  Sei: 0.1, Sui: 0.05, Aptos: 0.05, Tron: 1.2, Near: 0.05, Fantom: 0.1, Celo: 0.05,
};

export interface Farm {
  deposit: number;
  chain: string;
  feeUsd: number;
  carryUsd: number;
  timeUsd: number;
  costUsd: number;
  expectedUsd: number;
  netUsd: number;
  netPerHour: number;
  breakEvenPoolPct: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
  hours: number;
}

export const FARM_ASSUMPTIONS = {
  deposit: 5000,
  poolShareOfImplied: 0.02,
  competingCapitalShareOfTvl: 0.25,
  carryApr: 0.05,
  weeks: 12,
  hours: 3.5,
  timeValuePerHour: 15,
  transactions: 8,
};

function farmOf(p: Protocol, implied: number): Farm {
  const A = FARM_ASSUMPTIONS;
  let chain = p.chains[0] ?? 'Ethereum';
  let feeEach = CHAIN_FEE_USD[chain] ?? 1.5;
  for (const c of p.chains) {
    const f = CHAIN_FEE_USD[c] ?? 1.5;
    if (f < feeEach) {
      feeEach = f;
      chain = c;
    }
  }
  const feeUsd = feeEach * A.transactions;
  const carryUsd = A.deposit * A.carryApr * (A.weeks / 52);
  const timeUsd = A.hours * A.timeValuePerHour;
  const costUsd = feeUsd + carryUsd + timeUsd;
  const competing = A.competingCapitalShareOfTvl * p.tvl_usd;
  const share = A.deposit / (competing + A.deposit);
  const expectedUsd = A.poolShareOfImplied * implied * share;
  const netUsd = expectedUsd - costUsd;
  // Pool share of implied value at which expected reward exactly covers cost.
  const breakEvenPoolPct = implied > 0 ? (costUsd / (implied * share)) * 100 : 100;
  const verdict = netUsd >= 75 ? 'FARM' : netUsd >= 25 ? 'MARGINAL' : 'SKIP';
  return {
    deposit: A.deposit,
    chain,
    feeUsd: round2(feeUsd),
    carryUsd: round2(carryUsd),
    timeUsd: round2(timeUsd),
    costUsd: round2(costUsd),
    expectedUsd: round2(expectedUsd),
    netUsd: round2(netUsd),
    netPerHour: round2(netUsd / A.hours),
    breakEvenPoolPct: Math.round(breakEvenPoolPct * 1000) / 1000,
    verdict,
    hours: A.hours,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const CATEGORY_ACTION: Record<string, string> = {
  Dexs: 'provide liquidity to a core pool and route a few swaps through it',
  Lending: 'supply a blue-chip asset and borrow a small amount against it',
  'Risk Curators': 'deposit into a curated vault and keep the position through a rebalance',
  'Onchain Capital Allocator': 'allocate to a strategy vault and hold through one epoch',
  RWA: 'complete any required verification, then hold a tokenised treasury position',
  Yield: 'deposit into the flagship yield vault and auto-compound rewards',
  Derivatives: 'open and close a small perpetual position, then provide margin liquidity',
  CDP: 'mint a small stablecoin position against over-collateralised collateral',
  'Yield Aggregator': 'deposit into the top strategy and let it compound for a full cycle',
  'Basis Trading': 'hold a delta-neutral basis position through one funding cycle',
};

function farmSteps(p: Protocol, farm: Farm): string[] {
  const action = CATEGORY_ACTION[p.category ?? ''] ?? 'use the core product with real capital and keep the position active';
  const money = (n: number) =>
    `$${n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 0 })}`;
  const steps = [
    `Bridge ${money(farm.deposit)} to ${farm.chain} (cheapest chain this protocol lists); budget ${money(farm.feeUsd)} total fees for about ${FARM_ASSUMPTIONS.transactions} transactions.`,
    `On ${p.name}, ${action}; keep the position open at least ${FARM_ASSUMPTIONS.weeks} weeks so activity spans a full points epoch.`,
    `Repeat one genuine interaction weekly (deposit top-up, rebalance or trade) instead of one burst; expect ${farm.hours} hours of attention in total.`,
    `Carry cost at 5% APR on ${money(farm.deposit)} for ${FARM_ASSUMPTIONS.weeks} weeks is ${money(farm.carryUsd)}; priced time adds ${money(farm.timeUsd)}. All-in cost ${money(farm.costUsd)}.`,
    farm.verdict === 'SKIP'
      ? `Verdict SKIP: expected reward ${money(farm.expectedUsd)} under the stated scenario does not cover ${money(farm.costUsd)} cost (net ${money(farm.netUsd)}); only farm with idle capital already on ${farm.chain}.`
      : `Verdict ${farm.verdict}: expected reward ${money(farm.expectedUsd)} vs ${money(farm.costUsd)} cost (net ${money(farm.netUsd)}, ${money(farm.netPerHour)}/hour) if the pool is 2% of implied value.`,
    `Break-even: the airdrop pool must reach ${farm.breakEvenPoolPct}% of implied value for this deposit to pay for itself; withdraw if TVL falls 30% or a token is announced without a snapshot.`,
  ];
  return steps.map((s) => (s.length > 600 ? `${s.slice(0, 597)}...` : s));
}

// ---- build ----------------------------------------------------------------

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
}

export function buildRadar(snapshot: Snapshot) {
  const asOf = snapshot.as_of;
  const watch = new Set(snapshot.watchlist);
  const peers = snapshot.protocols.filter(isPeer);
  const beta = fitPeers(peers, asOf, 'base');
  const loo = looMedianMiss(peers, asOf, 'base');
  const variants = (['base', 'momentum', 'age', 'chains'] as Variant[]).map((v) => ({
    name: v === 'base' ? 'log TVL (kept)' : `+ ${v} (tested, not kept)`,
    looMedianMiss: Math.round(looMedianMiss(peers, asOf, v).miss * 100) / 100,
    kept: v === 'base',
  }));
  const loco = locoMedianMiss(peers, asOf);
  const absResid = loo.residuals.map(Math.abs).sort((a, b) => a - b);
  const conformalQ = quantile(absResid, Math.ceil((peers.length + 1) * 0.5) / peers.length);
  const coverage = loo.residuals.filter((r) => Math.abs(r) <= conformalQ).length / loo.residuals.length;

  const candidates = snapshot.protocols.filter((p) => statusOf(p) === 'board');
  const scored = candidates.map((p) => {
    const implied = Math.max(1000, Math.round(predict(beta, p, asOf, 'base')));
    return { p, implied };
  });
  scored.sort((a, b) => b.implied - a.implied || a.p.slug.localeCompare(b.p.slug));

  // Bootstrap rank ranges: resample peers, refit, re-rank every candidate.
  const REFITS = 200;
  const rng = mulberry32(20261211);
  const rankSamples = new Map<string, number[]>(scored.map((s) => [s.p.slug, []]));
  for (let r = 0; r < REFITS; r++) {
    const sample: Protocol[] = [];
    for (let i = 0; i < peers.length; i++) sample.push(peers[Math.floor(rng() * peers.length)]!);
    const b = fitPeers(sample, asOf, 'base');
    const vals = scored
      .map((s) => ({
        slug: s.p.slug,
        // Predictive bootstrap: refit uncertainty plus a resampled
        // leave-one-out residual, so rank ranges reflect model error.
        v: predict(b, s.p, asOf, 'base') *
          Math.exp(loo.residuals[Math.floor(rng() * loo.residuals.length)]!),
      }))
      .sort((x, y) => y.v - x.v || x.slug.localeCompare(y.slug));
    vals.forEach((entry, i) => rankSamples.get(entry.slug)!.push(i + 1));
  }

  const rows = scored.map((s, i) => {
    const p = s.p;
    const farm = farmOf(p, s.implied);
    const samples = [...rankSamples.get(p.slug)!].sort((a, b) => a - b);
    const age = ageDays(p, asOf);
    const readiness = Math.round(
      Math.max(0, Math.min(100,
        40 + Math.min((age ?? 365) / 365.25, 4) * 8 + Math.max(-20, Math.min(20, p.change_7d ?? 0)) * 0.8 +
        (watch.has(p.slug) ? 12 : 0))),
    );
    return {
      slug: p.slug,
      name: p.name,
      category: p.category ?? 'Uncategorised',
      chains: p.chains,
      tvl: p.tvl_usd,
      change7d: p.change_7d,
      ageDays: age,
      watchlist: watch.has(p.slug),
      rank: i + 1,
      implied: s.implied,
      impliedLo: Math.round(s.implied * Math.exp(-conformalQ)),
      impliedHi: Math.round(s.implied * Math.exp(conformalQ)),
      rankLo: quantile(samples, 0.1),
      rankHi: quantile(samples, 0.9),
      readiness,
      farm,
      steps: farmSteps(p, farm),
    };
  });

  const board: BoardRow[] = rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    rank: r.rank,
    implied_value_usd: r.implied,
    farm_steps: r.steps,
  }));

  const counts = { board: 0, setAside: 0, live: 0, liveCex: 0 };
  for (const p of snapshot.protocols) {
    const st = statusOf(p);
    if (st === 'board') counts.board++;
    else if (st === 'pre-token-set-aside') counts.setAside++;
    else if (st === 'live') counts.live++;
    else counts.liveCex++;
  }
  const farmCount = rows.filter((r) => r.farm.verdict === 'FARM').length;
  const marginalCount = rows.filter((r) => r.farm.verdict === 'MARGINAL').length;

  const radar = {
    meta: {
      title: 'Break-even Radar',
      asOf,
      source: snapshot.source,
      floorUsd: snapshot.floor_usd,
      total: snapshot.protocols.length,
      watchlistSize: snapshot.watchlist.length,
    },
    accounting: counts,
    model: {
      intercept: Math.round(beta[0]! * 10000) / 10000,
      slope: Math.round(beta[1]! * 10000) / 10000,
      peers: peers.length,
      looMedianMiss: Math.round(loo.miss * 100) / 100,
      locoMedianMiss: Math.round(loco * 100) / 100,
      conformalLevel: 50,
      conformalFactor: Math.round(Math.exp(conformalQ) * 100) / 100,
      conformalCoverage: Math.round(coverage * 1000) / 10,
      variants,
      bootstrapRefits: REFITS,
    },
    assumptions: FARM_ASSUMPTIONS,
    kpis: {
      watchlistCovered: rows.filter((r) => r.watchlist).length,
      boardRows: rows.length,
      farmCount,
      marginalCount,
      skipCount: rows.length - farmCount - marginalCount,
    },
    rows,
    liveTop: snapshot.protocols
      .filter((p) => statusOf(p) === 'live' || statusOf(p) === 'live-cex')
      .sort((a, b) => b.tvl_usd - a.tvl_usd)
      .slice(0, 24)
      .map((p) => ({
        slug: p.slug, name: p.name, category: p.category ?? 'Uncategorised',
        tvl: p.tvl_usd, mcap: p.mcap_usd, symbol: p.symbol,
      })),
  };
  return { board, radar };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `rows ${board.length} outside 100..4000`;
  const slugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  let prev = Infinity;
  const sorted = [...board].sort((a, b) => a.rank - b.rank);
  for (let i = 0; i < sorted.length; i++) {
    const r = sorted[i]!;
    if (r.rank !== i + 1) return `rank gap at ${i + 1}`;
    if (!slugs.has(r.slug)) return `invented slug ${r.slug}`;
    if (seen.has(r.slug)) return `duplicate slug ${r.slug}`;
    seen.add(r.slug);
    if (r.implied_value_usd > prev) return `implied value rises at rank ${r.rank}`;
    prev = r.implied_value_usd;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `farm steps count ${r.slug}`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `farm step length ${r.slug}: ${t.length}`;
    }
  }
  for (const w of snapshot.watchlist) if (!seen.has(w)) return `watchlist missing ${w}`;
  if (new Set(board.map((r) => r.implied_value_usd)).size < 2) return 'all implied values equal';
  return null;
}

export function dataScript(radar: unknown): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

export function ledgerCsv(snapshot: Snapshot, board: BoardRow[]): string {
  const rankOf = new Map(board.map((r) => [r.slug, r]));
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = ['slug,name,category,status,watchlist,tvl_usd,rank,implied_value_usd'];
  const sorted = [...snapshot.protocols].sort((a, b) => a.slug.localeCompare(b.slug));
  for (const p of sorted) {
    const row = rankOf.get(p.slug);
    lines.push([
      p.slug,
      esc(p.name),
      esc(p.category ?? ''),
      statusOf(p),
      snapshot.watchlist.includes(p.slug) ? 'yes' : 'no',
      String(p.tvl_usd),
      row ? String(row.rank) : '',
      row ? String(row.implied_value_usd) : '',
    ].join(','));
  }
  return `${lines.join('\n')}\n`;
}
