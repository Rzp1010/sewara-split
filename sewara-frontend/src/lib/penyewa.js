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
