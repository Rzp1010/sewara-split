// Identitas barang dari satu item transaksi.

export function idBarangItem(item) {
  if (item?.ref?.jenis === "satuan") return item.idBarang == null ? [] : [item.idBarang];
  if (item?.ref?.jenis === "bundling") return [...new Set((item.assignedSNs || []).map((a) => a.idKomp).filter((id) => id != null))];
  return [];
}
