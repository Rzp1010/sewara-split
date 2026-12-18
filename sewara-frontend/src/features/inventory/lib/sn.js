// Helper ketersediaan S/N per periode — murni, tanpa API.
// Dipakai pengecekan bentrok booking & serah-terima barang.

function snsItemDalamTrx(item, idBarang) {
  if (item.ref?.jenis === "satuan") {
    if (item.idBarang != idBarang) return [];
    // Trim seragam: "0 " dan "0" harus dihitung sebagai unit yang sama.
    return String(item.sn || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (item.ref?.jenis === "bundling") {
    const a = (item.assignedSNs || []).find((x) => x.idKomp == idBarang);
    return a ? (a.sns || []).map((s) => String(s).trim()) : [];
  }
  return [];
}

export function periodeOverlap(mulaiA, selesaiA, mulaiB, selesaiB) {
  const ma = mulaiA ? new Date(mulaiA).getTime() : -Infinity;
  const sa = selesaiA ? new Date(selesaiA).getTime() : Infinity;
  const mb = mulaiB ? new Date(mulaiB).getTime() : -Infinity;
  const sb = selesaiB ? new Date(selesaiB).getTime() : Infinity;
  return ma < sb && mb < sa;
}

function trxAktif(trxAll) {
  return (trxAll || []).filter(
    (t) => t.status === "Booking" || t.status === "Disewa",
  );
}

export function snsDimiliki(invData, trxAll, idBarang) {
  const invItem = (invData || []).find((i) => i.id == idBarang);
  const set = new Set(invItem?.sns || []);
  trxAktif(trxAll).forEach((t) => {
    (t.items || []).forEach((item) =>
      snsItemDalamTrx(item, idBarang).forEach((s) => set.add(s)),
    );
  });
  return [...set];
}

export function snsTerpakaiPerPeriode(
  trxAll,
  idBarang,
  mulaiISO,
  selesaiISO,
  kecualiId,
) {
  const set = new Set();
  trxAktif(trxAll).forEach((t) => {
    if (t.id === kecualiId) return;
    if (
      !periodeOverlap(
        mulaiISO,
        selesaiISO,
        t.waktu_ambil_rencana,
        t.waktu_kembali_rencana,
      )
    )
      return;
    (t.items || []).forEach((item) =>
      snsItemDalamTrx(item, idBarang).forEach((s) => set.add(s)),
    );
  });
  return [...set];
}

export function snsDirujukLainnya(trxAll, kecualiId, idBarang) {
  const set = new Set();
  trxAktif(trxAll).forEach((t) => {
    if (t.id === kecualiId) return;
    (t.items || []).forEach((item) =>
      snsItemDalamTrx(item, idBarang).forEach((s) => set.add(s)),
    );
  });
  return set;
}

export function snsBebasPerPeriode(
  invData,
  trxAll,
  idBarang,
  mulaiISO,
  selesaiISO,
  kecualiId,
) {
  const invItem = (invData || []).find((i) => i.id == idBarang);
  const owned = new Set(invItem?.sns || []);
  trxAktif(trxAll).forEach((t) => {
    (t.items || []).forEach((item) =>
      snsItemDalamTrx(item, idBarang).forEach((s) => owned.add(s)),
    );
  });
  trxAktif(trxAll).forEach((t) => {
    if (t.id === kecualiId) return;
    if (
      !periodeOverlap(
        mulaiISO,
        selesaiISO,
        t.waktu_ambil_rencana,
        t.waktu_kembali_rencana,
      )
    )
      return;
    (t.items || []).forEach((item) =>
      snsItemDalamTrx(item, idBarang).forEach((s) => owned.delete(s)),
    );
  });
  return [...owned];
}

export function stokBebasPerPeriode(
  invData,
  trxAll,
  item,
  mulaiISO,
  selesaiISO,
  kecualiId,
) {
  if (item.jenis === "satuan")
    return snsBebasPerPeriode(
      invData,
      trxAll,
      item.id,
      mulaiISO,
      selesaiISO,
      kecualiId,
    ).length;
  if (item.jenis === "bundling") {
    if (!item.komponen || item.komponen.length === 0) return 0;
    return Math.min(
      ...item.komponen.map((k) => {
        const bebas = snsBebasPerPeriode(
          invData,
          trxAll,
          k.idBarang,
          mulaiISO,
          selesaiISO,
          kecualiId,
        );
        return Math.floor(bebas.length / k.qty);
      }),
    );
  }
  return 0;
}

function bebanItemQty(item) {
  const hasil = [];
  if (item?.ref?.jenis === "satuan") {
    const terpasang = item.sn ? item.sn.split(", ").filter(Boolean).length : 0;
    hasil.push({
      idBarang: item.idBarang,
      qty: terpasang > 0 ? terpasang : item.qty || 1,
    });
  } else if (item?.ref?.jenis === "bundling") {
    const qtyPaket = item.qty || 1;
    (item.ref?.komponen || []).forEach((k) => {
      const terpasang = (item.assignedSNs || []).find(
        (a) => String(a.idKomp) === String(k.idBarang),
      );
      hasil.push({
        idBarang: k.idBarang,
        qty: terpasang?.sns?.length || qtyPaket * (k.qty || 1),
      });
    });
  }
  return hasil;
}

/**
 * Sisa unit pada rentang waktu, DIHITUNG DARI JUMLAH (bukan daftar S/N), supaya
 * booking yang belum memilih S/N tetap ikut mengurangi ketersediaan.
 * `item` = item inventaris (punya jenis/sns/komponen).
 */
export function bebasJumlahPerPeriode(
  invData,
  trxAll,
  item,
  mulaiISO,
  selesaiISO,
  kecualiId,
) {
  // `inventory.sns` = unit bebas (booking lama mencabut S/N-nya saat disimpan),
  // jadi kepemilikan harus direkonstruksi: S/N inventaris ∪ S/N yang masih
  // dirujuk transaksi aktif (lihat `snsDimiliki`).
  const totalUnit = (idBarang) => snsDimiliki(invData, trxAll, idBarang).length;
  const terpakaiUnit = (idBarang) => {
    let jumlah = 0;
    trxAktif(trxAll).forEach((t) => {
      if (t.id === kecualiId) return;
      if (
        !periodeOverlap(
          mulaiISO,
          selesaiISO,
          t.waktu_ambil_rencana,
          t.waktu_kembali_rencana,
        )
      )
        return;
      (t.items || []).forEach((it) =>
        bebanItemQty(it).forEach((b) => {
          if (String(b.idBarang) === String(idBarang)) jumlah += b.qty;
        }),
      );
    });
    return jumlah;
  };
  const bebas = (idBarang) =>
    Math.max(0, totalUnit(idBarang) - terpakaiUnit(idBarang));
  if (item?.jenis === "satuan") return bebas(item.id);
  if (item?.jenis === "bundling") {
    if (!item.komponen || item.komponen.length === 0) return 0;
    return Math.min(
      ...item.komponen.map((k) =>
        Math.floor(bebas(k.idBarang) / (k.qty || 1)),
      ),
    );
  }
  return 0;
}
