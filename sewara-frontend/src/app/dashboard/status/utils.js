// Helper murni halaman Status Sewa (tanpa state).

import { STATUS_CONFIG } from "./constants";

// Inisial avatar dari S/N: potongan paling kiri (max 4 char), fallback karakter pertama.
export function inisialSN(sn) {
  const s = String(sn || "");
  return (s.split("-")[0] || s).slice(0, 4) || "?";
}

// Hitung jumlah kondisi live dari daftar entries.
export function ringkasKondisi(list) {
  const r = { baik: 0, bermasalah: 0, maintenance: 0 };
  for (const d of list) {
    const k = d?.kondisi || "baik";
    if (r[k] !== undefined) r[k]++;
    else r.baik++;
  }
  return r;
}

export const fmtYMD = (d) =>
  d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    : "";

export function buatLog(aktivitas, detail, catatan, waktu, pelayan, trxInfo) {
  return {
    id: Date.now(),
    waktu,
    aktivitas,
    detail,
    catatan,
    pelayan,
    trx_info: trxInfo,
  };
}

export function formatJam(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function statusBadge(status) {
  return (
    STATUS_CONFIG[status]?.badge ||
    "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
  );
}

// Rentang periode simetris: ±N hari kalender mengelilingi hari ini.
// Dipakai konsisten oleh board aktif (cocokDenganRentang) dan kolom
// Selesai/Belum Selesai (keduanya menyaring waktu_ambil_rencana).
export function rentangTanggal(kunci, kustomMulai = "", kustomAkhir = "") {
  const hariGeser = (hari) => {
    const kini = new Date();
    return new Date(
      kini.getFullYear(),
      kini.getMonth(),
      kini.getDate() + hari,
      0,
      0,
      0,
      0,
    );
  };
  const akhirHari = (d) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
  if (kunci === "hari_ini") {
    const hariIni = hariGeser(0);
    return { mulai: hariIni, akhir: akhirHari(hariIni) };
  }
  const jangkauan = { "3_hari": 3, "7_hari": 7, "30_hari": 30 }[kunci];
  if (jangkauan)
    return {
      mulai: hariGeser(-jangkauan),
      akhir: akhirHari(hariGeser(jangkauan)),
    };
  if (kunci === "kustom") {
    return {
      mulai: kustomMulai ? new Date(`${kustomMulai}T00:00:00`) : null,
      akhir: kustomAkhir ? new Date(`${kustomAkhir}T23:59:59.999`) : null,
    };
  }
  return null;
}

// Nama aksesoris (printilan) yang disewa: yang dicentang + custom dipisah koma.
export function aksesorisTrx(trx) {
  const terpilih = Array.isArray(trx?.printilan?.terpilih)
    ? trx.printilan.terpilih
    : [];
  const custom = String(trx?.printilan?.custom || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set([...terpilih, ...custom])];
}

// Kunci identitas satu baris barang (kurang/balik): unit = idBarang+sn,
// aksesoris = nama.
export const kunciKurang = (x) =>
  `${x.aksesoris ? "a" : "u"}|${x.idBarang ?? ""}|${x.sn ?? ""}|${x.nama ?? ""}`;

// Barang yang MASIH kurang untuk sebuah transaksi. Dibaca dari jejak
// riwayatDilayani: "terima_kurang" menetapkan daftarnya, "lengkapi" menghapus
// yang sudah datang. Baris: { aksesoris, idBarang, sn, nama, status }.
export function kurangTrx(trx) {
  let sisa = [];
  for (const r of trx?.riwayatDilayani || []) {
    if (r.aksi === "terima_kurang") sisa = [...(r.kurang || [])];
    else if (r.aksi === "lengkapi") {
      const balik = new Set((r.kembali || []).map(kunciKurang));
      sisa = sisa.filter((x) => !balik.has(kunciKurang(x)));
    }
  }
  return sisa;
}
