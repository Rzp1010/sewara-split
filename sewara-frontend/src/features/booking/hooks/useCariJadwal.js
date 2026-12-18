"use client";

import { useEffect, useMemo, useState } from "react";
import { useDebounce } from "use-debounce";
import { getTransactionsCari } from "@/features/transactions/api";

// Pencarian jadwal aktif (sidebar) — hasil dari backend, di-debounce 300ms.
export function useCariJadwal(trx) {
  const [cariJadwal, setCariJadwal] = useState("");
  const [debouncedSearch] = useDebounce(cariJadwal, 300);
  const [hasilCariJadwal, setHasilCariJadwal] = useState([]);

  useEffect(() => {
    let aktif = true;
    const q = debouncedSearch.trim();
    if (!q) {
      queueMicrotask(() => {
        if (aktif) setHasilCariJadwal([]);
      });
      return () => {
        aktif = false;
      };
    }
    (async () => {
      try {
        const hasil = await getTransactionsCari(q, false);
        if (aktif) setHasilCariJadwal(hasil || []);
      } catch (err) {
        console.error("[Booking] Search error:", err);
        if (aktif) setHasilCariJadwal([]);
      }
    })();
    return () => {
      aktif = false;
    };
  }, [debouncedSearch]);

  // Daftar jadwal aktif sidebar — filter+sort per render mahal saat trx besar.
  const jadwalAktif = useMemo(() => {
    const daftarAktif = trx
      .filter(
        (t) =>
          t.status !== "Selesai" &&
          t.status !== "Dibatalkan" &&
          t.status !== "Belum Selesai",
      )
      .sort((a, b) =>
        (a.penyewa || "")
          .toLowerCase()
          .localeCompare((b.penyewa || "").toLowerCase()),
      );
    const isCari = cariJadwal.trim().length > 0;
    const query = cariJadwal.trim().toLowerCase();
    const tampil = isCari
      ? hasilCariJadwal
          .filter(
            (t) =>
              t.status !== "Selesai" &&
              t.status !== "Dibatalkan" &&
              t.status !== "Belum Selesai",
          )
          .sort((a, b) => {
            const aName = (a.penyewa || "").toLowerCase();
            const bName = (b.penyewa || "").toLowerCase();
            const aStarts = aName.startsWith(query);
            const bStarts = bName.startsWith(query);
            if (aStarts && !bStarts) return -1;
            if (!aStarts && bStarts) return 1;
            return aName.localeCompare(bName);
          })
          .slice(0, 50)
      : daftarAktif.slice(0, 50);
    const total = isCari ? tampil.length : daftarAktif.length;
    return { isCari, tampil, total };
  }, [trx, cariJadwal, hasilCariJadwal]);

  return { cariJadwal, setCariJadwal, jadwalAktif };
}
