// Aturan DP hangus — baca setting lalu hitung, murni lokal.

import { getSetting } from "@/lib/settings";

/** Ambil aturan DP hangus. Return { aktif, aturan: [{min_hari, persentase}] } */
export function getAturanDpHangus() {
  const aktif = getSetting("dp_hangus_aktif", "1") === "1";
  let aturan = [];
  try {
    const raw = getSetting("dp_hangus_aturan", null);
    if (raw) aturan = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    /* pakai default */
  }
  if (!aturan.length) {
    aturan = [
      { min_hari: 7, persentase: 100 },
      { min_hari: 3, persentase: 100 },
      { min_hari: 0, persentase: 100 },
    ];
  }
  return { aktif, aturan };
}

/** Hitung DP hangus berdasarkan aturan. */
export function hitungDpHangus(dpBayar, waktuAmbilRencana, config) {
  if (!dpBayar || dpBayar <= 0) return { jumlah: 0, persentase: 0, label: "" };
  if (!config.aktif)
    return {
      jumlah: dpBayar,
      persentase: 100,
      label: "DP hangus penuh (aturan manual)",
    };

  const sekarang = new Date();
  const ambil = new Date(waktuAmbilRencana);
  const hariSelisih = Math.ceil((ambil - sekarang) / (1000 * 60 * 60 * 24));

  const sorted = [...config.aturan].sort((a, b) => b.min_hari - a.min_hari);
  for (const rule of sorted) {
    if (hariSelisih >= rule.min_hari) {
      return {
        jumlah: Math.round(dpBayar * (rule.persentase / 100)),
        persentase: rule.persentase,
        label: `${rule.persentase}% (${hariSelisih} hari sebelum jadwal)`,
      };
    }
  }
  return { jumlah: dpBayar, persentase: 100, label: "DP hangus penuh" };
}