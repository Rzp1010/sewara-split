# Tracking Migrasi UI Global Sewara

## Tujuan

Migrasikan UI lama bertahap ke sistem `ui-v2` tanpa mengubah tampilan halaman yang belum dimigrasi. Selama masa transisi, legacy tetap berlaku dan tidak boleh diperluas dengan pola baru.

## Aturan

- CSS baru harus opt-in di bawah `.ui-v2`; hindari selector global untuk elemen `button`, `input`, `select`, atau class utility generik.
- Pertahankan ukuran desain: kontrol form 38px, tombol kecil 32px, tombol medium 36px, chip 32px, radius tombol 8px.
- Komponen shared memakai prop class khusus untuk trigger/input supaya halaman lama tidak ikut berubah.
- Migrasi per halaman/fitur. Audit light/dark, desktop/mobile, modal/page sebelum tandai selesai.
- Jangan hapus token atau style legacy sampai pencarian penggunaan membuktikan tidak ada konsumen tersisa.
- Setiap perubahan schema/komponen global harus diuji dengan `npm run build` dan `git diff --check`.

## Sistem baru

Lokasi CSS: `sewara-frontend/src/app/globals-base.css`, blok `UI v2`.

Class utama:

- Wrapper opt-in: `.ui-v2`
- Kontrol: `.ui-control`
- Tombol: `.ui-button`, `.ui-button--sm`, `.ui-button--control`
- Varian: `.ui-button--primary`, `.ui-button--secondary`, `.ui-button--ghost`, `.ui-button--danger`
- Ikon ukuran kontrol: `.ui-button--icon`
- Chip: `.ui-chip`, status aktif via `[aria-pressed="true"]`
- `SearchableSelect`: prop `triggerClassName`
- `DateTimePicker`: prop `inputClassName`

## Status migrasi

| Halaman/komponen | Status | Cakupan | Catatan |
|---|---|---|---|
| Booking Baru `/dashboard/booking` | Dalam proses | Wrapper `ui-v2`; pemilih produk, DateTimePicker jadwal, tombol `+`, `Masukkan`, `Sekarang`, aksi footer memakai primitive baru | Chip lama belum diarahkan ke `.ui-chip`; audit visual belum dilakukan |
| Booking Baru modal dari `/dashboard/status` | Dalam proses | Modal status: batas tinggi max 760px/90dvh via prop `maxHeight`, lebar form 600px, radius 14px; padding body modal dinetralkan | Verifikasi visual/scroll pada viewport pendek dan mobile belum dilakukan |
| Halaman Status Sewa `/dashboard/status` | Dalam proses | Wrapper `ui-v2`; tombol `BTN_*` memakai primitive baru; empat overlay portal diberi wrapper `ui-v2` agar primitive tersedia | Tombol/isi portal belum seluruhnya dimigrasi; perubahan lokal lama tetap ada di file ini; review diff sebelum commit |
| Kartu Kanban Status Sewa | Dalam proses | Berada di bawah wrapper `ui-v2`, primitive tersedia | Tombol Serahkan/Terima dan kontrol kartu belum diarahkan ke primitive |
| Modal Edit Transaksi | Belum | Legacy | Bukan scope migrasi ini |
| Inventaris | Belum | Legacy | `SearchableSelect` default tetap tidak berubah |
| Halaman lain | Belum | Legacy | Migrasikan setelah audit per halaman |

## Riwayat

| Tanggal | Perubahan | Verifikasi |
|---|---|---|
| 2026-11-30 | Pondasi `ui-v2` dibuat; kontrol booking utama memakai primitive baru; Status `BTN_*` dan empat overlay portal disambungkan ke scope `ui-v2`; modal Booking Baru di Status mendapat batas 760px/90dvh dan body tanpa padding ekstra | `npm run build` lulus; `git diff --check` bersih; review visual belum |

## Catatan rilis

Belum commit/push. Jangan menganggap migrasi Booking atau Status selesai sampai build lulus dan UI diperiksa langsung di browser pada ukuran desktop/mobile serta light/dark.
