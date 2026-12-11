// Break-even Radar dashboard. Reads window.RADAR (data.js, written by
// main.ts beside dashboard/) and renders the cover evidence, the ranked
// board, a per-protocol detail panel and the verdict filter. No network:
// every number on screen comes from the sealed snapshot via the model.
//
// Canonical regime (pre-registration seq 10590 + 3 errata): headline cost
// C = fixed fee + carry x principal; principal is assumed recoverable in
// full and sits OUTSIDE C. Loss of principal, depeg, lockup and
// impermanent loss are not modelled. FDV headline is the lower bound of
// an 80% two-sided jackknife+ interval. Verdicts follow the canonical
// s_pool precedence; rank ranges are a non-stratified bootstrap
// sensitivity, not a coverage guarantee.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) return;
  var app = document.getElementById('app');
  var state = { q: '', verdict: 'all', category: 'all', watchOnly: false,
    tab: 'board', sort: 'rank', dir: 1, selected: D.rows[0].slug };

  // Hash routes make each screenshot a real, reproducible view:
  // #farm = FARM-kondisional board, #detail-<slug> = that protocol's detail.
  var hash = window.location.hash.replace(/^#/, '');
  if (hash === 'farm') state.verdict = 'FARM-kondisional';
  if (hash.indexOf('detail-') === 0) {
    var want = hash.slice(7);
    if (D.rows.some(function (r) { return r.slug === want; })) state.selected = want;
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null) node.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null) continue;
      if (Array.isArray(c)) {
        c.forEach(function (x) {
          if (x != null) node.appendChild(typeof x === 'string' ? document.createTextNode(x) : x);
        });
      } else {
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
    }
    return node;
  }
  function usd(n) {
    if (n == null || !isFinite(n)) return 'n/a';
    var s = n < 0 ? '-$' : '$';
    n = Math.abs(n);
    if (n >= 1e9) return s + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return s + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return s + (n / 1e3).toFixed(1) + 'K';
    return s + Math.round(n);
  }
  function pct(n) { return n == null ? 'n/a' : (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function spct(n) { return n == null ? 'n/a' : n.toFixed(4) + '%'; }
  function age(d) { return d == null ? 'unknown' : d >= 365 ? (d / 365.25).toFixed(1) + 'y' : d + 'd'; }
  function badgeClass(v) { return 'badge ' + v.toLowerCase().replace(/[^a-z]+/g, '-'); }

  function header() {
    var m = D.model, k = D.kpis, a = D.accounting, vc = k.verdictCounts;
    var kpis = [
      [k.watchlistCovered + '/' + D.meta.watchlistSize, 'watchlist covered'],
      [String(k.boardRows), 'board rows ranked (' + k.estimatedRows + ' estimated)'],
      [vc['FARM-kondisional'] + ' FARM-kond/' + vc['WATCH'] + ' WATCH',
        vc['SKIP'] + ' SKIP / ' + vc['MUSTAHIL'] + ' MUSTAHIL / ' +
        vc['SKIP-beralasan'] + ' SKIP-beralasan = 198'],
      ['x' + m.looMedianMiss, 'LOO median miss (' + m.peers + ' live peers)'],
      [m.conformal.coveragePct + '%', 'jackknife+ 80% peer coverage (' +
        m.conformal.coveredPeers + '/' + m.peers + ')'],
      [m.loco.coveragePct + '%', 'leave-one-category-out coverage (' +
        m.loco.coveredPeers + '/' + m.peers + ')'],
    ];
    return el('div', null,
      el('h1', null, 'Break-even ', el('span', { class: 'accent', text: 'Radar' }),
        ' — what share must you win?'),
      el('p', { class: 'sub', text:
        'Pre-token protocols ranked by lower-bound FDV from a log-log fit of market cap on TVL ' +
        'over live peers. Conditional break-even only — IF a token/airdrop happens, s_pool is the ' +
        'share of the airdrop pool that repays farm cost C = fixed fee + carry (headline $5,000 ' +
        'principal, 10% allocation). Principal is assumed recoverable in full and sits OUTSIDE C; ' +
        'loss of principal, depeg, lockup and impermanent loss are not modelled. ' +
        'Snapshot ' + D.meta.asOf + ' (DefiLlama, sealed).' }),
      el('div', { class: 'kpis' }, kpis.map(function (pair) {
        return el('div', { class: 'kpi' }, el('b', { text: pair[0] }), el('span', { text: pair[1] }));
      })),
      el('div', { class: 'strip' },
        el('span', null, '758 accounted: ', el('b', { text: a.board + ' board' })),
        el('span', null, '+ ', el('b', { text: a.setAside + ' pre-token set aside' }),
          ' (wrapped/bridged/versioned/exchange)'),
        el('span', null, '+ ', el('b', { text: a.live + ' live non-CEX' })),
        el('span', null, '+ ', el('b', { text: a.liveCex + ' CEX' })),
        el('span', { class: 'note', text: 'Exports beside this page: ledger-758.csv (all 198 rows machine-recomputable), canonical-gate.txt.' })));
  }

  function evidence() {
    var m = D.model;
    var rows = m.variants.map(function (v) {
      return el('tr', null,
        el('td', { class: 'l', text: v.name }),
        el('td', { text: 'x' + v.looMedianMiss }),
        el('td', { class: 'l', text: v.kept ? 'kept' : 'tested, not kept' }));
    });
    var flips = [1000, 5000, 25000].map(function (t) {
      return '$' + t.toLocaleString('en-US') + ': ' + m.allocationFlips
        .filter(function (f) { return f.ticket === t; })
        .map(function (f) { return f.pair + ' flips ' + f.flips; }).join(', ');
    }).join(' · ');
    var fullFlips = m.cFullFlips.map(function (f) {
      return '$' + f.ticket.toLocaleString('en-US') + ' flips ' + f.flips;
    }).join(' · ');
    return el('div', { class: 'evidence' },
      el('div', { class: 'box' },
        el('h3', { text: 'Model evidence — every term held-out tested' }),
        el('table', null,
          el('tr', null, el('th', { class: 'l', text: 'Term' }),
            el('th', { text: 'LOO median miss' }), el('th', { class: 'l', text: 'Decision' })),
          rows),
        el('p', { class: 'note', text:
          'log(mcap) = ' + m.intercept + ' + ' + m.slope + ' x log(TVL), pure OLS on ' + m.peers +
          ' live peers (funnel 758 → 416 token-recorded → 128 priced → 94 not set aside → 83 after ' +
          'mcap/TVL 0.01-10 truncation; without truncation n=' + m.truncationSensitivity.peersWithoutTruncation +
          ', LOO miss x' + m.truncationSensitivity.looMedianMissWithout + '). Momentum and age worsen LOO miss; ' +
          'chain count improves it slightly but is not kept — the pre-registered size-only model stays.' })),
      el('div', { class: 'box' },
        el('h3', { text: 'Uncertainty, stated plainly' }),
        el('p', { class: 'note', text:
          'FDV headline is the LOWER bound of a jackknife+ leave-one-out interval, nominal 80% ' +
          'two-sided in log space (alpha_j=0.10, n=83: 8th value of the lower set, 76th of the ' +
          'upper set), back-transformed multiplicatively and asymmetrically. The median is a ' +
          'comparator only. Measured coverage on the 83 peers: ' + m.conformal.coveragePct + '%; ' +
          'leave-one-category-out (full refit + recalibration, coverage on the left-out category ' +
          'only) ' + m.loco.coveragePct + '%, LOCO median miss x' + m.loco.medianMiss + '.' }),
        el('p', { class: 'note', text:
          'Rank ranges are P10-P90 over ' + m.bootstrap.validIterations + ' valid NON-stratified ' +
          'bootstrap iterations (mulberry32, seed 20261211, ' + m.bootstrap.singularDiscarded +
          ' singular discarded): sensitivitas bootstrap, bukan jaminan cakupan — duplicates leave ' +
          'an identical copy in train, LOO residuals shrink, intervals lean optimistic. ' +
          'Verdict precedence: no FDV estimate = SKIP-beralasan; s_pool >100% MUSTAHIL; >0.1% SKIP; ' +
          '0.01-0.1% WATCH (not FARM); <=0.01% FARM-kondisional. Allocation flips (denominator ' +
          '198 board / ' + D.kpis.estimatedRows + ' estimated): ' + flips + '. ' +
          'C_penuh flips at 10% allocation: ' + fullFlips + '.' })));
  }

  function filtered() {
    var rows = D.rows.filter(function (r) {
      if (state.verdict !== 'all' && r.verdict !== state.verdict) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.watchOnly && !r.watchlist) return false;
      if (state.q && (r.name + ' ' + r.slug + ' ' + r.category).toLowerCase()
        .indexOf(state.q.toLowerCase()) < 0) return false;
      return true;
    });
    var key = { rank: 'rank', implied: 'implied', tvl: 'tvl', sp: 'sPoolPct' }[state.sort];
    rows.sort(function (a, b) {
      var va = a[key] == null ? Infinity : a[key];
      var vb = b[key] == null ? Infinity : b[key];
      return (va - vb) * state.dir || a.rank - b.rank;
    });
    return rows;
  }

  function controls(rerender) {
    var cats = ['all'].concat(Array.from(new Set(D.rows.map(function (r) { return r.category; }))).sort());
    function btn(label, on, fn) {
      return el('button', { class: on ? 'on' : '', text: label, onclick: fn });
    }
    return el('div', { class: 'controls' },
      btn('Board', state.tab === 'board', function () { state.tab = 'board'; rerender(); }),
      btn('Live tokens set aside', state.tab === 'live', function () { state.tab = 'live'; rerender(); }),
      el('input', { placeholder: 'Search name, slug, category', value: state.q,
        oninput: function (e) { state.q = e.target.value; rerender(true); } }),
      el('select', { onchange: function (e) { state.verdict = e.target.value; rerender(); } },
        ['all', 'FARM-kondisional', 'WATCH', 'SKIP', 'MUSTAHIL', 'SKIP-beralasan'].map(function (v) {
          return el('option', { value: v, selected: state.verdict === v ? 'selected' : null,
            text: v === 'all' ? 'All verdicts' : v });
        })),
      el('select', { onchange: function (e) { state.category = e.target.value; rerender(); } },
        cats.map(function (c) {
          return el('option', { value: c, selected: state.category === c ? 'selected' : null,
            text: c === 'all' ? 'All categories' : c });
        })),
      btn('Watchlist only', state.watchOnly, function () {
        state.watchOnly = !state.watchOnly; rerender();
      }));
  }

  function boardTable(rerender) {
    var rows = filtered();
    function th(label, sort, cls) {
      return el('th', { class: cls || '', text: label + (state.sort === sort ? (state.dir > 0 ? ' ^' : ' v') : ''),
        onclick: function () {
          if (state.sort === sort) state.dir *= -1;
          else { state.sort = sort; state.dir = sort === 'rank' || sort === 'sp' ? 1 : -1; }
          rerender();
        } });
    }
    var head = el('tr', null,
      th('#', 'rank'), th('Protocol', 'rank', 'l'), th('Category', 'rank', 'l'),
      th('TVL', 'tvl'), th('7d', 'rank'), th('Age', 'rank'),
      th('FDV lower', 'implied'),
      th('Rank range', 'rank'), th('s_pool $5k/10%', 'sp'), th('Verdict', 'sp'));
    var body = rows.map(function (r) {
      return el('tr', { class: r.slug === state.selected ? 'selected' : '',
        onclick: function () { state.selected = r.slug; rerender(); } },
        el('td', { text: String(r.rank) }),
        el('td', { class: 'l' }, r.name,
          r.watchlist ? el('span', { class: 'watch', text: '  watchlist' }) : null),
        el('td', { class: 'l', text: r.category }),
        el('td', { text: usd(r.tvl) }),
        el('td', { class: r.change7d >= 0 ? 'pos' : 'neg', text: pct(r.change7d) }),
        el('td', { text: age(r.ageDays) }),
        el('td', { text: usd(r.fdvLo) }),
        el('td', { text: r.rankLo == null ? 'n/a' : r.rankLo + '-' + r.rankHi }),
        el('td', { text: spct(r.sPoolPct) }),
        el('td', null, el('span', { class: badgeClass(r.verdict), text: r.verdict.replace('FARM-kondisional','FARM-kond.') })));
    });
    return el('div', null,
      el('p', { class: 'note', text: 'Showing ' + rows.length + ' of ' + D.rows.length +
        ' board rows. Board rank is by lower-bound FDV; s_pool rank range is the bootstrap ' +
        'sensitivity of the headline s_pool rank. Click a row for detail; click a header to sort.' }),
      el('table', null, head, body));
  }

  function liveTable() {
    var head = el('tr', null,
      el('th', { class: 'l', text: 'Protocol' }), el('th', { class: 'l', text: 'Category' }),
      el('th', { text: 'TVL' }), el('th', { text: 'Market cap' }), el('th', { class: 'l', text: 'Symbol' }));
    var body = D.liveTop.map(function (r) {
      return el('tr', null,
        el('td', { class: 'l', text: r.name }), el('td', { class: 'l', text: r.category }),
        el('td', { text: usd(r.tvl) }), el('td', { text: usd(r.mcap) }),
        el('td', { class: 'l', text: r.symbol || '-' }));
    });
    return el('div', null,
      el('p', { class: 'note', text: 'Largest live-token protocols, set aside from the board: ' +
        'their token already trades. The peer fit learns from protocols like these.' }),
      el('table', null, head, body));
  }

  function detail() {
    var r = D.rows.find(function (x) { return x.slug === state.selected; }) || D.rows[0];
    function pair(k, v) { return [el('dt', { text: k }), el('dd', { text: v })]; }
    var dl = el('dl', null,
      pair('Board rank (FDV lower)', '#' + r.rank),
      pair('s_pool rank sensitivity', r.rankLo == null ? 'n/a (no estimate)' :
        r.rankLo + '-' + r.rankHi + ' (bootstrap, bukan jaminan cakupan)'),
      pair('FDV lower (headline)', usd(r.fdvLo)),
      pair('FDV median (comparator)', usd(r.fdvMedian)),
      pair('FDV upper (jackknife+ 80%)', usd(r.fdvHi)),
      pair('TVL', usd(r.tvl) + '  (' + pct(r.change7d) + ' / 7d)'),
      pair('Age tracked', age(r.ageDays)),
      pair('Chains', r.chains.slice(0, 4).join(', ') + (r.chains.length > 4 ? ' +' + (r.chains.length - 4) : '')),
      pair('First listed chain', r.chains[0] || 'n/a'));
    var scenHead = el('tr', null,
      el('th', { class: 'l', text: 'Principal' }), el('th', { text: 'C' }),
      el('th', { text: 's_pool 5%' }), el('th', { text: 's_pool 10%' }),
      el('th', { text: 's_pool 20%' }), el('th', { text: 'Verdict 10%' }),
      el('th', { text: 'C_penuh' }), el('th', { text: 's_penuh' }));
    var scenBody = r.scenarios.map(function (sc) {
      return el('tr', null,
        el('td', { class: 'l', text: usd(sc.ticket) }),
        el('td', { text: usd(sc.c) }),
        el('td', { text: spct(sc.byAlloc[0].sPoolPct) }),
        el('td', { text: spct(sc.byAlloc[1].sPoolPct) }),
        el('td', { text: spct(sc.byAlloc[2].sPoolPct) }),
        el('td', null, el('span', { class: badgeClass(sc.byAlloc[1].verdict),
          text: sc.byAlloc[1].verdict.replace('FARM-kondisional','FARM-kond.') })),
        el('td', { text: usd(sc.cFull) }),
        el('td', { text: spct(sc.sPoolFullPct) + ' ' + sc.verdictFull.replace('FARM-kondisional','FARM-kond.') }));
    });
    return el('aside', { class: 'detail' },
      el('h2', { text: r.name }),
      el('div', { class: 'meta', text: r.category + ' - ' + r.slug +
        (r.watchlist ? ' - watchlist' : '') }),
      el('span', { class: badgeClass(r.verdict), text: r.verdict + ' (headline $5,000 / 10%)' }),
      el('div', { class: 'note', text: 'Readiness ' + r.readiness + '/100 (age, momentum, watchlist; not in value)' }),
      el('div', { class: 'bar' }, el('i', { style: 'width:' + r.readiness + '%' })),
      dl,
      el('h3', { text: 'Break-even scenarios — principal recoverable, outside C' }),
      el('p', { class: 'note', text:
        'C = fixed fee $25 + carry (5% APR, 12 weeks), same fee/carry coefficients at every ticket. ' +
        'Principal is assumed recoverable in full and is NOT in C; loss of principal, depeg, ' +
        'lockup and impermanent loss are not modelled. C_penuh (dollars) = principal + fee + ' +
        'carry; s_pool_penuh (percent) is derived from C_penuh at 10% allocation.' }),
      el('table', { class: 'scen' }, scenHead, scenBody),
      el('h3', { text: 'Farm plan — headline $5,000 on ' + (r.chains[0] || 'its home chain') }),
      el('ol', null, r.steps.map(function (s) { return el('li', { text: s }); })));
  }

  function render(keepFocus) {
    var active = keepFocus && document.activeElement;
    var selStart = active && active.selectionStart;
    app.textContent = '';
    app.appendChild(header());
    app.appendChild(evidence());
    app.appendChild(controls(render));
    if (state.tab === 'live') {
      app.appendChild(liveTable());
    } else {
      app.appendChild(el('div', { class: 'layout' }, boardTable(render), detail()));
    }
    app.appendChild(el('footer', { text:
      'Break-even Radar: break-even IF a token/airdrop happens — not an expected value, not a ' +
      'launch probability, not an unconditional farm recommendation. Eligibility probability is ' +
      'not modelled. A protocol records no token in the sealed snapshot; that is not proof it has none.' }));
    app.setAttribute('aria-busy', 'false');
    if (keepFocus) {
      var input = app.querySelector('input');
      if (input) { input.focus(); input.setSelectionRange(selStart, selStart); }
    }
  }
  render(false);
})();
