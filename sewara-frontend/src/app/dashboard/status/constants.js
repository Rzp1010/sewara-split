// Konstanta bersama halaman Status Sewa.

export const STATUS_CONFIG = {
  Booking: {
    badge: "bg-amber-500 text-white",
    headerBg: "var(--status-booking)",
  },
  Disewa: {
    badge: "bg-blue-500 text-white",
    headerBg: "var(--status-disewa)",
  },
  Mendekati: {
    badge: "bg-yellow-500 text-white",
    headerBg: "var(--status-mendekati)",
  },
  Telat: {
    badge: "bg-[var(--brand-danger)] text-white",
    headerBg: "var(--status-telat)",
  },
  "Belum Selesai": {
    badge: "bg-indigo-500 text-white",
    headerBg: "var(--status-belum-selesai)",
  },
  Selesai: {
    badge: "bg-[var(--brand-success)] text-white",
    headerBg: "var(--status-selesai)",
  },
};

export const BTN_PRIMARY = "ui-button ui-button--primary";
export const BTN_GHOST = "ui-button ui-button--ghost";
export const BTN_PORTAL = "ui-v2";

// Emoji per value; label teks tetap dari opsiKondisi().
export const labelKondisi = (o) => o.label;

export const LABEL_AKSI = {
  booking: "Booking dibuat",
  edit: "Jadwal diubah",
  serahkan: "Barang diserahkan",
  terima: "Barang dikembalikan",
  bayar: "Pembayaran dicatat",
  edit_bayar: "Pembayaran diubah",
  hapus_bayar: "Pembayaran dihapus",
  batalkan: "Booking dibatalkan",
  perpanjang: "Sewa diperpanjang",
};
