import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cache = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'cleantake');
const latest = join(cache, 'version.json');
const day = 86_400_000;
const version = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;

function due(file) {
  const time = statSync(file, { throwIfNoEntry: false })?.mtimeMs;
  return !time || Date.now() - time >= day || time > Date.now();
}

async function refresh() {
  const response = await fetch('https://cleantake.dev/version.json', {
    redirect: 'error', signal: AbortSignal.timeout(2500), credentials: 'omit',
  });
  if (!response.ok) return;
  const release = await response.json();
  if (typeof release.version !== 'string' || !version.test(release.version)) return;
  const temp = `${latest}.${process.pid}`;
  writeFileSync(temp, JSON.stringify({ version: release.version, title: release.title }), { flag: 'wx' });
  renameSync(temp, latest);
}

function notify() {
  mkdirSync(cache, { recursive: true, mode: 0o700 });
  const checked = join(cache, 'checked');
  if (due(checked)) {
    writeFileSync(checked, '');
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'refresh'], { detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
  }
  if (due(latest)) return;
  const release = JSON.parse(readFileSync(latest, 'utf8'));
  const current = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url), 'utf8')).version;
  if (!version.test(release.version) || !version.test(current) || release.version.localeCompare(current, 'en', { numeric: true }) <= 0) return;
  const client = process.argv[2] === 'pi' ? 'pi' : process.env.PLUGIN_ROOT ? 'codex' : 'claude';
  const marker = join(cache, `${client}-notified`);
  if (!due(marker) && readFileSync(marker, 'utf8') === release.version) return;
  const command = { claude: '/cleantake:cleantake update', codex: '$cleantake:cleantake update', pi: '/cleantake-update' }[client];
  const title = typeof release.title === 'string' && /^[\p{L}\p{N} ,.'’–-]{1,100}$/u.test(release.title) ? ` · ${release.title}` : '';
  const systemMessage = `CleanTake ${current} → ${release.version}${title}\nUpdate: ${command}\nhttps://cleantake.dev/changelog#v${release.version}`;
  writeFileSync(marker, release.version);
  console.log(client === 'pi' ? systemMessage : JSON.stringify({ systemMessage }));
}

if (process.env.CLEANTAKE_NO_UPDATE_CHECK !== '1' && process.env.PI_OFFLINE !== '1') {
  try {
    if (process.argv[2] === 'refresh') await refresh();
    else notify();
  } catch {}
}
