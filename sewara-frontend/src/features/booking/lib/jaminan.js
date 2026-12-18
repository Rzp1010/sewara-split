// Konstanta & aturan jaminan booking (murni, tanpa browser).

export const DEFAULT_JAMINAN = ["E-KTP", "SIM", "Tanpa Jaminan"];
export const TANPA_JAMINAN = "Tanpa Jaminan";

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