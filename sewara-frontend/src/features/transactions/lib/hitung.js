// ponytail: toleransi tetap (bukan setelan) — menyerap derau slot picker 30 menit;
// jadikan setelan kalau nanti ada tenant yang benar-benar butuh angka berbeda.
const TOLERANSI_MENIT = 30;
export const TOLERANSI_AMBIL_MENIT = TOLERANSI_MENIT;

export function hitungDurasi(ambil, kembali) {
  if (!ambil || !kembali) return { error: "Pilih tanggal!" };
  const diff = new Date(kembali) - new Date(ambil);
  if (diff <= 0) return { error: "Waktu tidak valid!" };
  // Deviasi <= 30 menit tidak dihitung sebagai jam tambahan (24 jam 5 menit tetap
  // "1 Hari", tidak jadi 25 jam / +50% harga). Minimal 1 jam supaya sewa pendek
  // tidak jatuh ke Rp0 di hitungSubtotal (totalJam 0 -> 0).
  const totalJam = Math.max(
    1,
    Math.ceil(Math.max(0, diff - TOLERANSI_MENIT * 60_000) / 3600000),
  );
  const hari = Math.floor(totalJam / 24);
  const sisaJam = totalJam % 24;
  return {
    hari,
    sisaJam,
    durasi_teks: (
      (hari > 0 ? `${hari} Hari ` : "") + (sisaJam > 0 ? `${sisaJam} Jam` : "")
    ).trim(),
    error: null,
    totalJam,
  };
}

/**
 * Subtotal satu item untuk durasi tertentu (SUMBER TUNGGAL rumus harga sewa).
 *
 * Aturan:
 * - Sewa >= 24 jam → berlaku untuk SEMUA tipe sewa (harian maupun fleksibel):
 *   tarif hari penuh (hari x h24) + sisa jam.
 *   Sisa <= 12 jam ditagih 50% h24; sisa > 12 jam ditagih 1x h24.
 *   Contoh 36 jam = 1x h24 + 0.5x h24 = 1.5x h24.
 * - Sewa < 24 jam:
 *   - tipe "harian" → minimum 1 hari (h24), tidak ada tarif per jam.
 *   - tipe "fleksibel" → h6 (<= 6 jam), h12 (<= 12 jam), h24 (> 12 jam).
 */
export function hitungSubtotal(item, dur) {
  const ref = item?.ref || item || {};
  const h24 = Number(ref.h24) || 0;
  if (!dur || dur.error) return 0;

  const hari = Number(dur.hari) || 0;
  const sisaJam = Number(dur.sisaJam) || 0;
  const totalJam = Number(dur.totalJam) || 0;

  if (totalJam <= 0) return 0;

  if (hari >= 1) {
    let sub = hari * h24;
    if (sisaJam > 0) sub += sisaJam <= 12 ? h24 * 0.5 : h24;
    return sub;
  }

  // totalJam > 0 tapi hari 0 → sisaJam 1..23
  if (ref.tipeSewa === "harian") return h24;
  if (sisaJam <= 6) return Number(ref.h6) || 0;
  if (sisaJam <= 12) return Number(ref.h12) || 0;
  return h24;
}

export function hitungPembayaran(trx) {
  const riwayat = trx?.pembayaran?.riwayatBayar || [];
  const dibayar = riwayat.reduce((s, b) => s + (b.jumlah || 0), 0);
  const total = trx?.total_akhir || 0;
  let status = "Belum Bayar";
  if (total <= 0 || dibayar >= total) status = "Lunas";
  else if (dibayar > 0) status = "DP";
  return {
    dibayar,
    total,
    sisa: Math.max(0, total - dibayar),
    kembalian: dibayar > total ? dibayar - total : 0,
    status,
    label: total <= 0 ? "Gratis" : status,
  };
}
