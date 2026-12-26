// Renders build/icon.svg to PNGs and a multi-size build/icon.ico (PNG-compressed entries).
// Run with Electron: node_modules/electron/dist/electron.exe tools/build-icon.js [previewDir]
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'build');
const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html,<body></body>');
  const svg = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8');
  const pngs = await win.webContents.executeJavaScript(`(async () => {
    const img = new Image();
    img.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(svg).toString('base64'))};
    await img.decode();
    const out = {};
    for (const size of ${JSON.stringify([...SIZES, 512])}) {
      // downscale in halving steps for clean small sizes
      let src = document.createElement('canvas'); src.width = src.height = 1024;
      src.getContext('2d').drawImage(img, 0, 0, 1024, 1024);
      while (src.width / 2 >= size) {
        const c = document.createElement('canvas'); c.width = c.height = src.width / 2;
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); src = c;
      }
      const c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, size, size);
      out[size] = c.toDataURL('image/png').split(',')[1];
    }
    return out;
  })()`);
  const buf = s => Buffer.from(pngs[s], 'base64');
  fs.writeFileSync(path.join(root, 'icon.png'), buf(512));
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(SIZES.length, 4);
  let offset = 6 + 16 * SIZES.length; const dir = [], data = [];
  for (const s of SIZES) {
    const b = buf(s), e = Buffer.alloc(16);
    e.writeUInt8(s >= 256 ? 0 : s, 0); e.writeUInt8(s >= 256 ? 0 : s, 1); e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(b.length, 8); e.writeUInt32LE(offset, 12); offset += b.length; dir.push(e); data.push(b);
  }
  fs.writeFileSync(path.join(root, 'icon.ico'), Buffer.concat([head, ...dir, ...data]));
  const preview = process.argv.find((a, i) => i > 1 && !a.endsWith('.js'));
  if (preview) for (const s of [16, 24, 32, 48, 256]) fs.writeFileSync(path.join(preview, `icon-${s}.png`), buf(s));
  console.log('icon.ico', SIZES.join(','));
  app.exit(0);
});
