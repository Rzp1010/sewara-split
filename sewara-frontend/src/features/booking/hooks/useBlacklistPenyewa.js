"use client";

import { useEffect, useState } from "react";
import { useDebounce } from "use-debounce";
import { getBlacklist } from "@/lib/db";
import { cekBlacklist } from "@/features/booking/api";

// Notifikasi blacklist penyewa (pasangan nama+HP) + daftar blacklist untuk badge saran.
export function useBlacklistPenyewa({ namaPenyewa, hp_penyewa }) {
  const [blacklistHit, setBlacklistHit] = useState(null);
  const [blacklistArr, setBlacklistArr] = useState([]);

  // Cek blacklist saat nama/HP penyewa berubah (debounce 500ms).
  const [identitasCek] = useDebounce(`${namaPenyewa}|${hp_penyewa}`, 500);
  useEffect(() => {
    const [nama, hp] = String(identitasCek || "").split("|");
    let aktif = true;
    if (!nama.trim() || !hp.trim()) {
      queueMicrotask(() => {
        if (aktif) setBlacklistHit(null);
      });
      return () => {
        aktif = false;
      };
    }
    cekBlacklist(nama.trim(), hp.trim()).then((h) => {
      if (aktif) setBlacklistHit(h?.hit ? h : null);
    });
    return () => {
      aktif = false;
    };
  }, [identitasCek]);

  useEffect(() => {
    let aktif = true;
    getBlacklist().then((list) => {
      if (aktif) setBlacklistArr(Array.isArray(list) ? list : []);
    });
    return () => {
      aktif = false;
    };
  }, []);

  return { blacklistHit, blacklistArr };
}