const $ = id => document.getElementById(id);
const { nf, rp, dmy, esc, BULAN } = L;
L.setAssets({ dan: new URL('assets/danantara.png', location.href).href, bri: new URL('assets/bri_kpr.png', location.href).href });
const HEAD = ['BLN', 'THN', 'Tanggal', 'Nama RM', 'Plafon', 'Deb', 'Jenis', 'kanca', 'Nama RM full'];
let S = { rows: [], roster: [], cfg: { targetTotal: 88400 } }, prevRows = [];
const today = new Date().toISOString().slice(0, 10);

// ---------- Backend: Google Apps Script milik pemilik spreadsheet ----------
let tokenDummy = null;
async function gas(action, payload = {}) {
  const url = window.APP_CONFIG.scriptUrl, key = window.APP_CONFIG.key;
  if (!url) throw new Error('scriptUrl belum diisi di config.js (lihat SETUP_APPS_SCRIPT.md)');
  const r = await fetch(url, { method: 'POST', body: JSON.stringify({ action, key, ...payload }) }); // text/plain: tanpa preflight CORS
  const j = await r.json().catch(() => { throw new Error('Respons backend tidak terbaca (cek deploy Apps Script)'); });
  if (j.error) throw new Error(j.error);
  return j;
}
async function readAll() {
  const j = await gas('read');
  const rows = j.rows.map((v, i) => ({ row: i + 2, m: +v[0], y: +v[1], tanggal: L.fromDmy(v[2]), rm: String(v[3] ?? ''), plafon: +v[4] || 0, deb: +v[5] || 0, jenis: v[6] || '', kanca: v[7] || '', full: v[8] || '' })).filter(x => x.rm && x.tanggal.length === 10);
  const roster = j.roster.filter(v => v[0]).map(v => ({ short: v[0], full: v[1] || '', kanca: v[2] || '', area: v[3] || '', target: +v[4] || 0, aktif: v[5] !== false && v[5] !== 'FALSE' }));
  const dt = v => { const s = String(v ?? ''); return /^\d\d\/\d\d\/\d{4}$/.test(s) ? L.fromDmy(s) : s.slice(0, 10); }, kd = v => +String(v).replace(/,/g, '') || 0;
  const pos = (j.pos || []).filter(v => v[0] !== '').map(v => ({ kode: kd(v[0]), tanggal: dt(v[1]), produk: String(v[2] || ''), deb: +v[3] || 0, os: +v[4] || 0 }));
  const rka = (j.rka || []).filter(v => v[0] !== '').map(v => ({ kode: kd(v[0]), tanggal: dt(v[1]), kanca: String(v[2] || '').trim(), deb: +v[3] || 0, os: +v[4] || 0 }));
  return { rows, roster, pos, rka, cfg: { targetTotal: j.targetTotal || 88400 } };
}
const rowVals = r => [r.m, r.y, dmy(r.tanggal), r.rm, r.plafon, r.deb, r.jenis, r.kanca, r.full];
const appendRows = async values => { for (let i = 0; i < values.length; i += 200) await gas('append', { values: values.slice(i, i + 200) }); };
const saveRosterSheet = ro => gas('saveRoster', { values: ro.map(r => [r.short, r.full, r.kanca, r.area || '', r.target || 0, r.aktif !== false]) });
async function enter() {
  try { $('gmsg').textContent = 'Memuat…'; await load(); $('gate').classList.add('hide'); $('app').classList.remove('hide'); $('nav').classList.remove('hide'); $('who').textContent = 'Data: Google Sheets'; }
  catch (e) { $('gmsg').innerHTML = `<span class=err>${esc(e.message)}</span>`; }
}

// ---------- UI ----------
const TABS = { input: 'Catat', ring: 'Ringkasan', rekap: 'Rekap', nett: 'Disburse Nett Realisasi Harian', roster: 'Roster', db: 'Database' };
$('nav').innerHTML = Object.entries(TABS).map(([k, v]) => `<button data-t="${k}" onclick="tab('${k}')">${v}</button>`).join('');
function tab(k) { Object.keys(TABS).forEach(t => $('t-' + t).classList.toggle('hide', t !== k)); document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.t === k)); }
$('tgl').value = $('rtgl').value = $('ntgl').value = today; $('bln').value = today.slice(0, 7); $('bln').onchange = () => { if ($('rdate').value && $('rdate').value.slice(0, 7) !== $('bln').value) $('rdate').value = ''; renderRing(); };
$('rdate').onchange = () => { if ($('rdate').value) $('bln').value = $('rdate').value.slice(0, 7); renderRing(); }; 
tab('input');
const upto = () => $('rdate').value || null;
const monthRows = () => { const [y, m] = $('bln').value.split('-').map(Number); return S.rows.filter(r => r.y === y && r.m === m); };
async function load() { S = await readAll(); renderRing(); drawRoster(); }
function renderRing() {
  const u = upto(), s = L.summarize(monthRows(), S.roster, u), hd = u ? s.harian[u] : null;
  $('rinfo').textContent = u ? `Posisi s.d ${dmy(u)}` + (hd ? ` · hari itu: ${hd.deb} Deb, ${rp(hd.os)}` : ' · tidak ada entri hari itu') : '';
  $('kpi').innerHTML = `<div><b>${rp(s.os)}</b>Disburse</div><div><b>${s.deb}</b>Debitur</div><div><b>${nf(s.pct)}%</b>dari ${rp(s.target)}</div><div><b>${s.kuadran.join(' / ')}</b>K1 / K2 / K3 / K4</div>`;
  let c = 0; $('hari').innerHTML = '<table><tr><th>Tanggal</th><th class=r>Baris</th><th class=r>Deb</th><th class=r>Disburse</th><th class=r>Kumulatif</th></tr>' + Object.entries(s.harian).sort().map(([d, h]) => { c += h.os; return `<tr><td>${dmy(d)}</td><td class=r>${h.baris}</td><td class=r>${h.deb}</td><td class=r>${rp(h.os)}</td><td class=r>${rp(c)}</td></tr>`; }).join('') + '</table>';
  $('ent').innerHTML = '<table><tr><th>Tanggal</th><th>RM</th><th>Jenis</th><th class=r>Plafon</th><th class=r>Deb</th><th></th></tr>' + [...monthRows().filter(e => !u || e.tanggal <= u)].reverse().map(e => `<tr><td>${dmy(e.tanggal)}</td><td>${esc(e.rm)}</td><td>${esc(e.jenis)}</td><td class=r>${rp(e.plafon)}</td><td class=r>${e.deb}</td><td><button class=s onclick="del(${e.row})">Hapus</button></td></tr>`).join('') + '</table>';
}
async function del(row) {
  if (!confirm('Hapus entri ini dari spreadsheet?')) return;
  await load(); // pastikan nomor baris terbaru
  await gas('delete', { row });
  await load();
}
let rows = [];
const rmOpts = sel => '<option value="">-- pilih --</option>' + S.roster.filter(r => r.aktif !== false).map(r => `<option ${r.short === sel ? 'selected' : ''}>${esc(r.short)}</option>`).join('');
function drawPrev() {
  $('ptab').innerHTML = '<tr><th>RM</th><th>Jenis</th><th>Plafon (Jt)</th><th>Deb</th><th>Catatan</th><th></th></tr>' + rows.map((r, i) => `<tr><td><select onchange="rows[${i}].rm=this.value">${rmOpts(r.rm)}</select></td><td><select onchange="rows[${i}].jenis=this.value"><option value="">--</option>${L.JENIS.map(j => `<option ${j === r.jenis ? 'selected' : ''}>${esc(j)}</option>`).join('')}</select></td><td><input type=number step=0.01 value="${r.plafon ?? ''}" oninput="rows[${i}].plafon=+this.value;updTot()"></td><td><input type=number style="width:70px" value="${r.deb ?? ''}" oninput="rows[${i}].deb=+this.value;updTot()"></td><td class="${r.ok ? 'ok' : 'warn'}">${esc((r.catatan || []).join('; '))}</td><td><button class=s onclick="rows.splice(${i},1);drawPrev()">×</button></td></tr>`).join('') +
    '<tr style="background:#eef2f7;font-weight:700"><td colspan=2 class=r>Total <span id=pn></span></td><td id=ptp></td><td id=ptd></td><td colspan=2></td></tr>';
  updTot();
  $('prev').classList.toggle('hide', !rows.length);
}
function updTot() {
  const p = rows.reduce((s, r) => s + (+r.plafon || 0), 0), d = rows.reduce((s, r) => s + (+r.deb || 0), 0);
  if (!$('ptp')) return;
  $('pn').textContent = `(${rows.length} baris)`; $('ptp').textContent = `Rp${nf(p)} Jt${p >= 1000 ? ' = ' + rp(p) : ''}`; $('ptd').textContent = d;
}
function doParse() { rows = L.parseText($('txt').value, S.roster); drawPrev(); $('msg').textContent = ''; }
function addRow() { rows.push({ rm: '', jenis: '', plafon: null, deb: 1, catatan: [] }); drawPrev(); }
async function save() {
  if (rows.some(r => !r.rm || !r.jenis || !r.plafon || !r.deb)) return ($('msg').innerHTML = '<span class=err>Lengkapi RM, jenis, plafon, Deb di semua baris.</span>');
  try {
    await load(); const t = $('tgl').value, [y, m] = t.split('-').map(Number), out = [];
    for (const it of rows) {
      const ro = S.roster.find(r => r.short === it.rm);
      // Nama/kanca/nama lengkap disalin dari baris terakhir RM itu (bulan ini, lalu bulan lalu)
      const last = [...S.rows].reverse().find(r => r.rm === it.rm);
      out.push(rowVals({ m, y, tanggal: t, rm: it.rm, plafon: +it.plafon, deb: +it.deb, jenis: it.jenis, kanca: last?.kanca || ro.kanca, full: last?.full || ro.full }));
    }
    await appendRows(out);
    await load(); const s = L.summarize(S.rows.filter(r => r.y === y && r.m === m), S.roster, t), h = s.harian[t] || { deb: 0, os: 0 };
    $('msg').innerHTML = `<span class=ok>Tercatat ${out.length} baris. Total ${dmy(t)}: ${h.deb} Deb, ${rp(h.os)}. Kumulatif ${BULAN[m - 1]}: ${s.deb} Deb, ${rp(s.os)} (${nf(s.pct)}% dari target).</span>`;
    rows = []; $('txt').value = ''; drawPrev();
  } catch (e) { $('msg').innerHTML = `<span class=err>${esc(e.message)}</span>`; }
}

// ---------- Rekap: PNG via html2canvas, PDF via cetak ----------
async function toCanvas(inner) {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-9999px;top:0;width:max-content;background:#fff';
  box.innerHTML = `<style>${L.CSS}</style>${inner}`; document.body.appendChild(box);
  await document.fonts.ready; await Promise.all([...box.querySelectorAll('img')].map(im => im.decode().catch(() => {})));
  const c = await html2canvas(box.querySelector('.wrap'), { scale: 2, backgroundColor: '#fff', useCORS: true }); box.remove(); return c;
}
const toPng = async inner => (await toCanvas(inner)).toDataURL('image/png');
const ctx = t => { const [y, m] = t.split('-').map(Number); const all = S.rows; return { y, m, s: L.summarize(all.filter(r => r.y === y && r.m === m), S.roster, t), base: L.baseline(all, S.roster, y, m) }; };
let lastPdf = null;
async function rekap() {
  const t = $('rtgl').value; $('rb').disabled = true; $('rmsg').textContent = 'Membangun…';
  try {
    await load(); const { y, m, s, base } = ctx(t), n = L.tglPendek(t), warn = [];
    if (Math.abs(s.target - S.cfg.targetTotal) > 0.005) warn.push(`Total target roster ${rp(s.target)} ≠ ${rp(S.cfg.targetTotal)}. Cek tab Roster.`);
    if (!base) warn.push('Data bulan sebelumnya tidak ada di spreadsheet, perbandingan kuadran dilewati.');
    const p1 = await toPng(L.html.kanca(s, t)), p2 = await toPng(L.html.produktif(s, t));
    const pdfName = `Disb_KPR_posisi_${n.replace(BULAN[m - 1], '_' + BULAN[m - 1])}_${y}.pdf`;
    lastPdf = { name: pdfName, pages: await Promise.all(L.html.sections(s, t, base).map(toCanvas)) };
    const c1 = L.caption1(s, t, new Date()), c2 = L.caption2(s, t, base);
    $('rout').innerHTML = (warn.length ? `<p class=warn>${warn.map(esc).join('<br>')}</p>` : '') +
      `<h2>File</h2><div class=row><button class=p onclick="makePdf()">Unduh PDF (5 halaman)</button><a href="${p1}" download="Rekap_All_Kantor_Cabang_${n}.png"><button class=s>PNG Rekap Kantor Cabang</button></a><a href="${p2}" download="Produktivitas_RM_KPR_All_BO_Medan_${n}.png"><button class=s>PNG Produktivitas RM</button></a></div>` +
      `<img class=pv src="${p1}"><img class=pv src="${p2}">` +
      [c1, c2].map((c, i) => `<h2 style="margin-top:14px">Caption ${i + 1} <button class=s onclick="navigator.clipboard.writeText(this.parentElement.nextElementSibling.textContent)">Salin</button></h2><pre>${esc(c)}</pre>`).join('');
    $('rmsg').textContent = '';
  } catch (e) { $('rmsg').innerHTML = `<span class=err>${esc(e.message)}</span>`; }
  $('rb').disabled = false;
}
// ---------- Tempel data posisi & RKA (disimpan ke spreadsheet; data kunci sama ditimpa) ----------
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12 };
const N = s => (s == null || s === '' || s === '-' ? 0 : Number(String(s).replace(/,/g, '')) || 0);
const pad = n => String(n).padStart(2, '0');
function parsePos(text) {
  const m = new Map(), re = /^(\d[\d,]*)\s+(\d{1,2})[ \-\/]([A-Za-z]{3})[a-z]*[ \-\/](\d{2,4})\s+(\S+)\s+(-|[\d,.]+)\s+(-|[\d,.]+)$/;
  let bad = 0;
  text.split(/\r?\n/).map(l => l.replace(/\t/g, ' ').trim()).filter(Boolean).forEach(l => {
    const x = re.exec(l); if (!x || !MON[x[3].toLowerCase()]) { bad++; return; }
    const y = +x[4] < 100 ? 2000 + +x[4] : +x[4], tgl = `${y}-${pad(MON[x[3].toLowerCase()])}-${pad(x[2])}`, kode = N(x[1]);
    m.set(`${kode}|${tgl}|${x[5]}`, [kode, tgl, x[5], N(x[6]), N(x[7])]);
  });
  return { rows: [...m.values()], bad };
}
function parseRka(text) {
  const m = new Map(), re = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d[\d,]*)\s+(.+?)(?:\s+(-|[\d,.]+))?\s+(-|[\d,.]+)$/;
  let bad = 0;
  text.split(/\r?\n/).map(l => l.replace(/\t/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).forEach(l => {
    const x = re.exec(l); if (!x) { bad++; return; }
    const tgl = `${x[3]}-${pad(x[1])}-${pad(x[2])}`, kode = N(x[4]);
    m.set(`${kode}|${tgl}`, [kode, tgl, x[5].trim(), N(x[6]), N(x[7])]);
  });
  return { rows: [...m.values()], bad };
}
async function savePaste(kind) {
  const pos = kind === 'pos', box = $(pos ? 'ppos' : 'prka'), msg = $(pos ? 'pposmsg' : 'prkamsg');
  const { rows, bad } = (pos ? parsePos : parseRka)(box.value);
  if (!rows.length) { msg.innerHTML = '<span class=err>Tidak ada baris yang terbaca. Cek formatnya.</span>'; return; }
  msg.textContent = 'Menyimpan…';
  try {
    await gas(pos ? 'savePos' : 'saveRka', { values: rows });
    const key = r => (pos ? `${r.kode}|${r.tanggal}|${r.produk}` : `${r.kode}|${r.tanggal}`), arr = pos ? S.pos : S.rka;
    rows.forEach(v => { const o = pos ? { kode: v[0], tanggal: v[1], produk: v[2], deb: v[3], os: v[4] } : { kode: v[0], tanggal: v[1], kanca: v[2], deb: v[3], os: v[4] }, i = arr.findIndex(r => key(r) === key(o)); if (i < 0) arr.push(o); else arr[i] = o; });
    const dates = [...new Set(rows.map(v => dmy(v[1])))].join(', ');
    msg.innerHTML = `<span class=ok>${rows.length} baris ${pos ? 'posisi' : 'RKA'} tersimpan (${dates}). Data lama dengan tanggal yang sama ditimpa.</span>` + (bad ? ` <span class=warn>${bad} baris dilewati karena formatnya tidak cocok.</span>` : '');
    box.value = '';
  } catch (e) { msg.innerHTML = `<span class=err>${esc(e.message)}${/tidak dikenal/i.test(e.message) ? ' — perbarui kode Apps Script dulu (lihat SETUP_APPS_SCRIPT.md)' : ''}</span>`; }
}
let lastNett = null;
async function nett() {
  const t = $('ntgl').value; if (!t) { $('nmsg').innerHTML = '<span class=err>Pilih tanggal.</span>'; return; }
  $('nb').disabled = true; $('nmsg').textContent = 'Membangun…';
  try {
    await load(); const D = L.trendData(S.rows, S.roster, t, $('ncmp').value || null, S.pos, S.rka), c = await toCanvas(L.html.trend(D)), png = c.toDataURL('image/png'), n = L.tglPendek(t).replace(/ /g, '_');
    lastNett = { name: `Disburse_Nett_Realisasi_Harian_${n}.pdf`, pages: [c] };
    $('nout').innerHTML = `<div class=row style="margin:10px 0"><button class=p onclick="lastPdf=lastNett;makePdf()">Unduh PDF</button><a href="${png}" download="Disburse_Nett_Realisasi_Harian_${n}.png"><button class=s>Unduh PNG</button></a></div><img class=pv src="${png}">`;
    const ri = D.rkaInfo; $('nmsg').innerHTML = !ri.posDate || !ri.rkaDate ? `<span class=warn>Kolom RKA kosong: ${!ri.posDate ? 'belum ada data posisi sampai ' + dmy(t) : 'belum ada data RKA bulan ini'}.</span>` : `<span class=note>Posisi OS memakai data ${dmy(ri.posDate)}; RKA ${dmy(ri.rkaDate)}.</span>`;
  } catch (e) { $('nmsg').innerHTML = `<span class=err>${esc(e.message)}</span>`; }
  $('nb').disabled = false;
}
function makePdf() {
  const { jsPDF } = window.jspdf, pg = lastPdf.pages; let doc;
  pg.forEach((c, i) => { const w = c.width / 2, h = c.height / 2, o = w > h ? 'l' : 'p'; if (!i) doc = new jsPDF({ unit: 'px', format: [w, h], orientation: o, hotfixes: ['px_scaling'] }); else doc.addPage([w, h], o); doc.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, w, h); });
  doc.save(lastPdf.name);
}
async function belum() {
  await load(); const t = $('rtgl').value, { s } = ctx(t), u = await toPng(L.html.belum(s, t));
  $('rout').insertAdjacentHTML('afterbegin', `<h2>RM Belum Real</h2><a href="${u}" download="RM_Belum_Real_${L.tglPendek(t)}.png"><button class=s>Unduh PNG</button></a><img class=pv src="${u}">`);
}

// ---------- Roster ----------
function drawRoster() {
  $('tt').value = S.cfg.targetTotal;
  const t = S.roster.reduce((s, r) => s + (r.aktif === false ? 0 : +r.target || 0), 0), ok = Math.abs(t - S.cfg.targetTotal) < 0.005;
  $('rsum').innerHTML = `<b class="${ok ? 'ok' : 'err'}">Total target ${nf(t)} ${ok ? '✓' : '≠ ' + nf(S.cfg.targetTotal)}</b> · ${S.roster.filter(r => r.aktif !== false).length} RM aktif`;
  $('rtab').innerHTML = '<tr><th>Nama singkat</th><th>Nama lengkap</th><th>Kanca</th><th>Area</th><th>Target (Jt)</th><th>Aktif</th></tr>' + S.roster.map((r, i) => `<tr>${['short', 'full', 'kanca', 'area'].map(k => `<td><input value="${esc(r[k])}" onchange="S.roster[${i}].${k}=this.value"></td>`).join('')}<td><input type=number value="${r.target || 0}" onchange="S.roster[${i}].target=+this.value;drawRoster()"></td><td><input type=checkbox ${r.aktif !== false ? 'checked' : ''} onchange="S.roster[${i}].aktif=this.checked;drawRoster()"></td></tr>`).join('');
}
const KODE = { 'KC Medan Iskandar Muda': 'ISMU', 'KC Medan Putri Hijau': 'MPH', 'KC Medan Sisingamangaraja': 'SMRaja', 'KC Pematang Siantar': 'Siantar', 'KC Lubuk Pakam': 'Pakam', 'KC Rantau Prapat': 'Prapat', 'KC Gunung Sitoli': 'Gunsit', 'KC Tebing Tinggi': 'Tebing' };
// Tempel dari Excel: kolom KANCA, NAMA LENGKAP, TARGET (dipisah tab atau 2+ spasi)
function pasteRoster() {
  const out = [], bad = [];
  for (const line of $('rpaste').value.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const p = line.trim().split(/\t+|\s{2,}/).map(x => x.trim()).filter(Boolean);
    const target = Number((p[2] || '').replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'));
    if (p.length < 3 || !p[0].startsWith('KC') || !(target >= 0)) { bad.push(line.trim()); continue; }
    const old = S.roster.find(r => r.full === p[1]);
    const w = p[1].split(' '), first = (w[0].length <= 2 && w[1]) ? w[1] : w[0], kode = KODE[p[0]] || p[0].replace(/^KC\s+/, '');
    out.push({ short: old?.short || `${first} (${kode})`, full: p[1], kanca: p[0], area: '', target, aktif: true });
  }
  if (bad.length) return alert('Baris tidak terbaca:\n' + bad.join('\n'));
  S.roster = out; drawRoster(); $('rpaste').value = '';
}
const addRM = () => { S.roster.push({ short: 'Nama (Kode)', full: '', kanca: 'KC ', area: '', target: 0, aktif: true }); drawRoster(); };
async function saveRoster() { S.cfg.targetTotal = +$('tt').value; await saveRosterSheet(S.roster); await gas('setTarget', { value: S.cfg.targetTotal }); drawRoster(); alert('Roster tersimpan di spreadsheet'); }

// ---------- xlsx ----------
// Tanggal dari Excel bisa berupa Date, angka serial, teks dd/mm/yyyy, atau yyyy-mm-dd. Selain itu (atau sebelum 2000) ditolak.
function tglImpor(v) {
  let t = '';
  if (v instanceof Date) t = new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  else if (typeof v === 'number' && v > 36526 && v < 73051) t = new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(String(v).trim())) t = L.fromDmy(String(v).trim());
  else if (/^\d{4}-\d\d-\d\d/.test(String(v))) t = String(v).slice(0, 10);
  return t >= '2000' ? t : '';
}
async function imp() {
  const f = $('imp').files[0]; if (!f) return;
  try {
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true }), ws = wb.Sheets.Database || wb.Sheets[wb.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true }).slice(1).filter(v => v[3]);
    await load(); const key = r => [r.tanggal, r.rm, r.plafon, r.deb, r.jenis].join('|'), have = new Set(S.rows.map(key)), add = [];
    for (const v of data) {
      const tanggal = tglImpor(v[2]);
      if (!tanggal) throw new Error(`Tanggal tidak terbaca: "${v[2] ?? ''}" (${v[3]})`);
      const r = { m: +v[0], y: +v[1], tanggal, rm: String(v[3]), plafon: +v[4], deb: +v[5], jenis: v[6], kanca: v[7], full: v[8] };
      if (!have.has(key(r))) add.push(rowVals(r));
    }
    if (add.length) await appendRows(add);
    $('imsg').innerHTML = ` <span class=ok>${add.length} baris ditambahkan, ${data.length - add.length} dilewati (sudah ada)</span>`; await load();
  } catch (e) { $('imsg').innerHTML = ` <span class=err>${esc(e.message)}</span>`; }
}
function expXlsx() {
  const [y, m] = $('bln').value.split('-').map(Number), rs = S.rows.filter(r => r.y === y && r.m === m);
  const ws = XLSX.utils.aoa_to_sheet([HEAD, ...rs.map(r => [r.m, r.y, dmy(r.tanggal), r.rm, r.plafon, r.deb, r.jenis, r.kanca, r.full])]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Database'); XLSX.writeFile(wb, `Database_${BULAN[m - 1]}_${y}.xlsx`);
}
