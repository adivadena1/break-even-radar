// Break-even Radar entrypoint (Node 22+, standard library only).
// Reads the sealed snapshot, writes board.json + data.js + ledger-758.csv,
// copies dashboard/ and screenshots/, and writes dossier.json last so the
// dossier always embeds the final screenshots.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, ledgerCsv, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`break-even radar: no snapshot at ${inputFile}\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`break-even radar: board refused by own gate check: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));
writeFileSync(join(out, 'ledger-758.csv'), ledgerCsv(snapshot, board));

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const dash = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3 || shots.length > 4) {
  process.stderr.write(`break-even radar: screenshots/ holds ${shots.length}, need 3 or 4\n`);
  process.exit(1);
}

// Dossier last: it embeds the final screenshots byte for byte.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 524288 },
    dashboard: { max_files: 400, max_bytes: 4194304 },
  }),
);

process.stdout.write(
  `break-even radar: ${snapshot.protocols.length} protocols, watchlist ${radar.kpis.watchlistCovered}/${snapshot.watchlist.length}, ` +
    `${board.length} board rows (${radar.kpis.farmCount} FARM, ${radar.kpis.marginalCount} MARGINAL, ${radar.kpis.skipCount} SKIP), ` +
    `peers ${radar.model.peers}, LOO median miss x${radar.model.looMedianMiss}\n` +
    `wrote board.json, data.js, ledger-758.csv, dashboard (${dash.length} files), screenshots (${shots.length}), dossier.json to ${out}\n`,
);
