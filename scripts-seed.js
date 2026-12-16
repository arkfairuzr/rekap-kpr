// Seed roster dari database Nov/Des di Downloads (dijalankan sekali). Target per-RM diisi di UI.
const ExcelJS = require('exceljs'); const fs = require('fs'); const path = require('path');
const core = require('./lib/core');
(async () => {
  const map = new Map();
  for (const f of ['November', 'Desember']) {
    const src = `C:/Users/Admin/Downloads/Database_${f}_2026.xlsx`;
    if (!fs.existsSync(src)) continue;
    const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(src);
    wb.getWorksheet('Database').eachRow((r, i) => { if (i > 1) { const v = r.values; map.set(v[9], { short: v[4], full: v[9], kanca: v[8], area: '', target: 0, aktif: true }); } });
    fs.copyFileSync(src, path.join(core.DATA, path.basename(src)));
  }
  if (![...map.values()].some(r => r.full.startsWith('Melva'))) map.set('Melva Novelina S', { short: 'Melva (MPH)', full: 'Melva Novelina S', kanca: 'KC Medan Putri Hijau', area: '', target: 0, aktif: true });
  const roster = [...map.values()].map(r => r.full.startsWith('Ame Venessa') ? { ...r, area: 'Area 1', target: 1500 } : r)
    .sort((a, b) => a.kanca.localeCompare(b.kanca) || a.short.localeCompare(b.short));
  core.saveRoster(roster); core.saveConfig({ targetTotal: 88400 });
  console.log(roster.length, 'RM di roster');
})();
