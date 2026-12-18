"use client";

import { useEffect, useState, useCallback } from "react";
import { getChatUnread } from "@/features/transactions/api";

const KOSONG = { room: 0, perTrx: {}, total: 0 };

// Angka chat belum dibaca per transaksi (badge kartu). Fail-soft kalau
// endpoint belum ada di backend yang sedang dipakai.
export function useChatBadge() {
  const [chatBadge, setChatBadge] = useState(KOSONG);

  useEffect(() => {
    let hidup = true;
    const muat = async () => {
      const data = await getChatUnread();
      if (hidup) setChatBadge(data);
    };
    muat();
    const timer = setInterval(muat, 60000);
    const saatFokus = () => muat();
    window.addEventListener("focus", saatFokus);
    return () => {
      hidup = false;
      clearInterval(timer);
      window.removeEventListener("focus", saatFokus);
    };
  }, []);

  // Nol-kan hitungan satu transaksi sesudah thread-nya dibaca.
  const nolkanBadge = useCallback((trxId) => {
    setChatBadge((b) => {
      const perTrx = { ...(b.perTrx || {}) };
      const sisa = perTrx[trxId] || 0;
      delete perTrx[trxId];
      return { ...b, perTrx, total: Math.max(0, (b.total || 0) - sisa) };
    });
  }, []);

  return { chatBadge, nolkanBadge };
}