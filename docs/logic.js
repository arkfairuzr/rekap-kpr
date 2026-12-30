// Logika murni (tanpa DOM/jaringan): jalan di browser dan di Node untuk pengujian.
(function (root) {
const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const nf = (n, d = 2) => Number(n).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const rp = jt => { jt = Math.round(jt * 100) / 100; return jt < 1000 ? `Rp${nf(jt)} Jt` : `Rp${nf(jt / 1000)} M`; };
const pct = (v, d = 2) => `${nf(v, d)}%`;
const pk = k => { const [y, m, d] = k.split('-').map(Number); return { y, m, d }; };
const tglPanjang = k => { const { y, m, d } = pk(k); return `${d} ${BULAN[m - 1]} ${y}`; };
const tglPendek = k => { const { m, d } = pk(k); return `${d}${BULAN[m - 1]}`; };
const dmy = k => k.split('-').reverse().join('/');
const fromDmy = s => { const [d, m, y] = String(s).split('/').map(Number); return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
function salam(now = new Date()) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).format(now)) % 24;
  return h < 11 ? 'Pagi' : h < 15 ? 'Siang' : h < 18 ? 'Sore' : 'Malam';
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Parser ----------
const JENIS = ['kprs', 'tier 1', 'tier 2', 'tier 3', 'Secondary / Take Over / Top Up'];
const SEC = /\b(secondary|second|sec|take\s*over|takeover|to|top\s*up|topup|refinancing|refi)\b/i;
function parseNumber(tok) {
  let t = tok.replace(/^rp\.?/i, '');
  if (t.includes('.') && t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (t.includes(',')) t = t.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t); return Number.isFinite(n) ? n : NaN;
}
function kprsMultiple(n) { for (let k = 1; k <= 60; k++) { const a = n / k; if (a >= 157 && a < 161) return k; } return 0; }
function matchRM(tokens, roster) {
  const first = tokens[0].toLowerCase(), act = roster.filter(r => r.aktif !== false);
  let c = act.filter(r => r.short.split(' ')[0].toLowerCase() === first);
  if (!c.length) c = act.filter(r => r.short.toLowerCase().startsWith(first) || r.full.toLowerCase().split(' ')[0] === first);
  if (c.length > 1 && tokens[1]) {
    const s = tokens[1].toLowerCase().replace(/[()]/g, '');
    const n = c.filter(r => (r.short.match(/\((.*?)\)/)?.[1] || '').toLowerCase() === s || r.kanca.toLowerCase().includes(s));
    if (n.length) c = n;
  }
  return c;
}
function parseLine(line, roster) {
  const raw = line.trim(); if (!raw) return null;
  const o = { raw, rm: null, plafon: null, deb: null, jenis: null, catatan: [], ok: false };
  const tokens = raw.replace(/[;|]/g, ' ').split(/\s+/), c = matchRM(tokens, roster);
  if (c.length === 1) o.rm = c[0].short; else o.catatan.push(c.length ? 'RM ambigu, pilih salah satu' : 'RM tidak dikenali');
  let rest = raw.slice(raw.indexOf(tokens[0]) + tokens[0].length);
  let m = rest.match(/(\d+)\s*deb\b/i) || rest.match(/\bdeb\s*[:=]?\s*(\d+)/i) || rest.match(/\bx\s*(\d+)\b/i);
  if (m) { o.deb = Number(m[1]); rest = rest.replace(m[0], ' '); }
  const tier = rest.match(/\btier\s*([123])\b/i);
  if (tier) { o.jenis = `tier ${tier[1]}`; rest = rest.replace(tier[0], ' '); }
  else if (/\bkprs\b/i.test(rest)) { o.jenis = 'kprs'; rest = rest.replace(/\bkprs\b/i, ' '); }
  else if (SEC.test(rest)) { o.jenis = JENIS[4]; rest = rest.replace(SEC, ' '); }
  const nums = [...rest.matchAll(/(?:rp\.?)?\d[\d.,]*/gi)].map(x => parseNumber(x[0])).filter(n => !isNaN(n));
  if (nums.length) o.plafon = nums[nums.length - 1]; else o.catatan.push('Nominal tidak ditemukan');
  if (o.plafon != null) {
    if (!o.jenis) { const k = kprsMultiple(o.plafon); if (k) { o.jenis = 'kprs'; if (o.deb == null) o.deb = k; o.catatan.push(`Dibaca KPRS ×${k}`); } else o.catatan.push('Jenis tidak jelas, pilih jenis'); }
    if (o.deb == null && o.jenis) o.deb = 1;
  }
  o.ok = !!(o.rm && o.plafon != null && o.jenis && o.deb); return o;
}
const parseText = (t, roster) => t.split(/\r?\n/).map(l => parseLine(l, roster)).filter(Boolean);

// ---------- Agregasi ----------
const kuadran = p => (p > 105 ? 1 : p >= 100 ? 2 : p >= 50 ? 3 : 4);
const AREA_NAME = { 1: 'MEDAN', 2: 'PEMATANG SIANTAR', 3: 'LUBUK PAKAM', 4: 'PADANG SIDEMPUAN' };
const AREA_BY_KANCA = { 'KC Medan Iskandar Muda': 1, 'KC Medan Putri Hijau': 1, 'KC Medan Sisingamangaraja': 1, 'KC Pematang Siantar': 2, 'KC Rantau Prapat': 2, 'KC Kabanjahe': 2, 'KC Binjai': 3, 'KC Lubuk Pakam': 3, 'KC Kisaran': 3, 'KC Tebing Tinggi': 3, 'KC Stabat': 3, 'KC Sibolga': 4, 'KC Gunung Sitoli': 4 };
const KANCA_ORDER = ['KC Lubuk Pakam', 'KC Tebing Tinggi', 'KC Medan Putri Hijau', 'KC Pematang Siantar', 'KC Medan Iskandar Muda', 'KC Rantau Prapat', 'KC Stabat', 'KC Kisaran', 'KC Medan Sisingamangaraja', 'KC Binjai', 'KC Kabanjahe', 'KC Gunung Sitoli', 'KC Sibolga'];
const jkey = j => { const s = String(j || '').trim().toLowerCase(); return s === 'tier 1' ? 't1' : s === 'tier 2' ? 't2' : s === 'tier 3' ? 't3' : s === 'kprs' ? 'kprs' : 'sec'; };
function agg(list) {
  const a = { rm: list.length, os: 0, deb: 0, target: 0, osDay: 0, debDay: 0, t1: 0, t2: 0, t3: 0, kprs: 0, sec: 0, k: [0, 0, 0, 0], tr: 0, g: { o: { rm: 0, os: 0, deb: 0 }, p: { rm: 0, os: 0, deb: 0 }, u: { rm: 0, os: 0, deb: 0 } } };
  list.forEach(r => {
    ['os', 'deb', 'osDay', 'debDay', 't1', 't2', 't3', 'kprs', 'sec'].forEach(f => (a[f] += r[f]));
    a.target += r.target || 0; a.k[r.k - 1]++; if (r.k === 4 && r.deb === 0) a.tr++;
    const g = a.g[r.k === 1 ? 'o' : r.k === 2 ? 'p' : 'u']; g.rm++; g.os += r.os; g.deb += r.deb;
  });
  a.pct = a.target > 0 ? a.os / a.target * 100 : 0; return a;
}
const mkJ = () => ({ t1: { os: 0, deb: 0 }, t2: { os: 0, deb: 0 }, t3: { os: 0, deb: 0 }, kprs: { os: 0, deb: 0 }, sec: { os: 0, deb: 0 } });
// Entri yang RM-nya tidak ada di roster aktif (mis. "Tanpa PN"): masuk total, cabang, dan area, tapi tidak dihitung sebagai RM/kuadran.
function addLuar(a, list, upto) {
  list.forEach(x => {
    const k = jkey(x.jenis); a.os += x.plafon; a.deb += x.deb; a[k] += x.plafon;
    if (upto && x.tanggal === upto) { a.osDay += x.plafon; a.debDay += x.deb; }
  });
  a.pct = a.target > 0 ? a.os / a.target * 100 : 0; return a;
}
function summarize(rows, roster, upto) {
  const used = rows.filter(r => !upto || r.tanggal <= upto), act = roster.filter(r => r.aktif !== false);
  const perRM = act.map((r, ix) => {
    const mine = used.filter(x => (x.full && r.full ? x.full === r.full : x.rm === r.short)), day = upto ? mine.filter(x => x.tanggal === upto) : [];
    const o = { t1: 0, t2: 0, t3: 0, kprs: 0, sec: 0 }, dayJ = mkJ(); mine.forEach(x => (o[jkey(x.jenis)] += x.plafon)); day.forEach(x => { const q = dayJ[jkey(x.jenis)]; q.os += x.plafon; q.deb += x.deb; });
    const os = mine.reduce((s, x) => s + x.plafon, 0), p = r.target > 0 ? os / r.target * 100 : 0, m = String(r.area || '').match(/\d/);
    return { ...r, ix, dayJ, areaKey: m ? Number(m[0]) : AREA_BY_KANCA[r.kanca] || 0, ...o, os, deb: mine.reduce((s, x) => s + x.deb, 0), osDay: day.reduce((s, x) => s + x.plafon, 0), debDay: day.reduce((s, x) => s + x.deb, 0), pct: p, k: kuadran(p) };
  });
  const byPct = (a, b) => b.pct - a.pct || b.os - a.os || a.ix - b.ix;
  const km = new Map(); perRM.forEach(r => (km.get(r.kanca) || km.set(r.kanca, []).get(r.kanca)).push(r));
  const luar = used.filter(x => !act.some(r => (x.full && r.full ? x.full === r.full : x.rm === r.short)));
  luar.forEach(x => km.has(x.kanca) || km.set(x.kanca, []));
  const perKanca = [...km].map(([kanca, l]) => ({ kanca, ...addLuar(agg(l), luar.filter(x => x.kanca === kanca), upto) }));
  const am = new Map(); perRM.forEach(r => (am.get(r.areaKey) || am.set(r.areaKey, []).get(r.areaKey)).push(r));
  const areaLuar = x => AREA_BY_KANCA[x.kanca] || 0;
  luar.forEach(x => am.has(areaLuar(x)) || am.set(areaLuar(x), []));
  const perArea = [...am].sort((a, b) => a[0] - b[0]).map(([key, l]) => ({ key, name: AREA_NAME[key] || '-', rms: [...l].sort(byPct), ...addLuar(agg(l), luar.filter(x => areaLuar(x) === key), upto) }));
  const harian = {}; used.forEach(x => { const h = harian[x.tanggal] = harian[x.tanggal] || { baris: 0, deb: 0, os: 0 }; h.baris++; h.deb += x.deb; h.os += x.plafon; });
  const tot = addLuar(agg(perRM), luar, upto), dayJ = mkJ(), allJ = mkJ();
  used.forEach(x => { const k = jkey(x.jenis); allJ[k].os += x.plafon; allJ[k].deb += x.deb; if (upto && x.tanggal === upto) { dayJ[k].os += x.plafon; dayJ[k].deb += x.deb; } });
  return { perRM, perKanca, perArea, tot, byPct, dayJ, allJ, os: tot.os, deb: tot.deb, target: tot.target, pct: tot.pct, kuadran: tot.k, harian, jumlahRM: act.length };
}
function baseline(rows, roster, y, m) {
  const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
  const prev = rows.filter(r => r.y === py && r.m === pm); if (!prev.length) return null;
  const s = summarize(prev, roster); return { label: `${BP[pm - 1]}'${String(py).slice(2)}`, kuadran: s.kuadran };
}

// ---------- Caption (sesuai format WhatsApp yang dipakai) ----------
const nfr = (n, a, b) => Number(n).toLocaleString('id-ID', { minimumFractionDigits: a, maximumFractionDigits: b });
const cap = jt => { jt = Math.round(jt * 100 + 1e-6) / 100; return jt < 1000 ? `${nfr(jt, 0, 2)} JT` : `${nfr(Math.round(jt / 1000 * 100 + 1e-6) / 100, 2, 2)} M`; };
const JLAB = { t1: 'Tier 1', t2: 'Tier 2', t3: 'Tier 3', kprs: 'KPRS', sec: 'Secondary / Take Over / Top Up' };
function caption1(s, tgl, now) {
  const o = [`Selamat ${salam(now)} bapak RCEO, RCBH, BOH`, 'Berikut realisasi KPR',
    `Total Disbursed KPR ${tglPanjang(tgl)} Sebanyak ${s.tot.debDay} Debitur dgn OS sebesar Rp. ${cap(s.tot.osDay)}`, ''];
  ['t1', 't2', 't3', 'kprs', 'sec'].forEach(j => {
    const l = s.perRM.filter(r => r.dayJ[j].os > 0 || r.dayJ[j].deb > 0).sort((a, b) => b.dayJ[j].os - a.dayJ[j].os);
    if (!l.length) return;
    o.push(`${JLAB[j]} :`); l.forEach((r, i) => o.push(`${i + 1}.${r.short} ${cap(r.dayJ[j].os)}`)); o.push('');
  });
  o.push('RM dengan Pencapaian Tertinggi :');
  [...s.perRM].sort(s.byPct).slice(0, 4).forEach((r, i) => o.push(`${i + 1}.${r.short} ${nfr(r.pct, 2, 2)}%`));
  const asc = [...s.perRM].sort((a, b) => a.pct - b.pct || a.os - b.os || a.ix - b.ix).slice(0, 10), nol = asc.filter(r => r.pct === 0).length;
  o.push('');
  if (nol > 5) o.push(`RM dengan Kuadran 4 : ${nol} RM masih di 0% pencapaian`);
  else { o.push('RM dengan Kuadran 4 :'); asc.filter(r => r.k === 4).forEach((r, i) => o.push(`${i + 1}.${r.short} ${nfr(r.pct, 2, 2)}%`)); }
  o.push('', 'Terima Kasih Bapak');
  return o.join('\n');
}
function caption2(s, tgl) {
  const T = tgl && tglPanjang(tgl), d = s.dayJ, a = s.allJ, rp2 = x => `Rp. ${cap(x)}`, line = (n, x) => `- ${n} : ${rp2(x.os)} // ${x.deb} Deb`;
  const prim = x => ({ os: x.t1.os + x.t2.os + x.t3.os, deb: x.t1.deb + x.t2.deb + x.t3.deb }), tot = x => ({ os: prim(x).os + x.sec.os + x.kprs.os, deb: prim(x).deb + x.sec.deb + x.kprs.deb });
  return [`Laporan Realisasi KPR Regional Office Medan  ${T}`, '', `Realisasi KPR Regional Office Medan  ${T}`,
    line('Developer Tier 1', d.t1), line('Developer Tier 2', d.t2), line('Developer Tier 3', d.t3),
    `Total Real KPP Komersial Primary : ${rp2(prim(d).os)} // ${prim(d).deb} Deb`, 'Realisasi Berdasarkan Fasilitas KPR',
    line('Primary', prim(d)), line('Secondary/Top Up/Refinancing', d.sec), line('KPRS FLPP', d.kprs),
    `Total Realisasi KPP All Product : ${rp2(tot(d).os)} // ${tot(d).deb} Deb`, '',
    `*Rekap Disbursed KPR s.d ${T}*`, '*1. Realisasi Berdasarkan Tiering Developer*',
    ` - Developer Tier 1 : ${rp2(a.t1.os)}`, ` - Developer Tier 2 : ${rp2(a.t2.os)}`, ` - Developer Tier 3 : ${rp2(a.t3.os)}`,
    `*Total Real KPP Komersial Primary : ${rp2(prim(a).os)}*`, '*2. Realisasi Berdasarkan Fasilitas KPR*',
    `- Primary : ${rp2(prim(a).os)}`, `- Secondary/Top Up/Refinancing : ${rp2(a.sec.os)}`, `- KPRS FLPP : ${rp2(a.kprs.os)}`,
    `*Total Realisasi KPP All Product : ${rp2(tot(a).os)} // ${tot(a).deb} Deb*`, '', 'Terimakasih Bapak'].join('\n');
}

// ---------- HTML gambar/PDF (meniru format laporan lama) ----------
let ASSETS = { dan: 'assets/danantara.png', bri: 'assets/bri_kpr.png' };
const setAssets = a => { ASSETS = { ...ASSETS, ...a }; };
const KBG = { 1: '#a8ecf6', 2: '#7dfcb0', 3: '#ffff99', 4: '#ffa9a9' }, KTX = { 1: '#0b8a9c', 2: '#0b7a3a', 3: '#8a7a00', 4: '#d12d2d' };
const CSS = `@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap');
*{box-sizing:border-box}body{margin:0}.wrap{width:1000px;background:#fff;font-family:Inter,'Segoe UI',Arial,sans-serif;color:#111;padding-bottom:6px}
.hdr{display:flex;align-items:center;height:62px;padding:0 14px;border-bottom:3px solid #e4e6ea;margin-bottom:8px}.hdr .dan{height:46px}.hdr .sep{width:1px;height:46px;background:#cfd3d8;margin:0 14px}
.hdr h1{margin:0;font-size:21px;font-weight:700;color:#2f6fdc}.hdr .bri{height:44px;margin-left:auto}
.band{background:#17589b;color:#fff;text-align:center;font-size:21px;font-weight:700;padding:11px 0;margin:-8px 0 0}
table.t{border-collapse:collapse;width:100%;font-size:12.5px;table-layout:auto}table.t th{background:#1f6bbd;color:#fff;border:1px solid #8fb4de;font-weight:600;padding:4px 5px;text-align:center;line-height:1.25}
table.t td{border:1px solid #8fb4de;padding:5px 6px;text-align:center;background:#fff;white-space:nowrap}table.t tr.alt td{background:#dce9f7}table.t td.l{text-align:left;font-weight:600}
table.t tr.tot td{background:#d4d4d4;font-weight:700}table.t tr.gt td{background:#1a4f94;color:#fff;font-weight:700}table.t th.s2{background:#2b7bd0}table.t th.s3{background:#3a87d8}
table.t td.pc{font-weight:700}table.t th{white-space:nowrap}
h2.big{font-size:34px;margin:12px 16px 0;font-weight:700}p.pos{color:#2f6fdc;font-size:20px;font-weight:700;margin:0 16px 10px}
table.q{border-collapse:collapse;font-size:12.5px;margin:18px 12px 0;width:440px}table.q th{background:#1f6bbd;color:#fff;border:1px solid #8fb4de;padding:3px}table.q td{border:1px solid #8fb4de;padding:5px 8px;text-align:center}table.q td.l{text-align:left;font-weight:600}table.q tr.tot td{background:#d4d4d4;font-weight:700}
.note{color:#2f6fdc;font-weight:700;font-size:14px;margin:14px 12px 0;line-height:1.7}
table.p{border-collapse:collapse;width:100%;font-size:11.5px}table.p th,table.p td{border:1px solid #8aa0bd;padding:5px 3px;text-align:center;white-space:nowrap}table.p th{color:#fff;font-weight:600;line-height:1.25}
table.p td.l{text-align:left}table.p tr.gt td{background:#1a4f94!important;color:#fff;font-weight:700}`;
const PRINT_CSS = '';
const BP = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const I = n => (Math.round(n) ? Math.round(n).toLocaleString('en-US') : '-');
const GAP = n => { const r = Math.round(n); return r === 0 ? '-' : r < 0 ? `(${Math.abs(r).toLocaleString('en-US')})` : r.toLocaleString('en-US'); };
const P2 = v => v.toFixed(2) + '%';
const D = n => (n ? n : '-');
const dShort = t => { const { y, m, d } = pk(t); return `${d} ${BP[m - 1]}'${String(y).slice(2)}`; };
const mShort = t => { const { y, m } = pk(t); return `${BP[m - 1]}'${String(y).slice(2)}`; };
const hdr = title => `<div class="hdr"><img class="dan" src="${ASSETS.dan}"><span class="sep"></span><h1>${esc(title)}</h1><img class="bri" src="${ASSETS.bri}"></div>`;
const wrap = inner => `<div class="wrap">${inner}</div>`;

function kancaTable(s, t) {
  const rows = [...s.perKanca].sort((a, b) => b.pct - a.pct || b.os - a.os), T = s.tot;
  const body = rows.map((k, i) => `<tr class="${i % 2 ? 'alt' : ''}"><td>${i + 1}</td><td class="l">${esc(k.kanca)}</td><td>${k.rm}</td><td>${I(k.osDay)}</td><td>${I(k.t1 + k.t2 + k.t3)}</td><td>${I(k.kprs)}</td><td>${I(k.sec)}</td><td>${D(k.deb)}</td><td>${I(k.os)}</td><td>${I(k.target)}</td><td>${GAP(k.target - k.os)}</td><td class="pc" style="background:${KBG[kuadran(k.pct)]};color:${KTX[kuadran(k.pct)]}">${P2(k.pct)}</td></tr>`).join('');
  return `<table class="t"><tr><th rowspan="2">No</th><th rowspan="2">Kantor Cabang</th><th rowspan="2">Jumlah<br>RM</th><th rowspan="2">Disbursed KPR<br>${dShort(t)}</th><th colspan="5" class="s2">Total Realisasi ${mShort(t)}</th><th rowspan="2">TARGET</th><th rowspan="2">GAP</th><th rowspan="2">%Penc.</th></tr>
  <tr><th class="s3">Primary</th><th class="s3">FLPP</th><th class="s3">Secondary</th><th class="s3">Deb</th><th class="s3">Total</th></tr>${body}
  <tr class="gt"><td></td><td class="l">GRAND TOTAL</td><td>${T.rm}</td><td>${I(T.osDay)}</td><td>${I(T.t1 + T.t2 + T.t3)}</td><td>${I(T.kprs)}</td><td>${I(T.sec)}</td><td>${T.deb}</td><td>${I(T.os)}</td><td>${I(T.target)}</td><td>${GAP(T.target - T.os)}</td><td>${P2(T.pct)}</td></tr></table>`;
}
const rpct = v => nf(v, 2) + '%', ratas = g => (g.deb ? I(g.os / g.deb) : '-');
function produktifTable(s, t) {
  const ord = k => { const i = KANCA_ORDER.indexOf(k.kanca); return i < 0 ? 99 : i; };
  const rows = [...s.perKanca].sort((a, b) => ord(a) - ord(b) || a.kanca.localeCompare(b.kanca));
  const cells = a => {
    const grp = (g, c) => `<td class="${c}">${D(g.rm)}</td><td class="${c}">${rpct(a.rm ? g.rm / a.rm * 100 : 0)}</td><td class="${c}">${ratas(g)}</td>`;
    return `<td class="g">${D(a.k[0])}</td><td class="g">${D(a.k[1])}</td><td class="g">${D(a.k[2])}</td><td class="g">${D(a.k[3] - a.tr)}</td><td class="g">${D(a.tr)}</td>${grp(a.g.o, 'o')}${grp(a.g.p, 'pf')}${grp(a.g.u, 'u')}`;
  };
  const T = s.tot, mm = pk(t);
  return `<style>table.p td.o{background:#dbe8f7}table.p td.pf{background:#e1f1e3}table.p td.u{background:#fbdcdc}table.p td.g{background:#fff}table.p tr.alt td.g{background:#eaf0f9}</style>
  <table class="p"><tr><th rowspan="4" style="background:#1f3864">KANTOR<br>CABANG</th><th rowspan="4" style="background:#1f3864">JML<br>RM</th><th colspan="14" style="background:#1f3864">KELOMPOK KINERJA RM KPR 1 - ${mm.d} ${BULAN[mm.m - 1].toUpperCase()} ${String(mm.y).slice(2)}</th></tr>
  <tr><th colspan="5" style="background:#73809b">KELOMPOK KINERJA RM</th><th colspan="3" style="background:#4f86cc">OUTPERFORMED</th><th colspan="3" style="background:#48a259">PERFORMED</th><th colspan="3" style="background:#d6403d">UNDERPERFORMED</th></tr>
  <tr><th rowspan="2" style="background:#73809b">Outperformed</th><th rowspan="2" style="background:#73809b">Performed</th><th colspan="3" style="background:#73809b">Underperformed</th>${['#6c9bd6', '#62b56f', '#dd5a56'].map(c => ['RM', '%', 'Ratas/RM'].map(x => `<th rowspan="2" style="background:${c}">${x}</th>`).join('')).join('')}</tr>
  <tr><th style="background:#8590a8">3</th><th style="background:#8590a8">4</th><th style="background:#8590a8">Tidak<br>Real</th></tr>
  ${rows.map((k, i) => `<tr class="${i % 2 ? 'alt' : ''}"><td class="l" style="background:${i % 2 ? '#eaf0f9' : '#fff'}">${esc(k.kanca)}</td><td style="background:${i % 2 ? '#eaf0f9' : '#fff'};font-weight:700">${k.rm}</td>${cells(k)}</tr>`).join('')}
  <tr class="gt"><td class="l">GRAND TOTAL</td><td>${T.rm}</td>${cells(T).replace(/class="[a-z]+"/g, '')}</tr></table>`;
}

function rmTable(list, tot, t) {
  const body = list.map((r, i) => `<tr class="${i % 2 ? 'alt' : ''}"><td>${i + 1}</td><td class="l">${esc(r.kanca)}</td><td class="l">${esc(r.full)}</td><td>${D(r.debDay)}</td><td>${I(r.osDay)}</td><td>${I(r.t1)}</td><td>${I(r.t2)}</td><td>${I(r.t3)}</td><td>${I(r.kprs)}</td><td>${I(r.sec)}</td><td>${D(r.deb)}</td><td>${I(r.os)}</td><td class="pc" style="background:${KBG[r.k]}">${P2(r.pct)}</td><td class="pc" style="background:${KBG[r.k]}">${r.k}</td></tr>`).join('');
  return `<table class="t"><tr><th rowspan="3">No</th><th rowspan="3">Kantor Cabang</th><th rowspan="3">Nama RM</th><th rowspan="3" colspan="2">Disbursed KPR<br>${dShort(t)}</th><th colspan="5" class="s2">Total Realisasi ${mShort(t)}</th><th rowspan="3" colspan="2">Disbursed KPR<br>s.d ${dShort(t)}</th><th rowspan="3">Pencapaian<br>Target</th><th rowspan="3">Kuadran<br>RM</th></tr>
  <tr><th colspan="3" class="s2">KPR</th><th rowspan="2" class="s2">KPRS</th><th rowspan="2" class="s2">Secondary /<br>Take Over /<br>Top Up</th></tr><tr><th class="s3">Tier 1</th><th class="s3">Tier 2</th><th class="s3">Tier 3</th></tr>${body}
  <tr class="tot"><td></td><td></td><td></td><td>${D(tot.debDay)}</td><td>${I(tot.osDay)}</td><td>${I(tot.t1)}</td><td>${I(tot.t2)}</td><td>${I(tot.t3)}</td><td>${I(tot.kprs)}</td><td>${I(tot.sec)}</td><td>${D(tot.deb)}</td><td>${I(tot.os)}</td><td>${P2(tot.pct)}</td><td></td></tr></table>`;
}
function quadBlock(s, t, base) {
  const lab = ['K1 (>105%)', 'K2 (100-104.99%)', 'K3 (50-99.99%)', 'K4 (<50%)'], now = `${BP[pk(t).m - 1]}'${String(pk(t).y).slice(2)}`;
  const dcol = (i, d) => (d === 0 ? '#111' : (i < 2 ? d > 0 : d < 0) ? '#0a9a3a' : '#d11');
  let rows = lab.map((l, i) => { const b = base ? base.kuadran[i] : '-', d = base ? s.kuadran[i] - b : null; return `<tr><td class="l" style="background:${KBG[i + 1]}">${l}</td><td>${b}</td><td>${s.kuadran[i]}</td><td style="color:${d == null ? '#111' : dcol(i, d)}">${d == null ? '-' : d > 0 ? '+' + d : d}</td></tr>`; }).join('');
  const bt = base ? base.kuadran.reduce((a, b) => a + b, 0) : '-';
  rows += `<tr class="tot"><td>TOTAL</td><td>${bt}</td><td>${s.jumlahRM}</td><td>${base ? s.jumlahRM - bt : '-'}</td></tr>`;
  let note = '';
  if (base) {
    const bp = base.kuadran[0] + base.kuadran[1], cp = s.kuadran[0] + s.kuadran[1], n = s.jumlahRM, kur = bp - cp;
    note = `<div class="note">${base.label} Produktif: ${bp}/${n} (${(bp / n * 100).toFixed(1)}%) &nbsp;|&nbsp; ${now} Produktif: ${cp}/${n} (${(cp / n * 100).toFixed(1)}%) &nbsp;|&nbsp; ${kur > 0 ? 'Kurang: ' + kur : 'Lebih: ' + Math.abs(kur)} RM<br>${kur > 0 ? `Masih kurang ${kur} RM produktif untuk menyamai ${base.label}, perlu dorongan ekstra.` : `Sudah menyamai/melampaui ${base.label}, pertahankan momentum.`}</div>`;
  }
  return `<table class="q"><tr><th>Kuadran RM</th><th>${base ? base.label : '-'}</th><th>${now} (s.d ${pk(t).d})</th><th>Delta</th></tr>${rows}</table>${note}`;
}
// ---------- Laporan "Disburse Nett Realisasi Harian" (tren 3 bulan + perbandingan cabang) ----------
const dimOf = (y, m) => new Date(y, m, 0).getDate();
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
function trendData(rows, roster, t, cmp, pos, rka) {
  const { y, m, d } = pk(t), act = roster.filter(r => r.aktif !== false);
  const mine = rows;
  const months = [2, 1, 0].map(k => { let mm = m - k, yy = y; while (mm < 1) { mm += 12; yy--; } return { y: yy, m: mm }; });
  const series = months.map((mo, i) => {
    const n = dimOf(mo.y, mo.m), cur = i === 2, upto = cur ? Math.min(d, n) : n, daily = Array(n).fill(0);
    mine.filter(r => r.y === mo.y && r.m === mo.m).forEach(r => { const dd = Number(r.tanggal.slice(8)); if (dd >= 1 && dd <= n) daily[dd - 1] += r.plafon; });
    let c = 0; const cum = daily.map(v => (c += v));
    return { ...mo, cur, cum: cum.slice(0, upto), atD: cum[Math.min(d, n) - 1], end: cum[upto - 1], label: `${BULAN[mo.m - 1].slice(0, 3)} ${mo.y}`, tag: `${d} ${BP[mo.m - 1]}'${String(mo.y).slice(2)}` };
  });
  const pm0 = months[1], cmpDate = cmp || iso(pm0.y, pm0.m, Math.min(d, dimOf(pm0.y, pm0.m))), pm = pk(cmpDate);
  const cm = months[2], sCur = summarize(mine.filter(r => r.y === cm.y && r.m === cm.m), roster, t), sPrev = summarize(mine.filter(r => r.y === pm.y && r.m === pm.m), roster, cmpDate);
  const R = rkaCalc(pos || [], rka || [], t);
  const prevBy = Object.fromEntries(sPrev.perKanca.map(k => [k.kanca, k]));
  const cabang = sCur.perKanca.map(k => { const p = prevBy[k.kanca] ? prevBy[k.kanca].os : 0, rp_ = k.os - p; const q = R.by[k.kanca]; return { kanca: k.kanca, prev: p, cur: k.os, rp: rp_, pct: p ? rp_ / p * 100 : null, rka: q ? q.rka : null, posOs: q ? q.pos : null, gap: q && q.rka != null && q.pos != null ? q.pos - q.rka : null, prka: q && q.rka ? q.pos / q.rka * 100 : null }; }).sort((a, b) => b.cur - a.cur);
  const pT = sPrev.tot, cT = sCur.tot;
  const gs = cabang.filter(c => c.gap != null), gSum = gs.reduce((a, c) => a + c.gap, 0), pS = gs.reduce((a, c) => a + c.posOs, 0), rS = gs.reduce((a, c) => a + c.rka, 0);
  return { t, cmpDate, series, rkaInfo: R.info, rkaTot: gs.length ? { gap: gSum, pct: rS ? pS / rS * 100 : null } : null, sCur, sPrev, cabang, total: { prev: pT.os, cur: cT.os, rp: cT.os - pT.os, pct: pT.os ? (cT.os - pT.os) / pT.os * 100 : null, debPrev: pT.deb, debCur: cT.deb } };
}
// RKA: posisi YTD (OS dalam Rp Juta) dibanding RKA bulan itu (Rp penuh -> Juta). Posisi dipakai pada tanggal yang sama, atau yang terdekat sebelumnya.
function rkaCalc(pos, rka, t) {
  const name = {}; [...rka].sort((a, b) => a.tanggal.localeCompare(b.tanggal)).forEach(r => { if (r.kanca && r.kode !== 201) name[r.kode] = r.kanca; });
  const pd = [...new Set(pos.filter(p => p.produk === 'KPR' && p.tanggal <= t && p.tanggal.slice(0, 4) === t.slice(0, 4)).map(p => p.tanggal))].sort().pop() || null;
  const rd = [...new Set(rka.filter(r => r.tanggal.slice(0, 7) === t.slice(0, 7)).map(r => r.tanggal))].sort().pop() || null;
  const by = {}, get = k => by[k] || (by[k] = { pos: null, rka: null });
  if (pd) pos.filter(p => p.tanggal === pd && p.produk === 'KPR' && name[p.kode]).forEach(p => (get(name[p.kode]).pos = p.os));
  if (rd) rka.filter(r => r.tanggal === rd && r.kanca && r.kode !== 201).forEach(r => (get(r.kanca).rka = r.os / 1e6));
  return { by, info: { posDate: pd, rkaDate: rd } };
}
const GP = n => (n == null ? '-' : NR(n)), PP = p => (p == null ? '-' : p.toFixed(2) + '%');
const NR = n => { const r = Math.round(n); return r === 0 ? '-' : r < 0 ? `<span style="color:#c00000">(${Math.abs(r).toLocaleString('en-US')})</span>` : r.toLocaleString('en-US'); };
const PR = p => (p == null ? '-' : Math.round(p * 10) === 0 ? '-' : p < 0 ? `<b style="color:#c00000">(${Math.abs(p).toFixed(1)}%)</b>` : `<b>+${p.toFixed(1)}%</b>`);
function chartSvg(series) {
  const W = 800, H = 360, x0 = 22, x1 = 786, yb = 322, yt = 30, mx = Math.max(1, ...series.map(s => Math.max(...s.cum))) * 1.08;
  const X = d => x0 + (d - 1) / 30 * (x1 - x0), Y = v => yb - v / mx * (yb - yt), col = ['#ffc000', '#00b050', '#0070c0'], bg = ['#fff2cc', '#e2f0d9', '#deebf7'];
  let g = `<line x1="${x0 - 6}" y1="${yb}" x2="${x1 + 6}" y2="${yb}" stroke="#bfbfbf"/>`;
  for (let d = 1; d <= 31; d++) g += `<text x="${X(d)}" y="${yb + 22}" font-size="12" fill="#7f7f7f" text-anchor="middle">${d}</text>`;
  g += `<text x="${(x0 + x1) / 2}" y="${yb + 48}" font-size="13" fill="#7f7f7f" text-anchor="middle">Tanggal</text>`;
  series.forEach((s, i) => {
    g += `<polyline fill="none" stroke="${col[i]}" stroke-width="3.2" stroke-linejoin="round" points="${s.cum.map((v, j) => `${X(j + 1).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/>`;
    if (!s.cur) return;
    const lx = X(s.cum.length), ly = Y(s.end), w = 62;
    g += `<rect x="${Math.min(lx - w / 2, W - w - 2)}" y="${ly - 30}" width="${w}" height="21" fill="${bg[i]}" rx="2"/><text x="${Math.min(lx, W - w / 2 - 2)}" y="${ly - 15}" font-size="13" fill="#333" text-anchor="middle">${Math.round(s.end).toLocaleString('en-US')}</text>`;
  });
  const prev = series.map((s, i) => ({ s, i })).filter(o => !o.s.cur);
  [7, 14, 21, 31].forEach(d => {
    const c = prev.map(o => { const dd = Math.min(d, o.s.cum.length); return { ...o, dd, v: o.s.cum[dd - 1] }; }).sort((a, b) => b.v - a.v)[0];
    if (!c || !(c.v > 0)) return;
    const lx = X(c.dd), ly = Y(c.v), w = 62;
    g += `<circle cx="${lx}" cy="${ly}" r="3.5" fill="${col[c.i]}"/><rect x="${Math.min(Math.max(lx - w / 2, 2), W - w - 2)}" y="${ly - 30}" width="${w}" height="21" fill="${bg[c.i]}" rx="2"/><text x="${Math.min(Math.max(lx, w / 2 + 2), W - w / 2 - 2)}" y="${ly - 15}" font-size="13" fill="#333" text-anchor="middle">${Math.round(c.v).toLocaleString('en-US')}</text>`;
  });
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="font-family:Inter,Arial,sans-serif">${g}</svg>`;
}
const TREND_CSS = `.wrap.w16{width:1600px;padding:0 0 24px}.w16 .hdr{margin:0 60px 0;padding:0}.w16 h3.tt{color:#0070c0;font-size:19px;margin:24px 0 0 160px;font-weight:700}
.tr-row{display:flex;gap:18px;margin:6px 24px 0}.tr-chart{position:relative;width:800px;height:420px}.tr-tab{width:736px;margin-left:auto}
.mini{position:absolute;left:0;top:34px;width:240px;border-collapse:collapse;font-size:14px}.mini td{padding:3px 8px}.mini td.v{text-align:right}
.leg{display:flex;gap:22px;justify-content:center;font-size:13px;color:#555;margin-top:-4px}.leg i{display:inline-block;width:26px;height:4px;vertical-align:middle;margin-right:5px}
table.cmp{border-collapse:collapse;width:100%;font-size:11.5px}table.cmp th{color:#fff;text-align:center;padding:5px 6px;border:1px solid #fff;font-weight:600}
table.cmp td{padding:4px 6px;text-align:right;border-bottom:1px solid #d9d9d9;white-space:nowrap}table.cmp td.l{text-align:left}table.cmp tr.gt td{background:#4f81bd;color:#fff;font-weight:700;border:0}
table.btm{border-collapse:collapse;width:calc(100% - 48px);margin:14px 24px 0;font-size:12.5px}table.btm th{text-align:center;padding:5px 6px;font-weight:700;border:1px solid #fff;color:#000}
table.btm td{text-align:right;padding:6px 8px;border:1px solid #fff;background:#d9d9d9;font-weight:700}table.btm td.l{text-align:left}`;
function trendHtml(D) {
  const t = D.t, S = D.series, c = pk(t), p = pk(D.cmpDate), cur = dShort(t), cmp = dShort(D.cmpDate), curM = mShort(t);
  const bgs = ['#ffc000', '#548235', '#2f5fb3'], bgv = ['#fff2cc', '#e2f0d9', '#d9e1f2'];
  const mini = '<table class="mini">' + S.map((s, i) => '<tr><td style="background:' + bgs[i] + ';color:' + (i ? '#fff' : '#000') + ';font-weight:700">' + s.tag + '</td><td class="v" style="background:' + bgv[i] + '">' + Math.round(s.atD).toLocaleString('en-US') + '</td></tr>').join('') + '</table>';
  const legend = '<div class="leg">' + S.map((s, i) => '<span><i style="background:' + ['#ffc000', '#00b050', '#0070c0'][i] + '"></i>' + s.label + '</span>').join('') + '</div>';
  const th = (s, x) => '<th style="background:' + (x || '#4f81bd') + '">' + s + '</th>';
  const cab = '<table class="cmp"><tr><th colspan="8" style="background:#0d2f7a;font-size:12.5px">PERBANDINGAN DISBURSEMENT PER CABANG</th></tr>' +
    '<tr><th rowspan="2" style="background:#4f81bd;width:34px">NO</th><th rowspan="2" style="background:#4f81bd">Kantor Cabang</th><th colspan="2" style="background:#4f81bd">Disb Akumulasi</th><th colspan="2" style="background:#4f81bd">MoM</th><th colspan="2" style="background:#4f81bd">Penc RKA</th></tr>' +
    '<tr>' + th('Disb s.d ' + cmp) + th('Disb s.d ' + cur) + th('Rp') + th('%') + th('GAP OS') + th('%RKA') + '</tr>' +
    D.cabang.map((k, i) => '<tr><td style="text-align:center">' + (i + 1) + '</td><td class="l">' + esc(k.kanca) + '</td><td>' + I(k.prev) + '</td><td>' + I(k.cur) + '</td><td>' + NR(k.rp) + '</td><td>' + PR(k.pct) + '</td><td>' + GP(k.gap) + '</td><td>' + PP(k.prka) + '</td></tr>').join('') +
    '<tr class="gt"><td></td><td style="text-align:center">GRAND TOTAL</td><td>' + I(D.total.prev) + '</td><td>' + I(D.total.cur) + '</td><td>' + NR(D.total.rp).replace('#c00000', '#ffd7d7') + '</td><td>' + PR(D.total.pct).replace('#c00000', '#ffd7d7') + '</td><td>' + (D.rkaTot ? NR(D.rkaTot.gap).replace('#c00000', '#ffd7d7') : '-') + '</td><td>' + (D.rkaTot ? PP(D.rkaTot.pct) : '-') + '</td></tr></table>';
  const J = D.sCur.allJ, pairs = [J.t1, J.t2, J.t3, J.kprs, J.sec, { deb: D.total.debCur, os: D.total.cur }, { deb: D.total.debPrev, os: D.total.prev }];
  const hd = (txt, span, bg, extra) => '<th ' + (span || '') + ' style="background:' + bg + ';' + (extra || '') + '">' + txt + '</th>';
  const sub = Array(7).fill('<th style="background:#d9d9d9">DEB</th><th style="background:#d9d9d9">OS</th>').join('');
  const btm = '<table class="btm"><tr><th rowspan="4" style="background:#5b9bd5;color:#fff;width:34px">NO</th><th rowspan="4" style="background:#5b9bd5;color:#fff;width:170px">Kantor Cabang</th>' +
    hd('Total Realisasi ' + curM, 'colspan="10"', '#5b9bd5', 'color:#fff;font-size:17px') + hd('Disb s.d ' + cur, 'colspan="2" rowspan="3"', '#5b9bd5', 'color:#fff') + hd('Disb s.d ' + cmp, 'colspan="2" rowspan="3"', '#ffc000') + hd('MoM Disb ' + cmp + '<br>thd Disb ' + cur, 'colspan="2" rowspan="3"', '#92d050') + '</tr>' +
    '<tr>' + hd('KPR', 'colspan="6"', '#ddebf7') + hd('KPRS', 'colspan="2" rowspan="2"', '#ddebf7') + hd('Secondary / Take Over /<br>Top Up', 'colspan="2" rowspan="2"', '#ddebf7') + '</tr>' +
    '<tr>' + hd('Tier 1', 'colspan="2"', '#ddebf7') + hd('Tier 2', 'colspan="2"', '#ddebf7') + hd('Tier 3', 'colspan="2"', '#ddebf7') + '</tr>' +
    '<tr>' + sub + '<th style="background:#d9d9d9">OS</th><th style="background:#d9d9d9">%</th></tr>' +
    '<tr><td style="background:#e7e6e6"></td><td class="l">RO Medan</td>' + pairs.map(g => '<td>' + (g.deb || '-') + '</td><td>' + I(g.os) + '</td>').join('') + '<td>' + NR(D.total.rp) + '</td><td>' + PR(D.total.pct) + '</td></tr></table>';
  const head = '<div class="hdr" style="margin:0 72px"><img class="dan" src="' + ASSETS.dan + '"><span class="sep" style="visibility:hidden"></span><h1>Disburse Nett Realisasi Harian KPR sd ' + tglPanjang(t) + '</h1><img class="bri" src="' + ASSETS.bri + '"></div>';
  return '<div class="wrap w16">' + head + '<h3 class="tt">Tren Realisasi KPR 3 Bulan Terakhir</h3><div class="tr-row"><div class="tr-chart">' + mini + '<div style="position:absolute;left:0;top:20px">' + chartSvg(S) + '</div>' + '<div style="position:absolute;top:372px;left:0;width:800px">' + legend + '</div></div><div class="tr-tab">' + cab + '</div></div>' + btm + '</div>';
}
const html = {
  kanca: (s, t) => wrap(hdr(`Rekap All Kantor Cabang ${tglPanjang(t)}`) + kancaTable(s, t)),
  produktif: (s, t) => wrap(hdr('Produktivitas RM KPR All - BO Medan') + `<h2 class="big">Produktivitas RM KPR All</h2><p class="pos">Posisi s.d ${tglPanjang(t)}</p>` + produktifTable(s, t)),
  // Satu bagian per halaman PDF: ringkasan semua RM, lalu satu halaman per area.
  sections: (s, t, base) => [wrap(hdr(`Disb KPR posisi ${tglPanjang(t)}`) + rmTable([...s.perRM].sort(s.byPct), s.tot, t) + quadBlock(s, t, base))]
    .concat(s.perArea.filter(a => a.key).map(a => wrap(hdr(`Disb KPR AREA ${a.key} / ${a.name}`) + `<div class="band">AREA ${a.key}/${a.name}</div>` + rmTable(a.rms, a, t)))),
  trend: (D) => trendHtml(D),
  belum: (s, t) => { const g = {}; s.perRM.filter(r => r.deb === 0).forEach(r => (g[r.kanca] = g[r.kanca] || []).push(r)); return wrap(hdr(`RM Belum Real posisi ${tglPanjang(t)}`) + Object.entries(g).sort().map(([k, l]) => `<h3 style="margin:12px 16px 4px;color:#17589b">${esc(k)} (${l.length})</h3><table class="t" style="width:calc(100% - 32px);margin:0 16px;table-layout:fixed"><colgroup><col style="width:75%"><col style="width:25%"></colgroup>${l.map((r, i) => `<tr class="${i % 2 ? 'alt' : ''}"><td class="l">${esc(r.full)}</td><td>${I(r.target || 0)}</td></tr>`).join('')}</table>`).join('') || '<p style="margin:16px">Semua RM sudah realisasi.</p>'); },
};
const api = { BULAN, nf, rp, pct, tglPanjang, tglPendek, dmy, fromDmy, esc, JENIS, parseText, parseNumber, kprsMultiple, summarize, trendData, baseline, kuadran, caption1, caption2, html, CSS: CSS + TREND_CSS, PRINT_CSS, setAssets, AREA_BY_KANCA };
if (typeof module !== 'undefined') module.exports = api; else root.L = api;
})(typeof window !== 'undefined' ? window : globalThis);
