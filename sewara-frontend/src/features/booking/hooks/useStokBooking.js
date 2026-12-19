"use client";

import { useCallback, useMemo } from "react";
import { getStok } from "@/features/inventory/lib/stok";
import {
  bangunIndeks,
  snsBebasIdx,
  snsTerpakaiIdx,
  hitungStokIdx,
} from "@/features/booking/lib/stok";

// Derivasi stok halaman booking: indeks S/N per periode + cache stok per item.
// `kecualiId` = id transaksi yang sedang diedit (stoknya tidak dihitung terpakai).
export function useStokBooking({ inv, trx, ambilWaktu, kembaliWaktu, kecualiId }) {
  const indeks = useMemo(() => bangunIndeks(trx, inv), [trx, inv]);

  const mulaiISO = ambilWaktu ? new Date(ambilWaktu).toISOString() : "";
  const selesaiISO = kembaliWaktu ? new Date(kembaliWaktu).toISOString() : "";
  const pakaiPeriode = Boolean(mulaiISO && selesaiISO);

  const snsBebasCepat = useCallback(
    (idBarang, mulai, selesai, kecualiId) =>
      snsBebasIdx(indeks, idBarang, mulai, selesai, kecualiId),
    [indeks],
  );

  const hitungStokBebas = useCallback(
    (item, mulai, selesai, kecualiId) =>
      hitungStokIdx(indeks, item, mulai, selesai, kecualiId),
    [indeks],
  );

  // Hitung stok sekali per item; dihitung ulang saat data/periode berubah.
  const stockCache = useMemo(() => {
    const cache = {};
    inv.forEach((item) => {
      cache[item.id] = pakaiPeriode
        ? hitungStokBebas(item, mulaiISO, selesaiISO, kecualiId)
        : getStok(item, inv);
    });
    return cache;
  }, [inv, pakaiPeriode, mulaiISO, selesaiISO, hitungStokBebas, kecualiId]);

  const getCachedStock = useCallback(
    (item) => {
      if (!item || !item.id) return 0;
      if (stockCache[item.id] !== undefined) return stockCache[item.id];
      return pakaiPeriode
        ? hitungStokBebas(item, mulaiISO, selesaiISO, kecualiId)
        : getStok(item, inv);
    },
    [stockCache, pakaiPeriode, mulaiISO, selesaiISO, inv, hitungStokBebas, kecualiId],
  );

  const opsiKatalog = useMemo(() => {
    const options = [];
    ["satuan", "bundling"].forEach((jenis) => {
      const label = jenis === "satuan" ? "Alat Satuan" : "Paket Bundling";
      const items = inv.filter((i) => i.jenis === jenis);
      const tersedia = items.filter((i) => getCachedStock(i) > 0);
      const habis = items.filter((i) => getCachedStock(i) < 1);
      tersedia.forEach((item) => {
        options.push({
          value: String(item.id),
          label: item.nama,
          badge: `Stok ${getCachedStock(item)}`,
          tag: (item.tag || "").trim(),
          group: `${label} · ${(item.tag || "").trim() || "Tanpa Tag"}`,
        });
      });
      habis.forEach((item) => {
        options.push({
          value: String(item.id),
          label: item.nama,
          badge: "Habis",
          tag: (item.tag || "").trim(),
          group: `${label} · ${(item.tag || "").trim() || "Tanpa Tag"}`,
          disabled: true,
        });
      });
    });
    return options;
  }, [inv, getCachedStock]);

  function snsTerpakaiCepat(idBarang, mulai, selesai, kecualiId) {
    const mulaiMs = mulai ? new Date(mulai).getTime() : -Infinity;
    const selesaiMs = selesai ? new Date(selesai).getTime() : Infinity;
    const m = indeks.rujuk.get(String(idBarang));
    if (!m) return [];
    const hasil = [];
    m.forEach((periodeArr, s) => {
      const bentrok = periodeArr.some((p) => {
        if (p.trxId === kecualiId) return false;
        const pa = p.ambil ? new Date(p.ambil).getTime() : -Infinity;
        const sa = p.kembali ? new Date(p.kembali).getTime() : Infinity;
        return pa < selesaiMs && mulaiMs < sa;
      });
      if (bentrok) hasil.push(s);
    });
    return hasil;
  }

  return {
    indeks,
    mulaiISO,
    selesaiISO,
    pakaiPeriode,
    snsBebasCepat,
    hitungStokBebas,
    getCachedStock,
    opsiKatalog,
    snsTerpakaiCepat,
  };
}