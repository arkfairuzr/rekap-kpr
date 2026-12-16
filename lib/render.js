const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const L = require('../docs/logic.js');

const img = f => 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'docs', 'assets', f)).toString('base64');
L.setAssets({ dan: img('danantara.png'), bri: img('bri_kpr.png') });

const BROWSERS = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].filter(Boolean);
const browserPath = () => BROWSERS.find(p => fs.existsSync(p));
const launch = () => puppeteer.launch({ executablePath: browserPath(), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const doc = body => `<!doctype html><meta charset="utf-8"><style>${L.CSS}</style>${body}`;

async function shot(html, file) {
  const b = await launch();
  try {
    const p = await b.newPage();
    await p.setViewport({ width: 1000, height: 800, deviceScaleFactor: 2 });
    await p.setContent(doc(html), { waitUntil: 'networkidle0' });
    await p.evaluate(() => document.fonts.ready);
    await (await p.$('.wrap')).screenshot({ path: file });
  } finally { await b.close(); }
}

// Satu halaman per bagian, tinggi halaman mengikuti isi (seperti PDF lama).
async function pdf(sections, file) {
  const b = await launch();
  try {
    const p = await b.newPage();
    await p.setContent(doc(sections.map((x, i) => `<div class="sec" id="s${i}">${x}</div>`).join('')), { waitUntil: 'networkidle0' });
    await p.evaluate(() => document.fonts.ready);
    const hs = await p.evaluate(() => [...document.querySelectorAll('.sec')].map(e => Math.ceil(e.getBoundingClientRect().height)));
    await p.addStyleTag({ content: hs.map((h, i) => `@page p${i}{size:1000px ${h}px;margin:0}#s${i}{page:p${i};${i < hs.length - 1 ? 'break-after:page;' : ''}}`).join('') });
    await p.pdf({ path: file, printBackground: true, preferCSSPageSize: true });
  } finally { await b.close(); }
}
module.exports = { shot, pdf, browserPath };
