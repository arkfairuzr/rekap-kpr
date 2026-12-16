const $ = id => document.getElementById(id);
const { nf, rp, dmy, esc, BULAN } = L;
L.setAssets({ dan: new URL('assets/danantara.png', location.href).href, bri: new URL('assets/bri_kpr.png', location.href).href });
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const HEAD = ['BLN', 'THN', 'Tanggal', 'Nama RM', 'Plafon', 'Deb', 'Jenis', 'kanca', 'Nama RM full'];
let token = null, tokenClient, SID = localStorage.getItem('sid') || window.APP_CONFIG.spreadsheetId || '', pendingRej = null, sheetIds = {};
let S = { rows: [], roster: [], cfg: { targetTotal: 88400 } }, prevRows = [];
const today = new Date().toISOString().slice(0, 10);

// ---------- Google auth & Sheets ----------
function getToken(prompt = '') {
  return new Promise((res, rej) => {
    if (!window.google?.accounts) return rej(new Error('Library Google belum termuat, coba lagi'));
    const cid = window.APP_CONFIG.clientId;
    if (!cid || cid.startsWith('ISI_')) return rej(new Error('Client ID belum diisi di config.js'));
    tokenClient = tokenClient || google.accounts.oauth2.initTokenClient({ client_id: cid, scope: SCOPE, callback: () => {}, error_callback: e => pendingRej && pendingRej(new Error(e.type || 'login_gagal')) });
    pendingRej = rej; const t = setTimeout(() => rej(new Error('timeout')), prompt === '' ? 8000 : 120000);
    tokenClient.callback = r => { clearTimeout(t); r.error ? rej(new Error(r.error)) : (token = r.access_token, res(token)); };
    tokenClient.requestAccessToken({ prompt });
  });
}
async function sheets(path, opt = {}, retry = true) {
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SID}${path}`, { ...opt, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } });
  if (r.status === 401 && retry) { await getToken(''); return sheets(path, opt, false); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || r.status);
  return j;
}
const enc = encodeURIComponent;
const put = (range, values) => sheets(`/values/${enc(range)}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values }) });

async function start(prompt) {
  await getToken(prompt); localStorage.setItem('sid', SID);
  await initSheets(); $('gate').classList.add('hide'); $('app').classList.remove('hide'); $('nav').classList.remove('hide'); $('who').textContent = 'Terhubung ke Google Sheets';
  await load();
}
async function connect() {
  const id = $('sid').value.trim().replace(/.*\/d\/([^/]+).*/, '$1');
  if (!id) return ($('gmsg').innerHTML = '<span class=err>Isi ID spreadsheet</span>');
  try { $('gmsg').textContent = 'Menghubungkan…'; SID = id; await start('consent'); } catch (e) { $('gmsg').innerHTML = `<span class=err>${esc(e.message)}</span>`; }
}
// Masuk otomatis bila spreadsheet sudah diketahui dan izin Google pernah diberikan; kalau gagal, tampilkan tombol masuk.
async function autoStart() {
  if (!SID) return;
  $('sidrow').classList.add('hide'); $('gmsg').textContent = 'Menghubungkan otomatis…';
  for (let n = 0; n < 40 && !window.google?.accounts; n++) await new Promise(r => setTimeout(r, 150));
  try { await start(''); } catch (e) {
    $('gmsg').innerHTML = '<span class=note>Klik tombol untuk masuk dengan Google.</span> <a href="#" onclick="$(\'sid\').classList.remove(\'hide\');return false">Ganti spreadsheet</a>';
    $('sidrow').classList.remove('hide'); $('sid').classList.add('hide');
  }
}
async function initSheets() {
  const meta = await sheets('?fields=sheets.properties');
  const have = Object.fromEntries(meta.sheets.map(s => [s.properties.title, s.properties.sheetId]));
  const need = ['Database', 'Roster', 'Config'].filter(t => !(t in have));
  if (need.length) await sheets(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: need.map(title => ({ addSheet: { properties: { title } } })) }) });
  const meta2 = await sheets('?fields=sheets.properties'); sheetIds = Object.fromEntries(meta2.sheets.map(s => [s.properties.title, s.properties.sheetId]));
  const h = await sheets(`/values/${enc('Database!A1:I1')}`);
  if (!h.values) await put('Database!A1:I1', [HEAD]);
  const r = await sheets(`/values/${enc('Roster!A1:F2')}`);
  if (!r.values && window.ROSTER_SEED.length) await saveRosterSheet(window.ROSTER_SEED);
  const c = await sheets(`/values/${enc('Config!A1:B1')}`);
  if (!c.values) await put('Config!A1:B1', [['targetTotal', 88400]]);
}
async function readAll() {
  const [d, r, c] = await Promise.all([sheets(`/values/${enc('Database!A2:I')}?valueRenderOption=UNFORMATTED_VALUE`), sheets(`/values/${enc('Roster!A2:F')}?valueRenderOption=UNFORMATTED_VALUE`), sheets(`/values/${enc('Config!A1:B1')}?valueRenderOption=UNFORMATTED_VALUE`)]);
  const rows = (d.values || []).map((v, i) => ({ row: i + 2, m: +v[0], y: +v[1], tanggal: L.fromDmy(v[2]), rm: String(v[3] ?? ''), plafon: +v[4] || 0, deb: +v[5] || 0, jenis: v[6] || '', kanca: v[7] || '', full: v[8] || '' })).filter(x => x.rm && x.tanggal.length === 10);
  const roster = (r.values || []).map(v => ({ short: v[0], full: v[1] || '', kanca: v[2] || '', area: v[3] || '', target: +v[4] || 0, aktif: v[5] !== false && v[5] !== 'FALSE' }));
  return { rows, roster, cfg: { targetTotal: +(c.values?.[0]?.[1]) || 88400 } };
}
const rowVals = r => [r.m, r.y, dmy(r.tanggal), r.rm, r.plafon, r.deb, r.jenis, r.kanca, r.full];
const saveRosterSheet = async ro => { await sheets(`/values/${enc('Roster!A:F')}:clear`, { method: 'POST', body: '{}' }); await put('Roster!A1', [['short', 'full', 'kanca', 'area', 'target', 'aktif'], ...ro.map(r => [r.short, r.full, r.kanca, r.area || '', r.target || 0, r.aktif !== false])]); };

// ---------- UI ----------
const TABS = { input: 'Catat', ring: 'Ringkasan', rekap: 'Rekap', roster: 'Roster', db: 'Database' };
$('nav').innerHTML = Object.entries(TABS).map(([k, v]) => `<button data-t="${k}" onclick="tab('${k}')">${v}</button>`).join('');
function tab(k) { Object.keys(TABS).forEach(t => $('t-' + t).classList.toggle('hide', t !== k)); document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.t === k)); }
$('tgl').value = $('rtgl').value = today; $('bln').value = today.slice(0, 7); $('bln').onchange = renderRing; $('sid').value = SID;
tab('input');
autoStart();
const monthRows = () => { const [y, m] = $('bln').value.split('-').map(Number); return S.rows.filter(r => r.y === y && r.m === m); };
async function load() { S = await readAll(); renderRing(); drawRoster(); }
function renderRing() {
  const s = L.summarize(monthRows(), S.roster);
  $('kpi').innerHTML = `<div><b>${rp(s.os)}</b>Disburse</div><div><b>${s.deb}</b>Debitur</div><div><b>${nf(s.pct)}%</b>dari ${rp(s.target)}</div><div><b>${s.kuadran.join(' / ')}</b>K1 / K2 / K3 / K4</div>`;
  let c = 0; $('hari').innerHTML = '<table><tr><th>Tanggal</th><th class=r>Baris</th><th class=r>Deb</th><th class=r>Disburse</th><th class=r>Kumulatif</th></tr>' + Object.entries(s.harian).sort().map(([d, h]) => { c += h.os; return `<tr><td>${dmy(d)}</td><td class=r>${h.baris}</td><td class=r>${h.deb}</td><td class=r>${rp(h.os)}</td><td class=r>${rp(c)}</td></tr>`; }).join('') + '</table>';
  $('ent').innerHTML = '<table><tr><th>Tanggal</th><th>RM</th><th>Jenis</th><th class=r>Plafon</th><th class=r>Deb</th><th></th></tr>' + [...monthRows()].reverse().map(e => `<tr><td>${dmy(e.tanggal)}</td><td>${esc(e.rm)}</td><td>${esc(e.jenis)}</td><td class=r>${rp(e.plafon)}</td><td class=r>${e.deb}</td><td><button class=s onclick="del(${e.row})">Hapus</button></td></tr>`).join('') + '</table>';
}
async function del(row) {
  if (!confirm('Hapus entri ini dari spreadsheet?')) return;
  await load(); // pastikan nomor baris terbaru
  await sheets(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ deleteDimension: { range: { sheetId: sheetIds.Database, dimension: 'ROWS', startIndex: row - 1, endIndex: row } } }] }) });
  await load();
}
let rows = [];
const rmOpts = sel => '<option value="">-- pilih --</option>' + S.roster.filter(r => r.aktif !== false).map(r => `<option ${r.short === sel ? 'selected' : ''}>${esc(r.short)}</option>`).join('');
function drawPrev() {
  $('ptab').innerHTML = '<tr><th>RM</th><th>Jenis</th><th>Plafon (Jt)</th><th>Deb</th><th>Catatan</th><th></th></tr>' + rows.map((r, i) => `<tr><td><select onchange="rows[${i}].rm=this.value">${rmOpts(r.rm)}</select></td><td><select onchange="rows[${i}].jenis=this.value"><option value="">--</option>${L.JENIS.map(j => `<option ${j === r.jenis ? 'selected' : ''}>${esc(j)}</option>`).join('')}</select></td><td><input type=number step=0.01 value="${r.plafon ?? ''}" onchange="rows[${i}].plafon=+this.value"></td><td><input type=number style="width:70px" value="${r.deb ?? ''}" onchange="rows[${i}].deb=+this.value"></td><td class="${r.ok ? 'ok' : 'warn'}">${esc((r.catatan || []).join('; '))}</td><td><button class=s onclick="rows.splice(${i},1);drawPrev()">×</button></td></tr>`).join('');
  $('prev').classList.toggle('hide', !rows.length);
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
    await sheets(`/values/${enc('Database!A1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { method: 'POST', body: JSON.stringify({ values: out }) });
    await load(); const s = L.summarize(S.rows.filter(r => r.y === y && r.m === m), S.roster, t), h = s.harian[t] || { deb: 0, os: 0 };
    $('msg').innerHTML = `<span class=ok>Tercatat ${out.length} baris. Total ${dmy(t)}: ${h.deb} Deb, ${rp(h.os)}. Kumulatif ${BULAN[m - 1]}: ${s.deb} Deb, ${rp(s.os)} (${nf(s.pct)}% dari target).</span>`;
    rows = []; $('txt').value = ''; drawPrev();
  } catch (e) { $('msg').innerHTML = `<span class=err>${esc(e.message)}</span>`; }
}

// ---------- Rekap: PNG via html2canvas, PDF via cetak ----------
async function toCanvas(inner) {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-9999px;top:0;width:1000px;background:#fff';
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
async function saveRoster() { S.cfg.targetTotal = +$('tt').value; await saveRosterSheet(S.roster); await put('Config!A1:B1', [['targetTotal', S.cfg.targetTotal]]); drawRoster(); alert('Roster tersimpan di spreadsheet'); }

// ---------- xlsx ----------
async function imp() {
  const f = $('imp').files[0]; if (!f) return;
  try {
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true }), ws = wb.Sheets.Database || wb.Sheets[wb.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true }).slice(1).filter(v => v[3]);
    await load(); const key = r => [r.tanggal, r.rm, r.plafon, r.deb, r.jenis].join('|'), have = new Set(S.rows.map(key)), add = [];
    for (const v of data) {
      const d = v[2] instanceof Date ? new Date(v[2].getTime() - v[2].getTimezoneOffset() * 6e4) : new Date(v[2]);
      const r = { m: +v[0], y: +v[1], tanggal: d.toISOString().slice(0, 10), rm: String(v[3]), plafon: +v[4], deb: +v[5], jenis: v[6], kanca: v[7], full: v[8] };
      if (!have.has(key(r))) add.push(rowVals(r));
    }
    if (add.length) await sheets(`/values/${enc('Database!A1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { method: 'POST', body: JSON.stringify({ values: add }) });
    $('imsg').innerHTML = ` <span class=ok>${add.length} baris ditambahkan, ${data.length - add.length} dilewati (sudah ada)</span>`; await load();
  } catch (e) { $('imsg').innerHTML = ` <span class=err>${esc(e.message)}</span>`; }
}
function expXlsx() {
  const [y, m] = $('bln').value.split('-').map(Number), rs = S.rows.filter(r => r.y === y && r.m === m);
  const ws = XLSX.utils.aoa_to_sheet([HEAD, ...rs.map(r => [r.m, r.y, dmy(r.tanggal), r.rm, r.plafon, r.deb, r.jenis, r.kanca, r.full])]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Database'); XLSX.writeFile(wb, `Database_${BULAN[m - 1]}_${y}.xlsx`);
}
