"use client";

import { useEffect, useState } from "react";
import { getSettingTenant } from "@/lib/settings";
import { getFITUR } from "@/lib/features";
import { getPromoCodes } from "@/lib/db";
import { getPelangganSuggestions } from "@/features/booking/api";

// Sumber data diskon booking: daftar member/promo + aturan diskon tenant.
export function useMemberPromoData() {
  const [daftarMember, setDaftarMember] = useState([]);
  const [daftarPromo, setDaftarPromo] = useState([]);
  const [aturanDiskon, setAturanDiskon] = useState({
    stack: "terbesar",
    maksPersen: 100,
    minTransaksi: 0,
  });

  useEffect(() => {
    if (!getFITUR().memberPromo) return;
    (async () => {
      const [members, promos, stack, maks, min] = await Promise.all([
        getPelangganSuggestions(),
        getPromoCodes(),
        getSettingTenant("diskon_stack", "terbesar"),
        getSettingTenant("diskon_maks_persen", 100),
        getSettingTenant("promo_min_transaksi", 0),
      ]);
      setDaftarMember(members || []);
      setDaftarPromo(promos || []);
      setAturanDiskon({
        stack,
        maksPersen: Number(maks) || 0,
        minTransaksi: Number(min) || 0,
      });
    })();
  }, []);

  return { daftarMember, daftarPromo, aturanDiskon };
}