// Perpanjangan sewa — murni, tanpa UI.
import {
  TOLERANSI_AMBIL_MENIT,
  hitungDurasi,
  hitungSubtotal,
} from "@/lib/utils";

// Deadline kembali ikut jam ambil hanya di luar toleransi 30 menit, dan hanya
// untuk arah yang diizinkan setelan tenant: `aturan_ambil_cepat` (ambil lebih
// awal) / `aturan_ambil_telat` (ambil lebih lambat). Default "ikuti yang paling
// duluan": lebih awal ikut aktual, lebih lambat tetap rencana.
export function geserWaktuKembaliRencana(
  ambilRencana,
  ambilAktual,
  kembaliRencana,
  aturanCepat = "aktual",
  aturanTelat = "rencana",
) {
  if (!ambilRencana || !ambilAktual || !kembaliRencana) return null;
  const selisih = new Date(ambilRencana) - new Date(ambilAktual); // > 0 = ambil lebih awal
  const batas = TOLERANSI_AMBIL_MENIT * 60000;
  if (selisih >= batas && aturanCepat === "aktual") {
    return new Date(new Date(kembaliRencana).getTime() - selisih).toISOString();
  }
  if (selisih <= -batas && aturanTelat === "aktual") {
    return new Date(new Date(kembaliRencana).getTime() - selisih).toISOString();
  }
  return null;
}

export function hitungUsulanPerpanjangan(items, ambilISO, kembaliISO, diskonTotal = 0) {
  const dur = hitungDurasi(ambilISO, kembaliISO);
  if (dur.error) return null;
  let bruto = 0;
  const itemsBaru = (items || []).map((item) => {
    const hargaSatuan = hitungSubtotal(item, dur);
    const subtotal = hargaSatuan * item.qty;
    bruto += subtotal;
    return { ...item, hargaSatuan, subtotal };
  });
  return { dur, items: itemsBaru, biaya: Math.max(0, bruto - diskonTotal) };
}

/**
 * Tier durasi sewa (jam) berikutnya setelah `jam`: 6, 12, lalu kelipatan 12
 * mulai 24 jam (24 = 1 Hari, 36 = 1 Hari 12 Jam, 48 = 2 Hari, ...).
 *
 * Dipakai perpanjangan supaya durasi selalu mendarat di tier yang dihargai
 * (h6/h12/h24), bukan jam ngasal seperti "13 Jam" / "25 Jam".
 * `fleksibel: false` (item tipeSewa "harian") melewati tier 6 & 12 karena
 * sewa harian minimum 1 hari; hasilnya mulai dari 24 jam.
 */
export function tierDurasiBerikut(jam, { fleksibel = true } = {}) {
  const minimal = Math.max(0, Number(jam) || 0);
  if (fleksibel) {
    if (minimal < 6) return 6;
    if (minimal < 12) return 12;
  }
  let tier = 24;
  while (tier <= minimal) tier += 12;
  return tier;
}
