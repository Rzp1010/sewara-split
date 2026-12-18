// Kedaluwarsa kode promo — murni, tanpa API.

export function promoSudahKadaluarsa(promo, now = Date.now()) {
  const sampai = promo?.berlaku_sampai
    ? new Date(promo.berlaku_sampai).getTime()
    : null;
  return (
    (sampai != null && now >= sampai) ||
    (promo?.kuota != null && Number(promo.terpakai || 0) >= Number(promo.kuota))
  );
}