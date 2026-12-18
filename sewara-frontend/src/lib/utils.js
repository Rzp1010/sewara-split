import { ROLE_CS } from "./role";

export function formatRupiah(angka) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(angka);
}

// Format angka untuk input nominal: "200000" -> "200.000" (titik ribuan id-ID).
// State tetap simpan digit mentah; fungsi ini hanya untuk tampilan.
export function formatAngkaInput(str) {
  const digits = String(str || "").replace(/\D/g, "");
  if (!digits) return "";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(
    parseInt(digits, 10),
  );
}

export function formatTanggal(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Jaminan: DB simpan array string, tapi tahan format lama (string tunggal / JSON string).
export function parseJaminan(nilai) {
  if (Array.isArray(nilai)) return nilai.map((x) => String(x)).filter(Boolean);
  if (typeof nilai !== "string") return [];
  const s = nilai.trim();
  if (!s) return [];
  if (s.startsWith("[")) {
    try {
      const arr = JSON.parse(s);
      return Array.isArray(arr) ? arr.map((x) => String(x)).filter(Boolean) : [s];
    } catch {
      return [s];
    }
  }
  return [s];
}

export function formatJaminan(nilai) {
  const arr = parseJaminan(nilai);
  return arr.length ? arr.join(", ") : "-";
}

// Aturan kanonik ini wajib sama dengan NormalisasiHP di sewara-api/internal/db/blacklist.go.
export function hpNormal(hp) {
  let d = String(hp || "").replace(/\D/g, "");
  if (d.length >= 11 && d.startsWith("62")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  return d;
}

// Dua identitas cocok bila pasangan nama+HP sama, atau salah satu HP kosong
// dan nama sama (fallback untuk data lama/tidak lengkap).
export function samaOrangnya(a, b) {
  const namaA = String(a?.nama || "").toLowerCase().trim();
  const namaB = String(b?.nama || "").toLowerCase().trim();
  if (!namaA || namaA !== namaB) return false;
  const hpA = hpNormal(a?.hp);
  const hpB = hpNormal(b?.hp);
  return !hpA || !hpB ? true : hpA === hpB;
}

// Hit blacklist HANYA bila nama DAN HP terisi & keduanya pair-match.
export function terBlacklist(list, { nama, hp } = {}) {
  const n = String(nama || "").toLowerCase().trim();
  const h = hpNormal(hp);
  if (!n || !h) return null;
  return (
    (Array.isArray(list) ? list : []).find(
      (b) =>
        String(b?.nama || "").toLowerCase().trim() === n &&
        hpNormal(b?.hp) === h,
    ) || null
  );
}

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

export function hitungDurasiDenganAturan(
  ambilRencana,
  ambilAktual,
  kembaliRencana,
  kembaliAktual,
  aturanCepat,
  aturanTelat,
) {
  const ambilR = ambilRencana ? new Date(ambilRencana) : null;
  const ambilA = ambilAktual ? new Date(ambilAktual) : null;
  let ambilEfektif = ambilR;
  if (ambilR && ambilA) {
    if (ambilA < ambilR && aturanCepat === "aktual") ambilEfektif = ambilA;
    else if (ambilA > ambilR && aturanTelat === "aktual") ambilEfektif = ambilA;
  } else if (ambilA) {
    ambilEfektif = ambilA;
  }
  const kembaliEfektif = kembaliAktual || kembaliRencana;
  const dur = hitungDurasi(
    ambilEfektif?.toISOString(),
    kembaliEfektif ? new Date(kembaliEfektif).toISOString() : null,
  );
  return { ...dur, ambilEfektif: ambilEfektif?.toISOString() || "" };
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

export function unduhCSV(dataCsv, namaFile) {
  const csvAman = dataCsv.replace(
    /(^|,)("?)([=+\-@\t\r])/gm,
    (_, pemisah, kutip, awal) => `${pemisah}${kutip}'${awal}`,
  );
  const blob = new Blob([csvAman], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = namaFile;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function snsItemDalamTrx(item, idBarang) {
  if (item.ref?.jenis === "satuan") {
    if (item.idBarang != idBarang) return [];
    // Trim seragam: "0 " dan "0" harus dihitung sebagai unit yang sama.
    return String(item.sn || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (item.ref?.jenis === "bundling") {
    const a = (item.assignedSNs || []).find((x) => x.idKomp == idBarang);
    return a ? (a.sns || []).map((s) => String(s).trim()) : [];
  }
  return [];
}

// Opsi dropdown kondisi sesuai role. CS hanya Baik/Bermasalah;
// gudang/owner/superadmin boleh Maintenance. Server tetap otoritatif.
export function opsiKondisi(role) {
  const opsi = [
    { value: "baik", label: "Baik" },
    { value: "bermasalah", label: "Bermasalah" },
  ];
  if (role && role !== ROLE_CS) opsi.push({ value: "maintenance", label: "Maintenance" });
  return opsi;
}

// Kondisi per-unit S/N dari map item.kondisi_sn. SN tak ada di map = "baik".
export function kondisiUnit(item, sn) {
  return item?.kondisi_sn?.[sn]?.kondisi || "baik";
}

export function catatanUnit(item, sn) {
  return item?.kondisi_sn?.[sn]?.catatan || null;
}
