"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { getTransactionItemsBulk, getTransactionsSelesai, getTransactionsBelumSelesai } from "@/features/transactions/api";
import { rentangTanggal } from "@/features/status/lib/transaksi";

// Lengkapi transaksi dengan item (bulk) supaya kartu bisa render S/N & paket.
async function lengkapiItems(list) {
  const transactions = (list || []).map((tx) => ({ ...tx }));
  // Preset `kartu` sudah membawa `items` jsonb lengkap (ref, assignedSNs);
  // fallback bulk hanya untuk transaksi lama yang items-nya kosong.
  const kosong = transactions.filter((tx) => !(tx.items?.length));
  if (!kosong.length) return transactions;
  const itemsMap = await getTransactionItemsBulk(kosong.map((tx) => tx.id));
  kosong.forEach((tx) => {
    const items = itemsMap[tx.id] || [];
    if (items.length > 0) {
      tx.items = items.map((item) => ({
        qty: item.qty,
        nama: item.item_name,
        harga: item.unit_price,
        subtotal: item.subtotal,
        inventory_id: item.inventory_id,
        sn: item.serial_number || "",
        ref: {
          nama: item.item_name,
          jenis: item.item_type || "satuan",
          id: item.inventory_id,
        },
      }));
    }
  });
  return transactions;
}

// Sumber data board Status Sewa: transaksi aktif (dari cache hook) + riwayat
// Selesai/Belum Selesai untuk rentang periode terpilih.
export function useStatusData({
  refresh,
  rentangKunci,
  kustomMulai,
  kustomAkhir,
  cachedTransactions,
  refetchTransactions,
}) {
  const [trx, setTrx] = useState([]);
  const [selesai, setSelesai] = useState([]);
  const [belumSelesai, setBelumSelesai] = useState([]);
  const [loadingAktif, setLoadingAktif] = useState(false);

  const muatAktif = useCallback(async () => {
    setLoadingAktif(true);
    try {
      const t = cachedTransactions || (await refetchTransactions());
      const transactions = await lengkapiItems(t);
      setTrx(transactions);
    } catch (err) {
      console.error("[Status] muatAktif error:", err);
    } finally {
      setLoadingAktif(false);
    }
  }, [cachedTransactions, refetchTransactions]);

  const muatSelesai = useCallback(async () => {
    const r = rentangTanggal(rentangKunci, kustomMulai, kustomAkhir);
    const mulaiISO = r?.mulai?.toISOString();
    const akhirISO = r?.akhir?.toISOString();
    const [t, b] = await Promise.all([
      getTransactionsSelesai(mulaiISO, akhirISO),
      getTransactionsBelumSelesai(mulaiISO, akhirISO),
    ]);
    try {
      const [selesaiLengkap, belumSelesaiLengkap] = await Promise.all([
        lengkapiItems(t),
        lengkapiItems(b),
      ]);
      setSelesai(selesaiLengkap);
      setBelumSelesai(belumSelesaiLengkap);
    } catch (err) {
      console.error("[Status] muatSelesai items error:", err);
      setSelesai(t);
      setBelumSelesai(b);
    }
  }, [rentangKunci, kustomMulai, kustomAkhir]);

  useEffect(() => {
    (async () => {
      // Aktif dan riwayat dimuat paralel (2x lebih cepat dari serial).
      await Promise.all([muatAktif(), muatSelesai()]);
    })();
  }, [refresh, muatAktif, muatSelesai]);

  // ponytail: interval hanya refresh board aktif (cache hook handle TTL);
  // riwayat dimuat ulang saat mount, rentang, atau settingChanged saja.
  // Kalau butuh near-realtime penuh, upgrade ke Supabase Realtime postgres_changes.
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      muatAktif();
    }, 60000);
    return () => window.clearInterval(interval);
  }, [muatAktif]);

  return {
    trx,
    selesai,
    belumSelesai,
    loadingAktif,
    setLoadingAktif,
    muatAktif,
    muatSelesai,
    rentang: useMemo(
      () => rentangTanggal(rentangKunci, kustomMulai, kustomAkhir),
      [rentangKunci, kustomMulai, kustomAkhir],
    ),
  };
}