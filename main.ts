// Kancil Cup — hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ into the output
// directory and writes output/dossier.json, the summary the judge reads,
// using the kit's vendored library. Outside the grader, MAKEFUN_OUTPUT_DIR
// stands in for /output and MAKEFUN_BOT_DIR stands in for the repository:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The grader runs this program twice; both runs must write byte-identical
// output. Files are copied byte by byte by hand: no rmSync, no cpSync.

import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = process.env.MAKEFUN_BOT_DIR ?? fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest
// refuse an entry the scorer would refuse.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

interface CopyStats {
  files: number;
  bytes: number;
}

// Copies one directory tree by hand, file by file, byte by byte, in sorted
// order so two runs write byte-identical output.
function copyTree(source: string, target: string, stats: CopyStats): void {
  mkdirSync(target, { recursive: true });
  const entries = readdirSync(source, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const from = join(source, entry.name);
    const to = join(target, entry.name);
    const info = lstatSync(from);
    if (info.isDirectory()) {
      copyTree(from, to, stats);
    } else if (info.isFile()) {
      writeFileSync(to, readFileSync(from));
      stats.files += 1;
      stats.bytes += info.size;
    } else {
      throw new Error(`refusing to copy ${from}: not a plain file or directory`);
    }
  }
}

function gameStats(out: string): { files: number; bytes: number } {
  const stats: CopyStats = { files: 0, bytes: 0 };
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) {
        stats.files += 1;
        stats.bytes += lstatSync(path).size;
      }
    }
  };
  walk(join(out, 'game'));
  return stats;
}

function main(): number {
  mkdirSync(outDir, { recursive: true });
  const copied: CopyStats = { files: 0, bytes: 0 };
  const gameSource = join(repoRoot, 'game');
  if (!existsSync(gameSource)) {
    console.error('main.ts: game/ is missing beside main.ts');
    return 1;
  }
  copyTree(gameSource, join(outDir, 'game'), copied);
  const shotsSource = join(repoRoot, 'screenshots');
  if (existsSync(shotsSource)) {
    copyTree(shotsSource, join(outDir, 'screenshots'), copied);
  } else {
    mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  }
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outDir, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: no dossier.json written: ${err.message}`);
      if (err.limit) console.error(`main.ts: cap refused: ${err.limit}`);
      return 1;
    }
    throw err;
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  const game = gameStats(outDir);
  console.log(
    `main.ts: handed in ${copied.files} files (${copied.bytes} bytes); ` +
      `game/ holds ${game.files} files (${game.bytes} bytes); ` +
      `dossier.json is ${dossier.length} bytes.`,
  );
  return 0;
}

process.exitCode = main();
