const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const { BULAN, dkey } = require('./util');

const SEED = path.join(__dirname, '..', 'data');
const DATA = process.env.DATA_DIR || SEED;
const COLS = ['BLN', 'THN', 'Tanggal', 'Nama RM', 'Plafon', 'Deb', 'Jenis', 'kanca', 'Nama RM full'];
const dbPath = (y, m) => path.join(DATA, `Database_${BULAN[m - 1]}_${y}.xlsx`);
const rosterPath = path.join(DATA, 'roster.json');
const configPath = path.join(DATA, 'config.json');

const readJson = (p, d) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : d);
const getRoster = () => readJson(rosterPath, []);
const saveRoster = r => fs.writeFileSync(rosterPath, JSON.stringify(r, null, 2));
const getConfig = () => ({ targetTotal: 88400, ...readJson(configPath, {}) });
const saveConfig = c => fs.writeFileSync(configPath, JSON.stringify(c, null, 2));

async function readDB(y, m) {
  const p = dbPath(y, m);
  if (!fs.existsSync(p)) return [];
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(p);
  const ws = wb.getWorksheet('Database') || wb.worksheets[0];
  const rows = [];
  ws.eachRow((r, i) => {
    if (i === 1) return;
    const v = r.values;
    if (!v[3] || !v[4]) return;
    const d = v[3] instanceof Date ? v[3] : new Date(v[3]);
    rows.push({ id: i, tanggal: dkey(d), rm: String(v[4]), plafon: Number(v[5]) || 0, deb: Number(v[6]) || 0, jenis: v[7] || '', kanca: v[8] || '', full: v[9] || '' });
  });
  return rows;
}

async function writeDB(y, m, rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Database');
  ws.addRow(COLS);
  rows.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  rows.forEach(r => ws.addRow([m, y, new Date(r.tanggal + 'T00:00:00Z'), r.rm, r.plafon, r.deb, r.jenis, r.kanca, r.full]));
  ws.eachRow(row => row.eachCell(c => { c.font = { name: 'Arial', size: 10, bold: row.number === 1 }; }));
  ws.getColumn(3).numFmt = 'dd/mm/yyyy';
  ws.getColumn(5).numFmt = '#,##0.00';
  [6, 6, 12, 22, 12, 6, 30, 26, 32].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  fs.mkdirSync(DATA, { recursive: true });
  await wb.xlsx.writeFile(dbPath(y, m));
}

// Nama, kanca & nama lengkap selalu disalin dari baris terakhir RM itu di DB; fallback roster.
async function lastKnown(y, m, short) {
  for (const [yy, mm] of [[y, m], m === 1 ? [y - 1, 12] : [y, m - 1]]) {
    const rows = await readDB(yy, mm);
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i].rm === short) return rows[i];
  }
  return null;
}

async function addEntries(tanggal, items) {
  const [y, m] = tanggal.split('-').map(Number);
  const rows = await readDB(y, m);
  const roster = getRoster();
  for (const it of items) {
    const rm = roster.find(r => r.short === it.rm);
    if (!rm) throw new Error(`RM tidak ada di roster: ${it.rm}`);
    const last = await lastKnown(y, m, it.rm);
    rows.push({ tanggal, rm: it.rm, plafon: Number(it.plafon), deb: Number(it.deb), jenis: it.jenis, kanca: last?.kanca || rm.kanca, full: last?.full || rm.full });
  }
  await writeDB(y, m, rows);
}

async function deleteEntry(y, m, id) {
  const rows = await readDB(y, m);
  await writeDB(y, m, rows.filter(r => r.id !== id));
}

// Baris bulan ini + bulan sebelumnya (untuk baseline kuadran)
async function allRows(y, m) {
  const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
  const tag = (rows, yy, mm) => rows.map(r => ({ ...r, y: yy, m: mm }));
  return [...tag(await readDB(py, pm), py, pm), ...tag(await readDB(y, m), y, m)];
}
module.exports = { SEED, readDB, writeDB, addEntries, deleteEntry, allRows, getRoster, saveRoster, getConfig, saveConfig, dbPath, DATA };
