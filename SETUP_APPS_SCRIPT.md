# Setup: GitHub Pages + Google Spreadsheet lewat Apps Script

Tanpa login Google di aplikasi. Siapa pun yang membuka link bisa mengisi dan melihat data; datanya tersimpan di spreadsheet milik Anda.

## 1. Pasang backend (sekali, ±3 menit)
1. Buka spreadsheet data Anda -> menu **Extensions -> Apps Script**.
2. Hapus isi editor, tempel seluruh isi `apps-script/Code.gs`, klik **Save**.
3. Klik **Deploy -> New deployment -> ikon roda gigi -> Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Klik **Deploy**, izinkan akses saat diminta (Advanced -> Go to ... -> Allow).
5. Salin **Web app URL** (berakhiran `/exec`).

## 2. Hubungkan ke aplikasi
Tempel URL itu di `docs/config.js` pada `scriptUrl`, lalu commit dan push. Tunggu 1-2 menit, buka situs, tekan Ctrl+Shift+R.

## Catatan
- Perubahan di Code.gs harus di-deploy ulang: **Deploy -> Manage deployments -> pensil -> Version: New version -> Deploy**. URL tidak berubah.
- Siapa pun yang tahu URL web app bisa membaca/menulis/menghapus data. Jangan bagikan di tempat umum.
- Project Google Cloud dan Client ID dari setup lama tidak dipakai lagi; boleh dihapus.

## Memperbarui kode (fitur Posisi & RKA)
Kalau `apps-script/Code.gs` berubah: buka Apps Script, ganti seluruh isi dengan versi terbaru, simpan.
Lalu **Deploy → Manage deployments → ikon pensil → Version: New version → Deploy**. URL tidak berubah.
