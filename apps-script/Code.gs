/**
 * Backend Rekap KPR. Tempel di spreadsheet: Extensions -> Apps Script.
 * Deploy -> New deployment -> Web app -> Execute as: Me, Who has access: Anyone.
 * RAHASIA: biarkan kosong = terbuka untuk siapa pun yang punya link. (Menutup akses yang sungguhan butuh
 * kolom password di aplikasi; jangan menaruh kunci di docs/config.js karena repo itu publik.)
 */
const RAHASIA = ''; // kosong = terbuka untuk siapa pun yang punya link
const HEAD = { Database: ['BLN', 'THN', 'Tanggal', 'Nama RM', 'Plafon', 'Deb', 'Jenis', 'kanca', 'Nama RM full'], Roster: ['short', 'full', 'kanca', 'area', 'target', 'aktif'], Posisi: ['Kode', 'Tanggal', 'Produk', 'Deb', 'OS (Jt)'], RKA: ['Kode', 'Tanggal', 'Kanca', 'Deb', 'OS (Rp)'], Config: [] };

function doGet() { return out({ ok: true, info: 'Rekap KPR API' }); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const req = JSON.parse(e.postData.contents);
    if (RAHASIA && req.key !== RAHASIA) throw 'Akses ditolak';
    return out(handle(req));
  } catch (err) {
    return out({ error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

function sh(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    if (HEAD[name].length) s.getRange(1, 1, 1, HEAD[name].length).setValues([HEAD[name]]);
  }
  if (name === 'Database') s.getRange('C:C').setNumberFormat('@'); // tanggal dd/mm/yyyy disimpan sebagai teks, tidak ditebak Sheets
  if (name === 'Posisi' || name === 'RKA') s.getRange('B:B').setNumberFormat('@'); // tanggal yyyy-mm-dd sebagai teks
  return s;
}

function vals(s, n) {
  const last = s.getLastRow();
  if (last < 2) return [];
  return s.getRange(2, 1, last - 1, n).getValues().map(r => r.map(v => (v instanceof Date ? Utilities.formatDate(v, 'Asia/Jakarta', 'dd/MM/yyyy') : v)));
}

function handle(r) {
  switch (r.action) {
    case 'read': {
      const c = sh('Config');
      return { rows: vals(sh('Database'), 9), roster: vals(sh('Roster'), 6), targetTotal: Number(c.getRange('B1').getValue()) || 88400, pos: vals(sh('Posisi'), 5), rka: vals(sh('RKA'), 5) };
    }
    case 'append': {
      const s = sh('Database'), v = r.values;
      if (!v || !v.length) return { ok: true, added: 0 };
      s.getRange(s.getLastRow() + 1, 1, v.length, 9).setValues(v);
      return { ok: true, added: v.length };
    }
    case 'delete': {
      const s = sh('Database');
      if (r.row < 2 || r.row > s.getLastRow()) throw 'Baris tidak valid';
      s.deleteRow(r.row);
      return { ok: true };
    }
    case 'saveRoster': {
      const s = sh('Roster'), all = [HEAD.Roster].concat(r.values);
      s.clear();
      s.getRange(1, 1, all.length, 6).setValues(all);
      return { ok: true };
    }
    case 'savePos': return upsert('Posisi', r.values, [0, 1, 2]);
    case 'saveRka': return upsert('RKA', r.values, [0, 1]);
    case 'setTarget':
      sh('Config').getRange('A1:B1').setValues([['targetTotal', Number(r.value)]]);
      return { ok: true };
    default:
      throw 'Aksi tidak dikenal';
  }
}

// Simpan baris dengan kunci unik; jika kunci sudah ada, barisnya ditimpa (tidak dobel).
function upsert(name, values, keyCols) {
  const n = HEAD[name].length, s = sh(name), key = v => keyCols.map(i => String(v[i])).join('|');
  const all = vals(s, n), idx = {};
  all.forEach((v, i) => (idx[key(v)] = i));
  (values || []).forEach(v => { const k = key(v); if (k in idx) all[idx[k]] = v; else { idx[k] = all.length; all.push(v); } });
  if (all.length) s.getRange(2, 1, all.length, n).setValues(all);
  return { ok: true, saved: (values || []).length };
}
