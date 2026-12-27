// Stok inventaris — perhitungan murni, tanpa API.
// satuan = jumlah S/N; bundling = min(stok komponen / qty komponen).

export function getStok(item, inventory) {
  if (item.jenis === "satuan") return item.sns ? item.sns.length : 0;
  if (item.jenis === "bundling") {
    if (!item.komponen || item.komponen.length === 0) return 0;
    const stokArr = item.komponen.map((k) => {
      const dbItem = inventory.find((i) => String(i.id) === String(k.idBarang));
      const sns = (dbItem?.sns || []).map((s) => String(s).trim()).filter(Boolean);
      return dbItem ? Math.floor(sns.length / (k.qty || 1)) : 0;
    });
    return Math.min(...stokArr);
  }
  return 0;
}