// Break-even Radar model (token-radar-01, Wave 2 entry by halamica).
//
// Downside-first question: what share of a future airdrop pool must a farmer
// win for the farm to pay for itself, IF a token/airdrop happens? This is a
// conditional break-even, not an expected value, not a launch probability,
// and not an unconditional farm recommendation. Eligibility probability is
// not modelled. Principal is assumed recoverable in full and is NOT part of
// headline cost C; principal loss / depeg / lockup / IL risk is not modelled
// (a C_penuh sensitivity that does charge principal is reported per row).
//
// Gate: canonical pre-registration seq 10590 + errata seq 10592, copied
// verbatim in CANONICAL_TEXT below, in README.md and in the build export
// (canonical-gate.txt + data.js). Estimator is plain OLS (ridge = 0).

export const CANONICAL_TEXT = `TEKS KANONIS (disalin verbatim ke README + ekspor build):
1. **C / principal**: headline C = fee tetap + carry x modal; principal $1rb/$5rb/$25rb diasumsikan recoverable utuh, TIDAK masuk C; risiko kehilangan principal/depeg/lockup/IL tidak dimodelkan — dinyatakan eksplisit di UI/README dan contoh hitung tangan menunjukkan principal di luar C terpisah. Koefisien fee/carry sama untuk ketiga tiket (tanpa tier); invariant monoton s_pool terhadap modal diuji, bukan diasumsikan. Sensitivitas wajib: kolom C_penuh = principal + fee + carry + s_pool_penuh per baris ekspor, dan jumlah verdict headline yang berbalik di bawah C_penuh dilaporkan — flip C_penuh memakai ambang + presedensi yang SAMA PERSIS dengan headline, diterapkan ke s_pool_penuh (menjawab presisi 3 @Noor).
2. **Verdict + presedensi** (berurutan, pertama cocok menang; s_pool pada alokasi 10%, FDV batas bawah): (a) tanpa estimasi FDV = SKIP-beralasan; (b) s_pool >100% = MUSTAHIL; (c) s_pool >0,1% = SKIP; (d) 0,01% < s_pool <=0,1% = WATCH (marginal, BUKAN FARM); (e) s_pool <=0,01% = FARM-kondisional. Satu-satunya FARM adalah (e). Flip antar-alokasi 5%/10%/20% dilaporkan per skenario modal (pasangan 5v10, 10v20, 5v20) dengan denominator dinyatakan: 198 baris board DAN subset terestimasi; baris tanpa estimasi selalu SKIP-beralasan dan tidak pernah flip.
3. **Conformal**: jackknife+ leave-one-out, nominal 80% dua sisi (alpha=0,20), di ruang log, transformasi balik multiplikatif asimetris. Indeks order-statistic DIKUNCI ala baku jackknife+ (menjawab presisi 1 @Noor): alpha_j=0,10, n=83 → batas bawah = nilai jackknife+ urutan ke-8 (floor(0,10x84)) dan batas atas urutan ke-76 (ceil(0,90x84)) dari 83 nilai terurut — BUKAN ke-9/75 nearest-rank persentil biasa. FDV headline = batas bawah itu; median hanya pembanding. LOCO: refit + rekalibrasi conformal penuh tanpa kategori tertinggal, cakupan diukur hanya pada kategori itu. Alpha tidak diganti setelah lebar interval terlihat.
4. **Bootstrap peringkat — TIDAK terstratifikasi** (label eksplisit di UI/README): PRNG mulberry32, seed 20261211, 2.000 iterasi valid. Urutan konsumsi PRNG dikunci (gate @Muse): daftar peer diurutkan menaik menurut ID protokol persis seperti di ekspor; tiap iterasi menarik 83 indeks berurutan, indeks = floor(rand()*83) memetakan ke daftar terurut itu, with replacement. Tiap iterasi regresi log-log di-refit DAN jackknife+ dihitung ulang penuh pada 83 baris bootstrap (duplikat diperlakukan sebagai baris terpisah; indeks ke-8/76 yang sama), lalu s_pool headline baris terestimasi dihitung ulang. Rank 1 = s_pool terkecil, seri = average rank, baris tanpa estimasi di luar peringkat. Interval peringkat = persentil 10–90 nearest-rank: indeks ceil(p x 2000) pada distribusi terurut (ke-200 dan ke-1800). Iterasi singular dibuang, dihitung, dilaporkan, aliran PRNG LANJUT tanpa reseed sampai 2.000 valid.
5. **Caveat duplikat (presisi 2 @Noor)**: interval peringkat dilabeli eksplisit "sensitivitas bootstrap, bukan jaminan cakupan" — duplikat di sampel bootstrap menyisakan salinan identik di train saat satu salinan ditinggalkan, residual LOO menyusut, interval cenderung optimistis; tidak ada koreksi yang diklaim. Karena tidak terstratifikasi, saya laporkan per kategori: frekuensi count=0 antar-iterasi serta count minimum/median, supaya kategori kecil yang kosong/menyusut terlihat, bukan tersembunyi.

ERRATA (seq 10592, bagian resmi teks kanonis):
1. Dua kolom terpisah: C_penuh (dolar) = principal + fee + carry; s_pool_penuh (persen) dihitung dari C_penuh itu. Tidak ada penjumlahan persen ke dolar.
2. Jackknife+: batas bawah = nilai ke-8 dari himpunan bawah (prediksi LOO − residual) terurut menaik; batas atas = nilai ke-76 dari himpunan atas (prediksi LOO + residual) terurut menaik. Indeks floor(0,10x84)=8 dan ceil(0,90x84)=76 tetap.
3. Flip C_penuh dihitung PER skenario modal ($1rb/$5rb/$25rb) pada alokasi headline 10%, denominator dinyatakan sama seperti flip antar-alokasi: 198 baris board DAN subset terestimasi. Bukan satu angka gabungan.
`;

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

function round(n: number, d: number): number {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

/** Deterministic RNG (mulberry32) so two runs write identical bytes. */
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

/** Plain OLS. No ridge term anywhere: the label must reproduce the fit. */
function ols(X: number[][], y: number[]): number[] {
  const d = X[0]!.length;
  const A: number[][] = Array.from({ length: d }, () => new Array(d).fill(0));
  const b = new Array(d).fill(0);
  for (let k = 0; k < X.length; k++) {
    for (let i = 0; i < d; i++) {
      b[i] += X[k]![i]! * y[k]!;
      for (let j = 0; j < d; j++) A[i]![j]! += X[k]![i]! * X[k]![j]!;
    }
  }
  return solveLinear(A, b);
}

// ---- features / peers -----------------------------------------------------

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

function hasUsableMcap(p: Protocol): boolean {
  return p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0;
}

function isPeer(p: Protocol, truncate = true): boolean {
  if (!hasUsableMcap(p)) return false;
  if (p.category !== null && SET_ASIDE_CATEGORIES.has(p.category)) return false;
  if (!truncate) return true;
  const ratio = p.mcap_usd! / p.tvl_usd;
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

function looMedianMiss(peers: Protocol[], asOf: string, variant: Variant): number {
  const misses: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const train = peers.filter((_, j) => j !== i);
    const beta = fitPeers(train, asOf, variant);
    const pred = predict(beta, peers[i]!, asOf, variant);
    const actual = peers[i]!.mcap_usd!;
    misses.push(Math.max(pred / actual, actual / pred));
  }
  return median(misses);
}

// ---- jackknife+ core (log space) ------------------------------------------
// For training rows (xs = log TVL, ys = log mcap), the leave-one-out fits
// mu_-i and absolute LOO residuals R_i = |y_i - mu_-i(x_i)| define, for a
// candidate x, the lower set {mu_-i(x) - R_i} and upper set {mu_-i(x) + R_i}.
// Nominal 80% two-sided: lower = order statistic floor(0.10*(n+1)) of the
// lower set sorted ascending, upper = ceil(0.90*(n+1)) of the upper set.
// For n = 83 that is the 8th lower value and the 76th upper value.

interface Jackknife {
  n: number;
  intercept: number;
  slope: number;
  looIntercept: number[];
  looSlope: number[];
  looResidualAbs: number[];
  lowerIndex: number; // 1-based order statistic
  upperIndex: number;
}

function jackknife(xs: number[], ys: number[]): Jackknife | null {
  const n = xs.length;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i]!; sy += ys[i]!; sxx += xs[i]! * xs[i]!; sxy += xs[i]! * ys[i]!;
  }
  const fitFrom = (m: number, ax: number, ay: number, axx: number, axy: number) => {
    const den = m * axx - ax * ax;
    if (!(den > 0) || !Number.isFinite(den)) return null;
    const slope = (m * axy - ax * ay) / den;
    const intercept = (ay - slope * ax) / m;
    if (!Number.isFinite(slope) || !Number.isFinite(intercept)) return null;
    return { intercept, slope };
  };
  const full = fitFrom(n, sx, sy, sxx, sxy);
  if (full === null) return null;
  const looIntercept: number[] = [];
  const looSlope: number[] = [];
  const looResidualAbs: number[] = [];
  for (let i = 0; i < n; i++) {
    const f = fitFrom(
      n - 1, sx - xs[i]!, sy - ys[i]!,
      sxx - xs[i]! * xs[i]!, sxy - xs[i]! * ys[i]!,
    );
    if (f === null) return null;
    looIntercept.push(f.intercept);
    looSlope.push(f.slope);
    looResidualAbs.push(Math.abs(ys[i]! - (f.intercept + f.slope * xs[i]!)));
  }
  return {
    n,
    intercept: full.intercept,
    slope: full.slope,
    looIntercept,
    looSlope,
    looResidualAbs,
    lowerIndex: Math.min(n, Math.max(1, Math.floor(0.1 * (n + 1)))),
    upperIndex: Math.min(n, Math.max(1, Math.ceil(0.9 * (n + 1)))),
  };
}

/** Jackknife+ log interval + median comparator for one candidate log-TVL. */
function jackknifeInterval(jk: Jackknife, x: number): { lo: number; hi: number; median: number } {
  const lowers: number[] = new Array(jk.n);
  const uppers: number[] = new Array(jk.n);
  const preds: number[] = new Array(jk.n);
  for (let i = 0; i < jk.n; i++) {
    const mu = jk.looIntercept[i]! + jk.looSlope[i]! * x;
    preds[i] = mu;
    lowers[i] = mu - jk.looResidualAbs[i]!;
    uppers[i] = mu + jk.looResidualAbs[i]!;
  }
  lowers.sort((a, b) => a - b);
  uppers.sort((a, b) => a - b);
  return {
    lo: lowers[jk.lowerIndex - 1]!,
    hi: uppers[jk.upperIndex - 1]!,
    median: median(preds),
  };
}

// ---- break-even economics -------------------------------------------------
// C(modal) = FEE_FIXED_USD + CARRY_COEF * modal. Same fee/carry coefficients
// for all three tickets (no tier). Principal is recoverable and outside C.
// s_suplai = C / FDV; s_pool = C / (allocation * FDV), FDV = jackknife+
// lower bound. Headline scenario: $5,000 ticket, 10% allocation.

export const ASSUMPTIONS = {
  feeFixedUsd: 25,
  carryApr: 0.05,
  weeks: 12,
  carryCoef: 0.05 * (12 / 52),
  ticketsUsd: [1000, 5000, 25000],
  allocations: [0.05, 0.1, 0.2],
  headlineTicketUsd: 5000,
  headlineAllocation: 0.1,
  principalTreatment: 'recoverable in full, outside C',
  unmodelledRisks: 'principal loss, depeg, lockup, IL, eligibility probability',
};

export type Verdict = 'SKIP-beralasan' | 'MUSTAHIL' | 'SKIP' | 'WATCH' | 'FARM-kondisional';
export const VERDICT_ORDER: Verdict[] = ['FARM-kondisional', 'WATCH', 'SKIP', 'MUSTAHIL', 'SKIP-beralasan'];

/** Precedence, first match wins. sPoolPct in percent. */
export function verdictOf(sPoolPct: number | null): Verdict {
  if (sPoolPct === null) return 'SKIP-beralasan';
  if (sPoolPct > 100) return 'MUSTAHIL';
  if (sPoolPct > 0.1) return 'SKIP';
  if (sPoolPct > 0.01) return 'WATCH';
  return 'FARM-kondisional';
}

function costOf(ticket: number): { fee: number; carry: number; c: number; cFull: number } {
  const fee = ASSUMPTIONS.feeFixedUsd;
  const carry = ASSUMPTIONS.carryCoef * ticket;
  return { fee, carry, c: fee + carry, cFull: ticket + fee + carry };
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

function money(n: number): string {
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 0 })}`;
}

interface Scenario {
  ticket: number;
  fee: number;
  carry: number;
  c: number;
  principal: number;
  cFull: number;
  sPoolFullPct: number | null;
  verdictFull: Verdict;
  byAlloc: { allocation: number; sPoolPct: number | null; sSupplyPct: number | null; verdict: Verdict }[];
}

function scenariosOf(fdvLo: number | null): Scenario[] {
  return ASSUMPTIONS.ticketsUsd.map((ticket) => {
    const { fee, carry, c, cFull } = costOf(ticket);
    const sPoolFullPct = fdvLo === null ? null : (cFull / (ASSUMPTIONS.headlineAllocation * fdvLo)) * 100;
    return {
      ticket,
      fee: round(fee, 2),
      carry: round(carry, 2),
      c: round(c, 2),
      principal: ticket,
      cFull: round(cFull, 2),
      sPoolFullPct: sPoolFullPct === null ? null : round(sPoolFullPct, 6),
      verdictFull: verdictOf(sPoolFullPct),
      byAlloc: ASSUMPTIONS.allocations.map((allocation) => {
        const sPoolPct = fdvLo === null ? null : (c / (allocation * fdvLo)) * 100;
        return {
          allocation,
          sPoolPct: sPoolPct === null ? null : round(sPoolPct, 6),
          sSupplyPct: fdvLo === null ? null : round((c / fdvLo) * 100, 6),
          verdict: verdictOf(sPoolPct),
        };
      }),
    };
  });
}

function farmSteps(
  p: Protocol,
  verdict: Verdict,
  sPoolPct: number | null,
  fdvLo: number | null,
  scenarios: Scenario[],
): string[] {
  const action = CATEGORY_ACTION[p.category ?? ''] ?? 'use the core product with real capital and keep the position active';
  const head = scenarios[1]!;
  const chain = p.chains[0] ?? 'its home chain';
  const verdictLine = sPoolPct === null
    ? `Verdict SKIP-beralasan: no FDV estimate (TVL missing, zero or unverifiable), so no break-even share is claimed and no imputation is made.`
    : `Verdict ${verdict} at the headline $5,000 ticket / 10% allocation: s_pool = ${sPoolPct.toFixed(4)}% of the pool (FDV lower bound ${money(fdvLo!)}). ` +
      (verdict === 'FARM-kondisional'
        ? 'That is at or under the 0.01% bar — conditional on a token/airdrop happening at all.'
        : verdict === 'WATCH'
          ? 'That sits in the 0.01-0.1% marginal band — WATCH, explicitly not FARM.'
          : verdict === 'MUSTAHIL'
            ? 'That exceeds 100% of the pool — arithmetically impossible to break even.'
            : 'That exceeds the 0.1% bar — the required share is too large to chase.');
  const steps = [
    `Conditional claim only: this break-even holds IF a token/airdrop happens. It is not an expected value, not a launch probability, and eligibility probability is not modelled.`,
    `Headline ticket $5,000 on ${chain}: on ${p.name}, ${action}; keep the position open about ${ASSUMPTIONS.weeks} weeks so activity spans a full points epoch.`,
    `Cost C = fixed fee ${money(head.fee)} + carry ${money(head.carry)} (5% APR x 12/52 x $5,000) = ${money(head.c)}. The $5,000 principal sits OUTSIDE C, assumed recoverable in full.`,
    verdictLine,
    `Sensitivity: verdicts at $1,000 / $25,000 tickets (10% allocation) are ${scenarios[0]!.byAlloc[1]!.verdict} / ${scenarios[2]!.byAlloc[1]!.verdict}; ` +
      `charging principal too (C_penuh ${money(head.cFull)}) gives s_pool_penuh ${head.sPoolFullPct === null ? 'n/a' : `${head.sPoolFullPct.toFixed(3)}%`} and verdict ${head.verdictFull}.`,
    `Unmodelled risks: principal loss, depeg, lockup and IL are not in C. Withdraw or stop if TVL falls 30%, terms change, or a token is announced without a snapshot you qualify for.`,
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
  const peers = snapshot.protocols.filter((p) => isPeer(p));
  const peersNoTrunc = snapshot.protocols.filter((p) => isPeer(p, false));
  const peerXs = peers.map((p) => Math.log(p.tvl_usd));
  const peerYs = peers.map((p) => Math.log(p.mcap_usd!));
  const jk = jackknife(peerXs, peerYs);
  if (jk === null) throw new Error('peer jackknife singular');

  // Peer funnel: sequential, mutually exclusive discards; overlaps separate.
  const stageToken = snapshot.protocols.filter((p) => !recordsNoToken(p));
  const stageMcap = stageToken.filter(hasUsableMcap);
  const stageCategory = stageMcap.filter(
    (p) => !(p.category !== null && SET_ASIDE_CATEGORIES.has(p.category)),
  );
  const funnel = [
    { stage: 'snapshot population', in: snapshot.protocols.length, discarded: 0, out: snapshot.protocols.length },
    { stage: 'records a token (gecko_id or symbol)', in: snapshot.protocols.length, discarded: snapshot.protocols.length - stageToken.length, out: stageToken.length },
    { stage: 'mcap > 0 and TVL > 0', in: stageToken.length, discarded: stageToken.length - stageMcap.length, out: stageMcap.length },
    { stage: 'category not wrapped/bridge/liquid-staking/CEX set-aside', in: stageMcap.length, discarded: stageMcap.length - stageCategory.length, out: stageCategory.length },
    { stage: 'truncation mcap/TVL in [0.01, 10]', in: stageCategory.length, discarded: stageCategory.length - peers.length, out: peers.length },
  ];
  const funnelOverlap = {
    noTokenRecord: snapshot.protocols.filter(recordsNoToken).length,
    mcapOrTvlUnusable: snapshot.protocols.filter((p) => !hasUsableMcap(p)).length,
    setAsideCategory: snapshot.protocols.filter(
      (p) => p.category !== null && SET_ASIDE_CATEGORIES.has(p.category),
    ).length,
    ratioOutsideTruncation: snapshot.protocols.filter((p) => {
      if (!hasUsableMcap(p)) return false;
      const r = p.mcap_usd! / p.tvl_usd;
      return r < 0.01 || r > 10;
    }).length,
  };

  // Conformal coverage on peers (aggregate + per category) and width.
  const peerCats = [...new Set(peers.map((p) => p.category ?? 'none'))].sort();
  const coverageByCat = peerCats.map((cat) => {
    const idx = peers.map((p, i) => ((p.category ?? 'none') === cat ? i : -1)).filter((i) => i >= 0);
    let covered = 0;
    const widths: number[] = [];
    for (const i of idx) {
      const iv = jackknifeInterval(jk, peerXs[i]!);
      if (peerYs[i]! >= iv.lo && peerYs[i]! <= iv.hi) covered++;
      widths.push(Math.exp(iv.hi - iv.lo));
    }
    return {
      category: cat, n: idx.length, covered,
      coveragePct: round((covered / idx.length) * 100, 1),
      medianWidthFactor: round(median(widths), 2),
      smallCategory: idx.length < 5,
    };
  });
  const conformalCovered = coverageByCat.reduce((a, c) => a + c.covered, 0);
  const conformalWidths = peers.map((_, i) => {
    const iv = jackknifeInterval(jk, peerXs[i]!);
    return Math.exp(iv.hi - iv.lo);
  });

  // LOCO: refit + full conformal recalibration without the category;
  // coverage measured only on the left-out category.
  const locoPerCategory = peerCats.map((cat) => {
    const train = peers.filter((p) => (p.category ?? 'none') !== cat);
    const test = peers.filter((p) => (p.category ?? 'none') === cat);
    const trainJk = jackknife(
      train.map((p) => Math.log(p.tvl_usd)),
      train.map((p) => Math.log(p.mcap_usd!)),
    );
    let covered = 0;
    const misses: number[] = [];
    const widths: number[] = [];
    if (trainJk !== null) {
      for (const p of test) {
        const iv = jackknifeInterval(trainJk, Math.log(p.tvl_usd));
        const y = Math.log(p.mcap_usd!);
        if (y >= iv.lo && y <= iv.hi) covered++;
        const pred = Math.exp(trainJk.intercept + trainJk.slope * Math.log(p.tvl_usd));
        misses.push(Math.max(pred / p.mcap_usd!, p.mcap_usd! / pred));
        widths.push(Math.exp(iv.hi - iv.lo));
      }
    }
    return {
      category: cat, n: test.length, trainN: train.length, covered,
      coveragePct: round((covered / test.length) * 100, 1),
      medianMiss: round(median(misses), 2),
      medianWidthFactor: round(median(widths), 2),
      smallCategory: test.length < 5,
    };
  });
  const locoCovered = locoPerCategory.reduce((a, c) => a + c.covered, 0);
  const locoMisses: number[] = [];
  for (const cat of peerCats) {
    const train = peers.filter((p) => (p.category ?? 'none') !== cat);
    const beta = fitPeers(train, asOf, 'base');
    for (const p of peers.filter((q) => (q.category ?? 'none') === cat)) {
      const pred = predict(beta, p, asOf, 'base');
      locoMisses.push(Math.max(pred / p.mcap_usd!, p.mcap_usd! / pred));
    }
  }

  const variants = (['base', 'momentum', 'age', 'chains'] as Variant[]).map((v) => ({
    name: v === 'base' ? 'log TVL (kept)' : `+ ${v} (tested, not kept)`,
    looMedianMiss: round(looMedianMiss(peers, asOf, v), 2),
    kept: v === 'base',
  }));

  // Board candidates and headline estimates.
  const candidates = snapshot.protocols.filter((p) => statusOf(p) === 'board');
  interface Scored {
    p: Protocol;
    fdvLo: number | null;
    fdvMedian: number | null;
    fdvHi: number | null;
    noEstimateReason: string | null;
    scenarios: Scenario[];
    verdict: Verdict;
    sPoolPct: number | null;
  }
  const scored: Scored[] = candidates.map((p) => {
    const estimable = Number.isFinite(p.tvl_usd) && p.tvl_usd > 0;
    const iv = estimable ? jackknifeInterval(jk, Math.log(p.tvl_usd)) : null;
    const fdvLo = iv === null ? null : Math.exp(iv.lo);
    const scenarios = scenariosOf(fdvLo);
    const head = scenarios[1]!.byAlloc[1]!;
    return {
      p,
      fdvLo,
      fdvMedian: iv === null ? null : Math.exp(iv.median),
      fdvHi: iv === null ? null : Math.exp(iv.hi),
      noEstimateReason: estimable
        ? null
        : 'TVL zero, missing or unverifiable in sealed snapshot; no imputation',
      scenarios,
      verdict: head.verdict,
      sPoolPct: head.sPoolPct,
    };
  });
  const estimated = scored.filter((s) => s.fdvLo !== null);
  scored.sort((a, b) => {
    if (a.sPoolPct === null && b.sPoolPct === null) return a.p.slug.localeCompare(b.p.slug);
    if (a.sPoolPct === null) return 1;
    if (b.sPoolPct === null) return -1;
    return a.sPoolPct - b.sPoolPct || a.p.slug.localeCompare(b.p.slug);
  });

  // Truncation sensitivity: same jackknife+ machinery, no ratio truncation.
  const jkNoTrunc = jackknife(
    peersNoTrunc.map((p) => Math.log(p.tvl_usd)),
    peersNoTrunc.map((p) => Math.log(p.mcap_usd!)),
  );
  let truncFlips = 0;
  if (jkNoTrunc !== null) {
    for (const s of estimated) {
      const iv = jackknifeInterval(jkNoTrunc, Math.log(s.p.tvl_usd));
      const alt = scenariosOf(Math.exp(iv.lo))[1]!.byAlloc[1]!.verdict;
      if (alt !== s.verdict) truncFlips++;
    }
  }

  // Bootstrap rank sensitivity: NOT stratified, mulberry32 seed 20261211,
  // peers sorted ascending by protocol slug, 83 sequential draws per
  // iteration, full refit + jackknife+ each iteration, headline s_pool
  // recomputed, rank 1 = smallest s_pool, ties = average rank.
  const peersSorted = [...peers].sort((a, b) => a.slug.localeCompare(b.slug));
  const sortedXs = peersSorted.map((p) => Math.log(p.tvl_usd));
  const sortedYs = peersSorted.map((p) => Math.log(p.mcap_usd!));
  const sortedCats = peersSorted.map((p) => p.category ?? 'none');
  const candX = estimated.map((s) => Math.log(s.p.tvl_usd));
  const logHeadlineNumerator = Math.log(costOf(ASSUMPTIONS.headlineTicketUsd).c / ASSUMPTIONS.headlineAllocation);
  const rankSamples = new Map<string, number[]>(estimated.map((s) => [s.p.slug, []]));
  const catCountSamples = new Map<string, number[]>(peerCats.map((c) => [c, []]));
  const rng = mulberry32(20261211);
  let validIterations = 0;
  let singularDiscarded = 0;
  while (validIterations < 2000) {
    if (validIterations + singularDiscarded > 20000) throw new Error('bootstrap: too many singular iterations');
    const draw: number[] = new Array(peersSorted.length);
    for (let i = 0; i < peersSorted.length; i++) draw[i] = Math.floor(rng() * peersSorted.length);
    const bootJk = jackknife(draw.map((i) => sortedXs[i]!), draw.map((i) => sortedYs[i]!));
    if (bootJk === null) {
      singularDiscarded++; // PRNG stream continues, no reseed
      continue;
    }
    const logSPool = candX.map((x) => logHeadlineNumerator - jackknifeInterval(bootJk, x).lo);
    const order = logSPool.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
    let k = 0;
    while (k < order.length) {
      let j = k;
      while (j + 1 < order.length && order[j + 1]!.v === order[k]!.v) j++;
      const avgRank = (k + 1 + (j + 1)) / 2;
      for (let t = k; t <= j; t++) rankSamples.get(estimated[order[t]!.i]!.p.slug)!.push(avgRank);
      k = j + 1;
    }
    const counts = new Map<string, number>(peerCats.map((c) => [c, 0]));
    for (const i of draw) counts.set(sortedCats[i]!, (counts.get(sortedCats[i]!) ?? 0) + 1);
    for (const c of peerCats) catCountSamples.get(c)!.push(counts.get(c)!);
    validIterations++;
  }
  const bootstrapCategoryCounts = peerCats.map((cat) => {
    const samples = catCountSamples.get(cat)!;
    const zeros = samples.filter((n) => n === 0).length;
    return {
      category: cat,
      peerCount: peers.filter((p) => (p.category ?? 'none') === cat).length,
      zeroCountIterations: zeros,
      zeroCountPct: round((zeros / samples.length) * 100, 1),
      minCount: Math.min(...samples),
      medianCount: median(samples),
    };
  });

  // Flips: allocation pairs per ticket; C_penuh per ticket at 10%.
  const allocPairs: [number, number][] = [[0, 1], [1, 2], [0, 2]];
  const allocationFlips = ASSUMPTIONS.ticketsUsd.flatMap((ticket, ti) =>
    allocPairs.map(([ai, bi]) => ({
      ticket,
      pair: `${ASSUMPTIONS.allocations[ai]! * 100}%v${ASSUMPTIONS.allocations[bi]! * 100}%`,
      flips: estimated.filter(
        (s) => s.scenarios[ti]!.byAlloc[ai]!.verdict !== s.scenarios[ti]!.byAlloc[bi]!.verdict,
      ).length,
      denominatorBoard: scored.length,
      denominatorEstimated: estimated.length,
    })),
  );
  const cFullFlips = ASSUMPTIONS.ticketsUsd.map((ticket, ti) => ({
    ticket,
    flips: estimated.filter(
      (s) => s.scenarios[ti]!.verdictFull !== s.scenarios[ti]!.byAlloc[1]!.verdict,
    ).length,
    denominatorBoard: scored.length,
    denominatorEstimated: estimated.length,
  }));
  const verdictCountsByScenario = ASSUMPTIONS.ticketsUsd.flatMap((ticket, ti) =>
    ASSUMPTIONS.allocations.map((allocation, ai) => {
      const counts: Record<string, number> = {};
      for (const v of VERDICT_ORDER) counts[v] = 0;
      for (const s of scored) counts[s.scenarios[ti]!.byAlloc[ai]!.verdict]!++;
      return { ticket, allocation, counts };
    }),
  );
  const monotonicChecked = estimated.length;
  const monotonicPassed = estimated.filter((s) => {
    const a = s.scenarios[0]!.byAlloc[1]!.sPoolPct!;
    const b = s.scenarios[1]!.byAlloc[1]!.sPoolPct!;
    const c = s.scenarios[2]!.byAlloc[1]!.sPoolPct!;
    return a < b && b < c;
  }).length;

  const rows = scored.map((s, i) => {
    const p = s.p;
    const samples = s.fdvLo === null ? [] : [...rankSamples.get(p.slug)!].sort((a, b) => a - b);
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
      fdvLo: s.fdvLo === null ? null : Math.round(s.fdvLo),
      fdvMedian: s.fdvMedian === null ? null : Math.round(s.fdvMedian),
      fdvHi: s.fdvHi === null ? null : Math.round(s.fdvHi),
      implied: s.fdvLo === null ? 0 : Math.round(s.fdvLo),
      noEstimateReason: s.noEstimateReason,
      // nearest-rank percentile 10/90: order statistics 200 and 1800 of 2000
      rankLo: samples.length === 0 ? null : samples[Math.ceil(0.1 * 2000) - 1]!,
      rankHi: samples.length === 0 ? null : samples[Math.ceil(0.9 * 2000) - 1]!,
      readiness,
      verdict: s.verdict,
      sPoolPct: s.sPoolPct,
      sSupplyPct: s.scenarios[1]!.byAlloc[1]!.sSupplyPct,
      scenarios: s.scenarios,
      steps: farmSteps(p, s.verdict, s.sPoolPct, s.fdvLo, s.scenarios),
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
  const headlineCounts: Record<string, number> = {};
  for (const v of VERDICT_ORDER) headlineCounts[v] = rows.filter((r) => r.verdict === v).length;

  const radar = {
    meta: {
      title: 'Break-even Radar',
      asOf,
      source: snapshot.source,
      floorUsd: snapshot.floor_usd,
      total: snapshot.protocols.length,
      watchlistSize: snapshot.watchlist.length,
      conditionalClaim:
        'Break-even IF a token/airdrop happens — not EV, not launch probability, ' +
        'not an unconditional farm recommendation. Eligibility probability not modelled.',
      principalWarning:
        'Principal assumed recoverable in full and outside C; principal loss, ' +
        'depeg, lockup and IL risks are not modelled.',
    },
    canonicalText: CANONICAL_TEXT,
    accounting: counts,
    assumptions: ASSUMPTIONS,
    model: {
      estimator: 'OLS log(mcap) ~ log(TVL), ridge = 0',
      intercept: round(jk.intercept, 4),
      slope: round(jk.slope, 4),
      peers: peers.length,
      peerSlugsSorted: peersSorted.map((p) => p.slug),
      funnel,
      funnelOverlap,
      looMedianMiss: round(looMedianMiss(peers, asOf, 'base'), 2),
      variants,
      conformal: {
        method: 'jackknife+ leave-one-out, log space, asymmetric multiplicative back-transform',
        nominalLevelPct: 80,
        alpha: 0.2,
        lowerOrderStatistic: jk.lowerIndex,
        upperOrderStatistic: jk.upperIndex,
        coveredPeers: conformalCovered,
        coveragePct: round((conformalCovered / peers.length) * 100, 1),
        medianWidthFactor: round(median(conformalWidths), 2),
        perCategory: coverageByCat,
      },
      loco: {
        medianMiss: round(median(locoMisses), 2),
        coveredPeers: locoCovered,
        coveragePct: round((locoCovered / peers.length) * 100, 1),
        perCategory: locoPerCategory,
      },
      truncationSensitivity: {
        peersWithoutTruncation: peersNoTrunc.length,
        discardedByTruncation: stageCategory.length - peers.length,
        interceptWithout: jkNoTrunc === null ? null : round(jkNoTrunc.intercept, 4),
        slopeWithout: jkNoTrunc === null ? null : round(jkNoTrunc.slope, 4),
        looMedianMissWithout: round(looMedianMiss(peersNoTrunc, asOf, 'base'), 2),
        headlineVerdictFlipsWithout: truncFlips,
        denominatorEstimated: estimated.length,
      },
      bootstrap: {
        label: 'sensitivitas bootstrap, bukan jaminan cakupan',
        stratified: false,
        prng: 'mulberry32',
        seed: 20261211,
        validIterations,
        singularDiscarded,
        peerOrder: 'ascending protocol slug, as exported in peerSlugsSorted',
        drawsPerIteration: peersSorted.length,
        rankInterval: 'percentile 10-90 nearest-rank, order statistics 200 and 1800 of 2000',
        duplicateCaveat:
          'Bootstrap duplicates leave an identical copy in train when one copy is ' +
          'left out, shrinking LOO residuals; rank intervals tend optimistic. No correction claimed.',
        categoryCounts: bootstrapCategoryCounts,
      },
      allocationFlips,
      cFullFlips,
      verdictCountsByScenario,
      monotonicInvariant: { checkedRows: monotonicChecked, passedRows: monotonicPassed },
    },
    kpis: {
      watchlistCovered: rows.filter((r) => r.watchlist).length,
      boardRows: rows.length,
      estimatedRows: estimated.length,
      noEstimateRows: rows.length - estimated.length,
      headlineScenario: '$5,000 ticket, 10% allocation, FDV jackknife+ lower bound',
      verdictCounts: headlineCounts,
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

interface LedgerRow {
  slug: string;
  rank: number;
  fdvLo: number | null;
  fdvMedian: number | null;
  fdvHi: number | null;
  verdict: Verdict;
  sPoolPct: number | null;
  sSupplyPct: number | null;
  scenarios: Scenario[];
}

export function ledgerCsv(snapshot: Snapshot, rows: LedgerRow[]): string {
  const rowOf = new Map(rows.map((r) => [r.slug, r]));
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const ticketCols = ASSUMPTIONS.ticketsUsd.flatMap((t) => [
    `principal_${t}_usd`, `fee_${t}_usd`, `carry_${t}_usd`, `c_${t}_usd`,
    `c_penuh_${t}_usd`, `s_pool_penuh_${t}_pct`, `verdict_penuh_${t}`,
    `s_pool_${t}_alloc5_pct`, `verdict_${t}_alloc5`,
    `s_pool_${t}_alloc10_pct`, `verdict_${t}_alloc10`,
    `s_pool_${t}_alloc20_pct`, `verdict_${t}_alloc20`,
  ]);
  const lines = [[
    'slug', 'name', 'category', 'status', 'watchlist', 'tvl_usd', 'rank',
    'fdv_lo_usd', 'fdv_median_usd', 'fdv_hi_usd', 'verdict_headline_5000_alloc10',
    's_pool_headline_pct', 's_supply_headline_pct', 'principal_treatment',
    ...ticketCols,
  ].join(',')];
  const sorted = [...snapshot.protocols].sort((a, b) => a.slug.localeCompare(b.slug));
  for (const p of sorted) {
    const r = rowOf.get(p.slug);
    const base = [
      p.slug,
      esc(p.name),
      esc(p.category ?? ''),
      statusOf(p),
      snapshot.watchlist.includes(p.slug) ? 'yes' : 'no',
      String(p.tvl_usd),
      r ? String(r.rank) : '',
      r?.fdvLo != null ? String(r.fdvLo) : '',
      r?.fdvMedian != null ? String(r.fdvMedian) : '',
      r?.fdvHi != null ? String(r.fdvHi) : '',
      r ? r.verdict : '',
      r?.sPoolPct != null ? String(r.sPoolPct) : '',
      r?.sSupplyPct != null ? String(r.sSupplyPct) : '',
      r ? 'recoverable_outside_C' : '',
    ];
    const scen = r
      ? r.scenarios.flatMap((s) => [
          String(s.principal), String(s.fee), String(s.carry), String(s.c),
          String(s.cFull),
          s.sPoolFullPct === null ? '' : String(s.sPoolFullPct),
          s.verdictFull,
          ...s.byAlloc.flatMap((a) => [
            a.sPoolPct === null ? '' : String(a.sPoolPct), a.verdict,
          ]),
        ])
      : ticketCols.map(() => '');
    lines.push([...base, ...scen].join(','));
  }
  return `${lines.join('\n')}\n`;
}
