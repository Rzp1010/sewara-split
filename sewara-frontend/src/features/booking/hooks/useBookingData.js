"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getInventory } from "@/lib/db";
import { getTransactionsAktif } from "@/features/transactions/api";

// Sumber data halaman booking: katalog inventaris + transaksi aktif.
export function useBookingData({ notify }) {
  const [inv, setInv] = useState([]);
  const [trx, setTrx] = useState([]);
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
      const [inventoryData, transactionData] = await Promise.all([
        getInventory(),
        getTransactionsAktif(),
      ]);
      setInv(inventoryData || []);
      setTrx(transactionData || []);
    } catch (err) {
      console.error("[Booking] Load error:", err);
      setLoadError(true);
      notify("Gagal memuat data booking", "error");
    } finally {
      if (!sedangSimpan.current) setLoadingState("");
    }
  }, [notify]);

  useEffect(() => {
    (async () => {
      await muat();
    })();
  }, [muat, refresh]);

  // Muat ulang saat data berubah dari halaman lain (booking disimpan/diubah/dibatalkan).
  useEffect(() => {
    const handler = () => {
      if (!sedangSimpan.current) setRefresh((r) => r + 1);
    };
    window.addEventListener("dataChanged", handler);
    return () => window.removeEventListener("dataChanged", handler);
  }, []);

  const refreshData = useCallback(() => setRefresh((r) => r + 1), []);

  return { inv, trx, loading, setLoading, loadError, refreshData };
}
