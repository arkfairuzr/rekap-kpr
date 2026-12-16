# Setup: GitHub Pages + Google Spreadsheet

Folder `docs/` = aplikasi web statis. Data ada di Google Spreadsheet Anda; tidak ada server.

## 1. Spreadsheet
Buat spreadsheet kosong di Google Sheets, salin ID dari URL (`/d/<ID>/edit`). Tab Database, Roster, Config dibuat otomatis saat pertama masuk.

## 2. OAuth Client ID (sekali)
1. console.cloud.google.com -> buat project -> APIs & Services -> Library -> aktifkan **Google Sheets API**.
2. OAuth consent screen: User type External, isi nama app, tambahkan email Anda di **Test users** (status Testing cukup untuk pemakaian pribadi/tim kecil).
3. Credentials -> Create credentials -> OAuth client ID -> **Web application**.
   Authorized JavaScript origins: `https://<username>.github.io` (dan `http://localhost:8080` untuk uji lokal).
4. Tempel Client ID ke `docs/config.js`.

## 3. GitHub Pages
Push repo, lalu Settings -> Pages -> Source: branch `main`, folder `/docs`. Buka `https://<username>.github.io/<repo>/`.
Catatan: halaman (kode) publik; data tidak, karena hanya bisa dibaca lewat login Google akun yang punya akses ke spreadsheet.
Jangan taruh data bank di repo; `docs/roster-seed.js` hanya berisi nama RM/kanca dan target awal 0.

## Uji lokal
`npx serve docs -l 8080` lalu buka http://localhost:8080
