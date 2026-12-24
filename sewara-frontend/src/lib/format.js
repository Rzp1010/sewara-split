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
