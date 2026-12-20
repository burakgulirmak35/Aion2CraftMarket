'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { selectUpdate, latest, download } = require('../updater');
const name = 'Aion2CraftMarket-Setup-0.10.0-x64.exe';
const data = Buffer.from('fixture');
const asset = {
  name, state: 'uploaded', size: data.length,
  digest: 'sha256:' + createHash('sha256').update(data).digest('hex'),
  browser_download_url: 'https://github.com/burakgulirmak35/Aion2CraftMarket-Releases/releases/download/v0.10.0/' + name
};
const release = { tag_name: 'v0.10.0', assets: [asset] };

async function run() {
  const current = '0.9.8';
  assert.equal(selectUpdate(release, '0.10.0'), null);
  assert.equal(selectUpdate(release, '1.0.0'), null);
  for (const change of [{prerelease:true}, {draft:true}, {tag_name:'1.0.0-beta'}])
    assert.equal(selectUpdate({...release, ...change}, current), null);
  for (const change of [{digest:null}, {size:0}, {name:'other.exe'}, {browser_download_url:'https://example.com/file'}])
    assert.throws(() => selectUpdate({...release, assets:[{...asset, ...change}]}, current));
  assert.equal(await latest(current, async () => new Response(null,{status:404})), null);
  const update = await latest(current, async () => Response.json(release));
  assert.equal(update.version, '0.10.0');
  for (const body of [data, Buffer.from('invalid'), data.subarray(1), Buffer.concat([data,data])]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aion-update-test-'));
    try {
      const progress = [];
      const task = download(update, dir, n => progress.push(n), async () => new Response(body));
      if (body === data) {
        assert.deepEqual(fs.readFileSync(await task), data);
        assert.equal(progress.at(-1), 100);
      } else await assert.rejects(task, /verification|Oversized/);
    } finally { fs.rmSync(dir, {recursive:true, force:true}); }
  }
  console.log('Update checks passed');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
