"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getInventory } from "@/lib/db";
import { useTransactionsAktif } from "@/hooks/useTransactions";

// Sumber data halaman booking: katalog inventaris + transaksi aktif (cache bersama).
export function useBookingData({ notify }) {
  const { data: cachedTransactions, refetch: refetchTransactions } =
    useTransactionsAktif();
  const [inv, setInv] = useState([]);
  const [loading, setLoadingState] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  // true selama simpan booking: muat() dan listener dataChanged menahan diri,
  // jadi satu indikator loading menutup simpan + muat ulang data.
  const sedangSimpan = useRef(false);

  const setLoading = useCallback((v) => {
    sedangSimpan.current = Boolean(v);
    setLoadingState(v);
  }, []);

  const muat = useCallback(async () => {
    // Saat booking/faktur sedang disimpan, indikator milik pemanggil yang dipakai
    // supaya tidak muncul "Memuat data..." kedua setelah "Menyimpan booking...".
    if (!sedangSimpan.current) setLoadingState("Memuat data...");
    setLoadError(false);
    try {
      const [inventoryData] = await Promise.all([
        getInventory(),
        refetchTransactions(),
      ]);
      setInv(inventoryData || []);
    } catch (err) {
      console.error("[Booking] Load error:", err);
      setLoadError(true);
      notify("Gagal memuat data booking", "error");
    } finally {
      if (!sedangSimpan.current) setLoadingState("");
    }
  }, [notify, refetchTransactions]);

  useEffect(() => {
    (async () => {
      await muat();
    })();
  }, [muat, refresh]);

  // Muat ulang inventaris saat data berubah dari halaman lain; transaksi diurus
  // cache hook (dataChanged -> invalidate + refetch).
  useEffect(() => {
    const handler = () => {
      if (!sedangSimpan.current) setRefresh((r) => r + 1);
    };
    window.addEventListener("dataChanged", handler);
    return () => window.removeEventListener("dataChanged", handler);
  }, []);

  const refreshData = useCallback(() => setRefresh((r) => r + 1), []);

  return {
    inv,
    trx: cachedTransactions || [],
    loading,
    setLoading,
    loadError,
    refreshData,
  };
}
