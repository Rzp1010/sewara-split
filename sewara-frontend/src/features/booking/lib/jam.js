// Aturan jam operasional untuk pemilih waktu (dipakai halaman Booking dan
// modal edit transaksi yang bisa dipanggil dari halaman lain).
// Murni: konfigurasi dioper pemanggil (lihat hooks/useJamOperasional).
import { batasAmbilMundur } from "./stok.js";

export const filterTime = (time, { mode, buka, tutup } = {}) => {
  if (time.getTime() < batasAmbilMundur().getTime()) return false;
  if (mode !== "buka_tutup") return true;
  const h = time.getHours();
  return h >= buka && h <= tutup;
};

// ponytail: bandingkan jam-kasar; window lintas tengah malam (tutup<buka) belum didukung, sama seperti filterTime.
export function lewatJamTutup(date, { mode, tutup } = {}) {
  if (!date) return false;
  if (mode !== "buka_tutup") return false;
  return new Date(date).getHours() > tutup;
}
