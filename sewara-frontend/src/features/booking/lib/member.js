// Persentase diskon member efektif (murni, dipakai diskon.js).

// Persentase member efektif: tier durasi (jika ada & durasi diketahui) menang;
// fallback ke diskon_persen fixed. Non-member / 0 → { persen: 0, sumber: null }.
export function persentaseMemberEfektif(memberObj, totalJam) {
  const aturan = Array.isArray(memberObj?.diskon_durasi_aturan)
    ? memberObj.diskon_durasi_aturan
    : [];
  if (aturan.length && Number(totalJam) > 0) {
    const cocok = aturan
      .filter(
        (r) =>
          Number(r?.min_hari) >= 1 &&
          Number(r?.persentase) > 0 &&
          totalJam >= Number(r.min_hari) * 24,
      )
      .sort((a, b) => Number(b.min_hari) - Number(a.min_hari))[0];
    if (cocok)
      return {
        persen: Math.min(100, Number(cocok.persentase)),
        sumber: `durasi ≥${cocok.min_hari} hari`,
      };
  }
  const fixed = Number(memberObj?.diskon_persen) || 0;
  return fixed > 0 ? { persen: fixed, sumber: "member" } : { persen: 0, sumber: null };
}