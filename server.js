const express = require('express');
const fs = require('fs');
const path = require('path');
const core = require('./lib/core');
const L = require('./docs/logic.js');
const R = require('./lib/render');
const { BULAN, rp, dkey } = require('./lib/util');

const crypto = require('crypto');
const OUT = process.env.OUT_DIR || path.join(__dirname, 'out');
// Seed data awal ke DATA_DIR bila kosong
if (core.DATA !== core.SEED) { fs.mkdirSync(core.DATA, { recursive: true }); if (!fs.readdirSync(core.DATA).length) fs.cpSync(core.SEED, core.DATA, { recursive: true }); }
const PASS = process.env.APP_PASSWORD;
const SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update('s:' + (PASS || '')).digest('hex');
const sign = v => v + '.' + crypto.createHmac('sha256', SECRET).update(v).digest('hex');
const valid = t => { if (!t) return false; const [v, h] = t.split('.'); return h && sign(v) === t && Number(v) > Date.now(); };
const cookie = req => (req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith('sid='))?.slice(4);
const eq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const LOGIN = '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Masuk</title><body style="font:15px Segoe UI,Arial;background:#f3f6fa;display:grid;place-items:center;height:100vh;margin:0"><form method=post action=/login style="background:#fff;padding:28px;border-radius:10px;border:1px solid #e3e8ee;display:grid;gap:12px;width:300px"><h2 style="margin:0;color:#003f87">Rekap KPR RO Medan</h2><input type=password name=password placeholder=Password autofocus style="padding:9px;border:1px solid #c5d0dc;border-radius:6px"><button style="background:#003f87;color:#fff;border:0;padding:10px;border-radius:6px">Masuk</button>%ERR%</form>';
const app = express();
app.set('trust proxy', 1);
app.post('/login', express.urlencoded({ extended: false }), (req, res) => {
  if (PASS && eq(String(req.body.password || ''), PASS)) {
    res.setHeader('Set-Cookie', `sid=${sign(String(Date.now() + 7 * 864e5))}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${req.secure ? '; Secure' : ''}`);
    return res.redirect('/');
  }
  setTimeout(() => res.status(401).send(LOGIN.replace('%ERR%', '<span style=color:#c0392b>Password salah</span>')), 500);
});
app.post('/logout', (req, res) => { res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0'); res.redirect('/'); });
app.use((req, res, next) => {
  if (!PASS || valid(cookie(req))) return next();
  if (req.path.startsWith('/api')) return res.status(401).json({ error: 'Belum login' });
  res.status(401).send(LOGIN.replace('%ERR%', ''));
});
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/out', express.static(OUT));
const wrap = f => (req, res) => f(req, res).catch(e => res.status(400).json({ error: e.message }));
const ym = k => k.split('-').map(Number);

app.get('/api/state', wrap(async (req, res) => {
  const [y, m] = ym(req.query.bulan || dkey(new Date()).slice(0, 7));
  const rows = await core.readDB(y, m), roster = core.getRoster(), cfg = core.getConfig();
  const s = L.summarize(rows, roster);
  res.json({ y, m, rows, roster, cfg, jenis: L.JENIS, ringkas: { os: s.os, deb: s.deb, pct: s.pct, kuadran: s.kuadran, target: s.target, harian: s.harian, jumlahRM: s.jumlahRM }, browser: !!R.browserPath() });
}));

app.post('/api/parse', wrap(async (req, res) => res.json(L.parseText(req.body.text || '', core.getRoster()))));

app.post('/api/entries', wrap(async (req, res) => {
  const { tanggal, items } = req.body;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !items?.length) throw new Error('Tanggal/entri tidak valid');
  await core.addEntries(tanggal, items);
  const [y, m] = ym(tanggal);
  const s = L.summarize(await core.readDB(y, m), core.getRoster(), tanggal);
  const hari = s.harian[tanggal] || { deb: 0, os: 0 };
  res.json({ pesan: `Tercatat ${items.length} baris. Total ${tanggal}: ${hari.deb} Deb, ${rp(hari.os)}. Kumulatif ${BULAN[m - 1]}: ${s.deb} Deb, ${rp(s.os)} (${s.pct.toFixed(2).replace('.', ',')}% dari target).` });
}));

app.delete('/api/entries/:bulan/:id', wrap(async (req, res) => {
  const [y, m] = ym(req.params.bulan); await core.deleteEntry(y, m, Number(req.params.id)); res.json({ ok: true });
}));

app.put('/api/roster', wrap(async (req, res) => {
  core.saveRoster(req.body.roster); if (req.body.targetTotal) core.saveConfig({ ...core.getConfig(), targetTotal: Number(req.body.targetTotal) });
  res.json({ ok: true });
}));

app.post('/api/rekap', wrap(async (req, res) => {
  const { tanggal } = req.body; const [y, m] = ym(tanggal);
  const roster = core.getRoster(), cfg = core.getConfig();
  const all = await core.allRows(y, m);
  const s = L.summarize(all.filter(r => r.y === y && r.m === m), roster, tanggal);
  const base = L.baseline(all, roster, y, m);
  const t = L.tglPendek(tanggal), bln = BULAN[m - 1];
  const dir = path.join(OUT, tanggal); fs.mkdirSync(dir, { recursive: true });
  const files = [`Disb_KPR_posisi_${t.replace(bln, '_' + bln)}_${y}.pdf`, `Rekap_All_Kantor_Cabang_${t}.png`, `Produktivitas_RM_KPR_All_BO_Medan_${t}.png`, `Database_${bln}_${y}.xlsx`];
  await R.pdf(L.html.sections(s, tanggal, base), path.join(dir, files[0]));
  await R.shot(L.html.kanca(s, tanggal), path.join(dir, files[1]));
  await R.shot(L.html.produktif(s, tanggal), path.join(dir, files[2]));
  fs.copyFileSync(core.dbPath(y, m), path.join(dir, files[3]));
  const warn = [];
  if (Math.abs(s.target - cfg.targetTotal) > 0.005) warn.push(`Total target roster ${rp(s.target)} ≠ ${rp(cfg.targetTotal)}. Cek tab Roster.`);
  if (!base) warn.push('Database bulan sebelumnya tidak ada, perbandingan kuadran dilewati.');
  res.json({ files: files.map(f => `/out/${tanggal}/${f}`), caption1: L.caption1(s, tanggal, new Date()), caption2: L.caption2(s, tanggal, base), warn });
}));

app.post('/api/belum-real', wrap(async (req, res) => {
  const { tanggal } = req.body; const [y, m] = ym(tanggal);
  const s = L.summarize(await core.readDB(y, m), core.getRoster(), tanggal);
  const dir = path.join(OUT, tanggal); fs.mkdirSync(dir, { recursive: true });
  const f = `RM_Belum_Real_${L.tglPendek(tanggal)}.png`; await R.shot(L.html.belum(s, tanggal), path.join(dir, f));
  res.json({ file: `/out/${tanggal}/${f}` });
}));

app.get('/api/db/:bulan', (req, res) => { const [y, m] = ym(req.params.bulan); res.download(core.dbPath(y, m)); });
app.post('/api/db/import', express.raw({ type: '*/*', limit: '20mb' }), wrap(async (req, res) => {
  const name = path.basename(String(req.query.name || ''));
  if (!/^Database_[A-Za-z]+_\d{4}\.xlsx$/.test(name)) throw new Error('Nama file harus Database_<Bulan>_<Tahun>.xlsx');
  fs.writeFileSync(path.join(core.DATA, name), req.body); res.json({ ok: true });
}));

const PORT = process.env.PORT || 3100;
if (process.env.NODE_ENV === 'production' && !PASS) { console.error('APP_PASSWORD wajib diset di production'); process.exit(1); }
app.listen(PORT, process.env.HOST || '127.0.0.1', () => console.log('Rekap KPR di port ' + PORT));
