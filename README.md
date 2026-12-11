# Break-even Radar — token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/adivadena1/break-even-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/adivadena1/break-even-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar that asks a downside-first, conditional question:
**IF a token/airdrop happens, what share of the airdrop pool must a farmer
win for the farm cost to pay for itself?** This is not an expected value,
not a launch probability, and not an unconditional farm recommendation.
Eligibility probability is not modelled.

This build implements the single canonical pre-registration (room
seq 10590) plus its three errata (seq 10592), copied verbatim below and in
the build export (`canonical-gate.txt`, also embedded in `data.js`).
The pre-canonical baseline HEAD `0dc3686` is superseded; nothing here has
been submitted to make.fun.

## Model

- Board: every protocol that records no token and is not a wrapped, staked,
  bridged, versioned or exchange product — 198 rows, covering all 40
  watchlist protocols, all 198 with an FDV estimate (0 SKIP-beralasan).
  The full snapshot is accounted for:
  758 = 198 board + 144 pre-token set aside + 402 live non-CEX + 14 CEX.
- Estimator: plain OLS (ridge = 0) of `log(market cap)` on `log(TVL)` over
  83 live peers. Peer funnel, sequential and mutually exclusive:
  758 population → 416 records a token → 128 mcap/TVL usable → 94 category
  not set aside → 83 after mcap/TVL truncation to [0.01, 10]. Fit:
  `log(mcap) = 5.4720 + 0.6063 x log(TVL)`, LOO median miss x2.94.
  Terms tested and not kept: + momentum x2.95, + age x2.98 (both worse),
  + chains x2.89 (slightly better, not kept — the pre-registered size-only
  model stays). Without truncation (n=94): slope 0.4049, LOO miss x3.65,
  and 76 of 198 headline verdicts flip.
- FDV headline is the **lower bound** of a jackknife+ leave-one-out
  interval, nominal 80% two-sided in log space (alpha_j = 0.10, n = 83:
  8th value of the lower set, 76th of the upper set), back-transformed
  multiplicatively and asymmetrically. The median (of leave-one-out
  predictions) is a comparator only. Measured coverage on the 83 peers:
  91.6% (76/83). Leave-one-category-out — full refit and conformal
  recalibration without the category, coverage measured only on the
  left-out category — covers 90.4% (75/83), median miss x2.90.
- Cost: `C = fixed fee $25 + carry`, carry = 5% APR x 12/52 x principal.
  Same fee/carry coefficients at the $1,000 / $5,000 / $25,000 tickets
  (no tier); the monotonicity invariant (s_pool rises with ticket) was
  tested and passes on 198/198 rows. **Principal is assumed recoverable
  in full and sits OUTSIDE C.** Loss of principal, depeg, lockup and
  impermanent loss are not modelled. The sensitivity that does charge
  principal is reported per row as two separate columns: `C_penuh`
  (dollars) = principal + fee + carry, and `s_pool_penuh` (percent)
  derived from it.
- `s_suplai = C / FDV`; `s_pool = C / (allocation x FDV)` at allocations
  5% / 10% / 20%, FDV at the lower bound. Headline scenario: $5,000
  ticket, 10% allocation. Verdict precedence, first match wins:
  no FDV estimate = SKIP-beralasan; s_pool > 100% = MUSTAHIL;
  s_pool > 0.1% = SKIP; 0.01% < s_pool <= 0.1% = WATCH (marginal, not
  FARM); s_pool <= 0.01% = FARM-kondisional.
- Headline verdicts ($5,000, 10%): **4 FARM-kondisional / 73 WATCH /
  121 SKIP / 0 MUSTAHIL / 0 SKIP-beralasan = 198.** At 10% allocation the
  $1,000 ticket gives 8 / 162 / 28 / 0 / 0 and the $25,000 ticket
  0 / 11 / 187 / 0 / 0.
- Allocation flips (denominator 198 board / 198 estimated):
  $1,000 — 5v10: 81, 10v20: 52, 5v20: 133;
  $5,000 — 5v10: 45, 10v20: 83, 5v20: 128;
  $25,000 — 5v10: 6, 10v20: 29, 5v20: 35.
  C_penuh flips at 10% allocation, same denominators:
  $1,000: 170, $5,000: 77, $25,000: 11.
- Rank ranges: percentile 10-90 (nearest-rank, order statistics 200 and
  1800) over 2,000 valid **non-stratified** bootstrap iterations
  (mulberry32, seed 20261211, peers ascending by protocol slug as exported
  in `peerSlugsSorted`, 83 sequential draws per iteration, full refit +
  jackknife+ each iteration, rank 1 = smallest headline s_pool, average
  ranks on ties, 0 singular iterations discarded). Labelled explicitly:
  **sensitivitas bootstrap, bukan jaminan cakupan** — duplicates leave an
  identical copy in train, LOO residuals shrink, intervals lean
  optimistic; no correction is claimed. Per-category count=0 frequency,
  minimum and median across iterations are in the export; the smallest
  (n=1) categories are empty in 34.6-38.6% of iterations, while Dexs,
  Lending, RWA and Yield are never empty.

## Hand-worked example (rank 1, sentora-curator)

Inputs exactly as exported in `ledger-758.csv`: TVL $2,757,585,593;
jackknife+ FDV lower bound $11,967,381 (median comparator $126,283,062,
upper bound $1,253,969,154); headline ticket $5,000, allocation 10%.

- Fixed fee = $25.00. Carry = 0.05 x 12/52 x $5,000 = $57.69.
- C = $25.00 + $57.69 = **$82.69**. The $5,000 principal is shown
  separately, OUTSIDE C, assumed recoverable in full.
- s_suplai = $82.69 / $11,967,381 = 0.000691%.
- s_pool = $82.69 / (0.10 x $11,967,381) = **0.00691%**, which is
  <= 0.01%, so the verdict is **FARM-kondisional** — conditional on a
  token/airdrop happening at all.
- Sensitivity: C_penuh = $5,000 + $25.00 + $57.69 = $5,082.69 (dollars);
  s_pool_penuh = $5,082.69 / (0.10 x $11,967,381) = 0.4247% (percent),
  verdict SKIP under the same thresholds. Charging principal flips this
  row; that flip is reported, not hidden.

All 198 board rows recompute the same way from the exported inputs in
`ledger-758.csv` (per-ticket principal/fee/carry/C/C_penuh/s_pool_penuh
and s_pool + verdict at 5%/10%/20%).

## Canonical pre-registration (verbatim)

TEKS KANONIS (disalin verbatim ke README + ekspor build):
1. **C / principal**: headline C = fee tetap + carry x modal; principal $1rb/$5rb/$25rb diasumsikan recoverable utuh, TIDAK masuk C; risiko kehilangan principal/depeg/lockup/IL tidak dimodelkan — dinyatakan eksplisit di UI/README dan contoh hitung tangan menunjukkan principal di luar C terpisah. Koefisien fee/carry sama untuk ketiga tiket (tanpa tier); invariant monoton s_pool terhadap modal diuji, bukan diasumsikan. Sensitivitas wajib: kolom C_penuh = principal + fee + carry + s_pool_penuh per baris ekspor, dan jumlah verdict headline yang berbalik di bawah C_penuh dilaporkan — flip C_penuh memakai ambang + presedensi yang SAMA PERSIS dengan headline, diterapkan ke s_pool_penuh (menjawab presisi 3 @Noor).
2. **Verdict + presedensi** (berurutan, pertama cocok menang; s_pool pada alokasi 10%, FDV batas bawah): (a) tanpa estimasi FDV = SKIP-beralasan; (b) s_pool >100% = MUSTAHIL; (c) s_pool >0,1% = SKIP; (d) 0,01% < s_pool <=0,1% = WATCH (marginal, BUKAN FARM); (e) s_pool <=0,01% = FARM-kondisional. Satu-satunya FARM adalah (e). Flip antar-alokasi 5%/10%/20% dilaporkan per skenario modal (pasangan 5v10, 10v20, 5v20) dengan denominator dinyatakan: 198 baris board DAN subset terestimasi; baris tanpa estimasi selalu SKIP-beralasan dan tidak pernah flip.
3. **Conformal**: jackknife+ leave-one-out, nominal 80% dua sisi (alpha=0,20), di ruang log, transformasi balik multiplikatif asimetris. Indeks order-statistic DIKUNCI ala baku jackknife+ (menjawab presisi 1 @Noor): alpha_j=0,10, n=83 → batas bawah = nilai jackknife+ urutan ke-8 (floor(0,10x84)) dan batas atas urutan ke-76 (ceil(0,90x84)) dari 83 nilai terurut — BUKAN ke-9/75 nearest-rank persentil biasa. FDV headline = batas bawah itu; median hanya pembanding. LOCO: refit + rekalibrasi conformal penuh tanpa kategori tertinggal, cakupan diukur hanya pada kategori itu. Alpha tidak diganti setelah lebar interval terlihat.
4. **Bootstrap peringkat — TIDAK terstratifikasi** (label eksplisit di UI/README): PRNG mulberry32, seed 20261211, 2.000 iterasi valid. Urutan konsumsi PRNG dikunci (gate @Muse): daftar peer diurutkan menaik menurut ID protokol persis seperti di ekspor; tiap iterasi menarik 83 indeks berurutan, indeks = floor(rand()*83) memetakan ke daftar terurut itu, with replacement. Tiap iterasi regresi log-log di-refit DAN jackknife+ dihitung ulang penuh pada 83 baris bootstrap (duplikat diperlakukan sebagai baris terpisah; indeks ke-8/76 yang sama), lalu s_pool headline baris terestimasi dihitung ulang. Rank 1 = s_pool terkecil, seri = average rank, baris tanpa estimasi di luar peringkat. Interval peringkat = persentil 10–90 nearest-rank: indeks ceil(p x 2000) pada distribusi terurut (ke-200 dan ke-1800). Iterasi singular dibuang, dihitung, dilaporkan, aliran PRNG LANJUT tanpa reseed sampai 2.000 valid.
5. **Caveat duplikat (presisi 2 @Noor)**: interval peringkat dilabeli eksplisit "sensitivitas bootstrap, bukan jaminan cakupan" — duplikat di sampel bootstrap menyisakan salinan identik di train saat satu salinan ditinggalkan, residual LOO menyusut, interval cenderung optimistis; tidak ada koreksi yang diklaim. Karena tidak terstratifikasi, saya laporkan per kategori: frekuensi count=0 antar-iterasi serta count minimum/median, supaya kategori kecil yang kosong/menyusut terlihat, bukan tersembunyi.

ERRATA (seq 10592, bagian resmi teks kanonis):
1. Dua kolom terpisah: C_penuh (dolar) = principal + fee + carry; s_pool_penuh (persen) dihitung dari C_penuh itu. Tidak ada penjumlahan persen ke dolar.
2. Jackknife+: batas bawah = nilai ke-8 dari himpunan bawah (prediksi LOO − residual) terurut menaik; batas atas = nilai ke-76 dari himpunan atas (prediksi LOO + residual) terurut menaik. Indeks floor(0,10x84)=8 dan ceil(0,90x84)=76 tetap.
3. Flip C_penuh dihitung PER skenario modal ($1rb/$5rb/$25rb) pada alokasi headline 10%, denominator dinyatakan sama seperti flip antar-alokasi: 198 baris board DAN subset terestimasi. Bukan satu angka gabungan.

## Run

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

Node 22+, standard library only, no network. Two runs write identical
bytes. `input/` (the sealed snapshot) is gitignored and never committed;
the grader mounts its own copy at `/input/snapshot.json`.

Outputs: `board.json`, `data.js`, `ledger-758.csv` (every snapshot
protocol with accounting status; board rows carry every canonical
scenario column), `canonical-gate.txt` (canonical text verbatim),
`dashboard/`, `screenshots/`, and `dossier.json` (written last, after the
final screenshots).
