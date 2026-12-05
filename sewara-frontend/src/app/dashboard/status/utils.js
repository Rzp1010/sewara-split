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
