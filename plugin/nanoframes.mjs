import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const plugin = fileURLToPath(new URL('.', import.meta.url));
export const revision = readFileSync(join(plugin, 'nanoframes.lock'), 'utf8').trim();
if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('Expected a full Git commit in plugin/nanoframes.lock.');
const cache = resolve(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'cleantake', 'nanoframes');
const archive = join(plugin, `nanoframes-${revision}.tar.gz`);
export const nanoframes = join(cache, revision);

function fetchArchive(folder, output) {
  const git = (...args) => execFileSync('git', args, { cwd: folder, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
  git('init', '--quiet', '--bare');
  git('fetch', '--quiet', '--no-tags', '--depth=1', 'https://github.com/jcllobet/nanoframes.git', revision);
  if (git('rev-parse', 'FETCH_HEAD').trim() !== revision) throw new Error('Nanoframes did not match the pinned commit.');
  git('archive', '--format=tar.gz', `--output=${output}`, revision);
}

/** Install the exact Git tree and its locked browser dependencies once. Only publish a complete installation. */
export function installNanoframes() {
  if (existsSync(nanoframes)) return nanoframes;
  mkdirSync(cache, { recursive: true });
  const temp = mkdtempSync(join(cache, 'install-'));
  try {
    const source = join(temp, 'source');
    mkdirSync(source);
    const bundle = join(source, '.source.tar.gz');
    if (existsSync(archive)) copyFileSync(archive, bundle);
    else fetchArchive(temp, bundle);
    execFileSync('tar', ['-xzf', bundle, '-C', source]);
    const manifest = join(source, 'package.json');
    if (!existsSync(manifest)) writeFileSync(manifest, JSON.stringify({ name: 'nanoframes', private: true, type: 'module' }));
    execFileSync('npm', ['ci', '--ignore-scripts', '--omit=dev', '--no-fund', '--no-audit'], {
      cwd: join(source, 'browser'), stdio: ['ignore', 'ignore', 'inherit'],
    });
    try { renameSync(source, nanoframes); }
    catch (error) {
      if (!['EEXIST', 'ENOTEMPTY'].includes(error.code) || !existsSync(nanoframes)) throw error;
    }
    return nanoframes;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function dependencyArchive() {
  installNanoframes();
  return join(nanoframes, '.source.tar.gz');
}

if (import.meta.main) {
  installNanoframes();
  console.log(nanoframes);
}
