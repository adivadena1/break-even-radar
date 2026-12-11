// Break-even Radar dashboard. Reads window.RADAR (data.js, written by
// main.ts beside dashboard/) and renders the cover evidence, the ranked
// board, a per-protocol detail panel and the farm filter. No network:
// every number on screen comes from the sealed snapshot via the model.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) return;
  var app = document.getElementById('app');
  var state = { q: '', verdict: 'all', category: 'all', watchOnly: false,
    tab: 'board', sort: 'rank', dir: 1, selected: D.rows[0].slug };

  // Hash routes make each screenshot a real, reproducible view:
  // #farm = farm-filtered board, #detail-<slug> = that protocol's detail.
  var hash = window.location.hash.replace(/^#/, '');
  if (hash === 'farm') state.verdict = 'FARM';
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
  function age(d) { return d == null ? 'unknown' : d >= 365 ? (d / 365.25).toFixed(1) + 'y' : d + 'd'; }

  function header() {
    var m = D.model, k = D.kpis, a = D.accounting;
    var kpis = [
      [k.watchlistCovered + '/' + D.meta.watchlistSize, 'watchlist covered'],
      [String(k.boardRows), 'board rows ranked'],
      ['x' + m.looMedianMiss, 'LOO median miss (' + m.peers + ' live peers)'],
      ['x' + m.locoMedianMiss, 'leave-one-category-out miss'],
      [m.conformalCoverage + '%', 'conformal 50% interval coverage'],
      [k.farmCount + ' FARM / ' + k.skipCount + ' SKIP', 'honest farm verdicts'],
    ];
    return el('div', null,
      el('h1', null, 'Break-even ', el('span', { class: 'accent', text: 'Radar' }),
        ' — what share must you win?'),
      el('p', { class: 'sub', text:
        'Pre-token protocols ranked by implied value from a log-log fit of market cap on TVL ' +
        'over live peers. No launch-probability multiplier: the farm verdict is a break-even ' +
        'share — the airdrop pool, as % of implied value, that repays a $5,000 farm after ' +
        'fees, 5% carry and priced time. Snapshot ' + D.meta.asOf + ' (DefiLlama, sealed).' }),
      el('div', { class: 'kpis' }, kpis.map(function (pair) {
        return el('div', { class: 'kpi' }, el('b', { text: pair[0] }), el('span', { text: pair[1] }));
      })),
      el('div', { class: 'strip' },
        el('span', null, '758 accounted: ', el('b', { text: a.board + ' board' })),
        el('span', null, '+ ', el('b', { text: a.setAside + ' pre-token set aside' }),
          ' (wrapped/bridged/versioned/exchange)'),
        el('span', null, '+ ', el('b', { text: a.live + ' live non-CEX' })),
        el('span', null, '+ ', el('b', { text: a.liveCex + ' CEX' })),
        el('span', { class: 'note', text: 'Full ledger: ledger-758.csv beside this page.' })));
  }

  function evidence() {
    var m = D.model;
    var rows = m.variants.map(function (v) {
      return el('tr', null,
        el('td', { class: 'l', text: v.name }),
        el('td', { text: 'x' + v.looMedianMiss }),
        el('td', { class: 'l', text: v.kept ? 'kept' : 'not kept (gain within noise)' }));
    });
    return el('div', { class: 'evidence' },
      el('div', { class: 'box' },
        el('h3', { text: 'Model evidence — every term held-out tested' }),
        el('table', null,
          el('tr', null, el('th', { class: 'l', text: 'Term' }),
            el('th', { text: 'LOO median miss' }), el('th', { class: 'l', text: 'Decision' })),
          rows),
        el('p', { class: 'note', text:
          'log(mcap) = ' + m.intercept + ' + ' + m.slope + ' x log(TVL), fit on ' + m.peers +
          ' live peers (non-wrapped categories, mcap/TVL 0.01-10). Momentum, age and chain ' +
          'count were each added and not kept: gains of at most x0.01 are within noise, ' +
          'so the parsimonious size-only model stays.' })),
      el('div', { class: 'box' },
        el('h3', { text: 'Uncertainty, stated plainly' }),
        el('p', { class: 'note', text:
          'Each implied value carries a conformal 50% interval (x/' + m.conformalFactor +
          ' to x' + m.conformalFactor + ') built from leave-one-out residuals; measured ' +
          'coverage on those residuals is ' + m.conformalCoverage + '%. Rank ranges are ' +
          'P10-P90 over ' + m.bootstrapRefits + ' bootstrap refits of the peer set. ' +
          'Readiness (age, momentum, watchlist) is shown separately and never ' +
          'multiplied into value.' }),
        el('p', { class: 'note', text:
          'Farm scenario: $5,000 deposit, pool = 2% of implied value, competing farm ' +
          'capital = 25% of TVL, 12 weeks, 5% carry, 3.5h priced at $15/h. ' +
          'FARM needs net >= $75; MARGINAL net >= $25; everything else is SKIP.' })));
  }

  function filtered() {
    var rows = D.rows.filter(function (r) {
      if (state.verdict !== 'all' && r.farm.verdict !== state.verdict) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.watchOnly && !r.watchlist) return false;
      if (state.q && (r.name + ' ' + r.slug + ' ' + r.category).toLowerCase()
        .indexOf(state.q.toLowerCase()) < 0) return false;
      return true;
    });
    var key = { rank: 'rank', implied: 'implied', tvl: 'tvl',
      net: null, be: null }[state.sort];
    rows.sort(function (a, b) {
      var va = key ? a[key] : state.sort === 'net' ? a.farm.netUsd : a.farm.breakEvenPoolPct;
      var vb = key ? b[key] : state.sort === 'net' ? b.farm.netUsd : b.farm.breakEvenPoolPct;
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
        ['all', 'FARM', 'MARGINAL', 'SKIP'].map(function (v) {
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
          else { state.sort = sort; state.dir = sort === 'rank' || sort === 'be' ? 1 : -1; }
          rerender();
        } });
    }
    var head = el('tr', null,
      th('#', 'rank'), th('Protocol', 'rank', 'l'), th('Category', 'rank', 'l'),
      th('TVL', 'tvl'), th('7d', 'rank'), th('Age', 'rank'),
      th('Implied value', 'implied'), th('Rank range', 'rank'),
      th('Break-even pool', 'be'), th('Net', 'net'), th('Verdict', 'net'));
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
        el('td', { text: usd(r.implied) }),
        el('td', { text: r.rankLo + '-' + r.rankHi }),
        el('td', { text: r.farm.breakEvenPoolPct + '%' }),
        el('td', { class: r.farm.netUsd >= 0 ? 'pos' : 'neg', text: usd(r.farm.netUsd) }),
        el('td', null, el('span', {
          class: 'badge ' + r.farm.verdict.toLowerCase(), text: r.farm.verdict })));
    });
    return el('div', null,
      el('p', { class: 'note', text: 'Showing ' + rows.length + ' of ' + D.rows.length +
        ' board rows. Click a row for its detail and farm plan; click a header to sort.' }),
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
    var f = r.farm;
    function pair(k, v) { return [el('dt', { text: k }), el('dd', { text: v })]; }
    var dl = el('dl', null,
      pair('Rank', '#' + r.rank + '  (bootstrap ' + r.rankLo + '-' + r.rankHi + ')'),
      pair('Implied value', usd(r.implied)),
      pair('Conformal 50% interval', usd(r.impliedLo) + ' - ' + usd(r.impliedHi)),
      pair('TVL', usd(r.tvl) + '  (' + pct(r.change7d) + ' / 7d)'),
      pair('Age tracked', age(r.ageDays)),
      pair('Chains', r.chains.slice(0, 4).join(', ') + (r.chains.length > 4 ? ' +' + (r.chains.length - 4) : '')),
      pair('Break-even pool', f.breakEvenPoolPct + '% of implied'),
      pair('Expected reward', usd(f.expectedUsd)),
      pair('All-in cost', usd(f.costUsd) + ' (fees ' + usd(f.feeUsd) + ', carry ' +
        usd(f.carryUsd) + ', time ' + usd(f.timeUsd) + ')'),
      pair('Net / net per hour', usd(f.netUsd) + ' / ' + usd(f.netPerHour)));
    return el('aside', { class: 'detail' },
      el('h2', { text: r.name }),
      el('div', { class: 'meta', text: r.category + ' - ' + r.slug +
        (r.watchlist ? ' - watchlist' : '') }),
      el('span', { class: 'badge ' + f.verdict.toLowerCase(), text: f.verdict }),
      el('div', { class: 'note', text: 'Readiness ' + r.readiness + '/100 (age, momentum, watchlist; not in value)' }),
      el('div', { class: 'bar' }, el('i', { style: 'width:' + r.readiness + '%' })),
      dl,
      el('h3', { text: 'Farm plan — $5,000 on ' + f.chain }),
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
      'Break-even Radar: implied value is this entry\'s claim from the sealed DefiLlama ' +
      'snapshot, not a prediction that a token will launch. A protocol records no token ' +
      'in the snapshot; that is not proof it has none.' }));
    app.setAttribute('aria-busy', 'false');
    if (keepFocus) {
      var input = app.querySelector('input');
      if (input) { input.focus(); input.setSelectionRange(selStart, selStart); }
    }
  }
  render(false);
})();
