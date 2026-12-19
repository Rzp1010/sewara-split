// Konstanta & aturan jaminan booking (murni, tanpa browser).

export const DEFAULT_JAMINAN = ["E-KTP", "SIM", "Tanpa Jaminan"];
export const TANPA_JAMINAN = "Tanpa Jaminan";

// Normalisasi jaminan: array, JSON string lama, atau teks bebas -> array string.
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

/* Aturan eksklusif "Tanpa Jaminan": pilih ini -> kosongkan & disable lain;
   pilih lain -> lepas "Tanpa Jaminan". */
export function toggleJaminan(terpilih, opsi) {
  const arr = Array.isArray(terpilih) ? terpilih : [];
  if (opsi === TANPA_JAMINAN) {
    return arr.includes(TANPA_JAMINAN) ? [] : [TANPA_JAMINAN];
  }
  const tanpa = arr.filter((x) => x !== TANPA_JAMINAN);
  return tanpa.includes(opsi)
    ? tanpa.filter((x) => x !== opsi)
    : [...tanpa, opsi];
}