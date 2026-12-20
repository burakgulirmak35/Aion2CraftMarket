'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

// Source code is private; installers are published in a separate public repo so auto-update keeps working.
const repo = 'burakgulirmak35/Aion2CraftMarket-Releases';
const endpoint = 'https://api.github.com/repos/' + repo + '/releases/latest';
const headers = { 'User-Agent': 'Aion2CraftMarket', Accept: 'application/vnd.github+json' };

function versionParts(tag) {
  if (!/^v?(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/.test(tag)) return null;
  return tag.replace(/^v/, '').split('.').map(Number);
}

function selectUpdate(release, current) {
  if (!release || release.draft || release.prerelease) return null;
  const next = versionParts(release.tag_name), installed = versionParts(current);
  if (!next || !installed) return null;
  const i = next.findIndex((n, j) => n !== installed[j]);
  if (i < 0 || next[i] < installed[i]) return null;
  const version = next.join('.');
  const name = 'Aion2CraftMarket-Setup-' + version + '-x64.exe';
  const asset = release.assets?.find(a => a.name === name);
  const url = 'https://github.com/' + repo + '/releases/download/' + release.tag_name + '/' + name;
  if (!asset || asset.state !== 'uploaded' || asset.browser_download_url !== url ||
      !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > 512 * 1024 * 1024 ||
      !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) throw Error('Invalid update asset');
  return { version, name, url, size: asset.size, digest: asset.digest };
}

async function latest(current, request = fetch) {
  const response = await request(endpoint, { headers, redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (response.status === 404) return null;
  if (!response.ok) throw Error('GitHub ' + response.status);
  return selectUpdate(await response.json(), current);
}

async function download(asset, dir, progress, request = fetch) {
  const file = path.join(dir, asset.name);
  const res = await request(asset.url, { signal: AbortSignal.timeout(600000) });
  if (!res.ok || !res.body) throw Error('Download failed');
  let bytes = 0, last = -1;
  const hash = createHash('sha256');
  await pipeline(res.body, async function* (chunks) {
    for await (const chunk of chunks) {
      bytes += chunk.length;
      if (bytes > asset.size) throw Error('Oversized download');
      hash.update(chunk);
      const percent = Math.floor(bytes * 100 / asset.size);
      if (percent !== last) progress(last = percent);
      yield chunk;
    }
  }, fs.createWriteStream(file, { flags: 'wx' }));
  if (bytes !== asset.size || 'sha256:' + hash.digest('hex') !== asset.digest)
    throw Error('Update verification failed');
  return file;
}

async function checkForUpdate(app, win) {
  if (!app.isPackaged || process.platform !== 'win32' || process.arch !== 'x64') return;
  const installed = path.join(process.env.LOCALAPPDATA, 'Programs', 'Aion2 Craft Market');
  if (path.dirname(process.execPath).toLowerCase() !== installed.toLowerCase()) return;
  const send = (phase, version, percent) => {
    if (!win.isDestroyed()) win.webContents.send('update:progress', { phase, version, percent });
  };
  // Remove the previous installer on the next launch, once NSIS has exited.
  const cache = path.join(app.getPath('userData'), 'update-cache');
  await fs.promises.mkdir(cache, { recursive: true });
  for (const name of await fs.promises.readdir(cache)) {
    if (/^Aion2-update-[a-zA-Z0-9]{6}$/.test(name))
      await fs.promises.rm(path.join(cache, name), { recursive: true, force: true }).catch(() => {});
  }
  const asset = await latest(app.getVersion());
  if (!asset || win.isDestroyed()) return;
  send('download', asset.version, 0);
  let dir;
  try {
    dir = await fs.promises.mkdtemp(path.join(cache, 'Aion2-update-'));
    const file = await download(asset, dir, n => send('download', asset.version, n));
    if (win.isDestroyed()) throw Error('Closed');
    send('install', asset.version, 100);
    const child = spawn(file, ['/S', '/UPDATE=' + process.pid], {
      detached: true, stdio: 'ignore', windowsHide: true, cwd: dir
    });
    await once(child, 'spawn');
    child.unref();
    app.quit();
  } catch (error) {
    send('error', asset.version);
    if (dir) await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

module.exports = { selectUpdate, latest, download, checkForUpdate };
