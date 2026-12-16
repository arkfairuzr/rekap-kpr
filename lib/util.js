const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const BULAN_PENDEK = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const nf = (n, d = 2) => Number(n).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
// Plafon dalam Rp Juta: "Jt" di bawah 1.000, "M" mulai 1.000 (2 desimal)
function rp(jt) {
  jt = Math.round(jt * 100) / 100;
  return jt < 1000 ? `Rp${nf(jt)} Jt` : `Rp${nf(jt / 1000)} M`;
}
const pct = (v, d = 2) => `${nf(v, d)}%`;
const dkey = d => d.toISOString().slice(0, 10);
const parseKey = k => new Date(k + 'T00:00:00Z');
const tglPanjang = k => { const d = parseKey(k); return `${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const tglPendek = k => { const d = parseKey(k); return `${d.getUTCDate()}${BULAN[d.getUTCMonth()]}`; };
function salam(now = new Date()) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).format(now)) % 24;
  return h < 11 ? 'Pagi' : h < 15 ? 'Siang' : h < 18 ? 'Sore' : 'Malam';
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
module.exports = { BULAN, BULAN_PENDEK, nf, rp, pct, dkey, parseKey, tglPanjang, tglPendek, salam, esc };
