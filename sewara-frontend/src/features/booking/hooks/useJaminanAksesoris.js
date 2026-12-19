"use client";

import { useEffect, useState } from "react";
import { getSettingTenant } from "@/lib/settings";
import { DEFAULT_JAMINAN, TANPA_JAMINAN } from "@/features/booking/lib/jaminan";

// Setting tenant untuk panel jaminan + aksesoris (printilan) pada form booking.
export function useJaminanAksesoris() {
  const [printilanDaftar, setPrintilanDaftar] = useState([]);
  const [printilanMode, setPrintilanMode] = useState("dicentang");
  const [printilanTerpilih, setPrintilanTerpilih] = useState([]);
  const [printilanCustom, setPrintilanCustom] = useState("");
  const [daftarJaminan, setDaftarJaminan] = useState(DEFAULT_JAMINAN);
  const [jaminanTerpilih, setJaminanTerpilih] = useState(["E-KTP"]);

  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const [daftar, mode, daftarJaminanTenant] = await Promise.all([
          getSettingTenant("printilan_daftar", []),
          getSettingTenant("printilan_invoice_mode", "dicentang"),
          getSettingTenant("daftar_jaminan", DEFAULT_JAMINAN),
        ]);
        if (!aktif) return;
        setPrintilanDaftar(Array.isArray(daftar) ? daftar : []);
        setPrintilanMode(mode || "dicentang");
        const dasar =
          Array.isArray(daftarJaminanTenant) && daftarJaminanTenant.length
            ? daftarJaminanTenant
            : DEFAULT_JAMINAN;
        // "Tanpa Jaminan" selalu tersedia, walau tenant menyesuaikan daftar.
        const dj = dasar.includes(TANPA_JAMINAN)
          ? dasar
          : [...dasar, TANPA_JAMINAN];
        setDaftarJaminan(dj);
        setJaminanTerpilih([dj.includes("E-KTP") ? "E-KTP" : dj[0]]);
      } catch {
        /* ignore - printilan optional */
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  return {
    printilanDaftar,
    printilanMode,
    printilanTerpilih,
    setPrintilanTerpilih,
    printilanCustom,
    setPrintilanCustom,
    daftarJaminan,
    jaminanTerpilih,
    setJaminanTerpilih,
  };
}