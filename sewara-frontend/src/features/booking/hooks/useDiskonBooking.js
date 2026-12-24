"use client";

import { useEffect, useState } from "react";
import { validasiPromo } from "@/features/booking/api";
import { getFITUR } from "@/lib/features";
import { hitungDiskonMurni } from "@/features/booking/lib/diskon";
import { promoSudahKadaluarsa } from "@/features/booking/lib/kadaluarsa";

// State diskon booking: member, promo, diskon custom, dan jam acuan `kini`.
export function useDiskonBooking({ daftarPromo, aturanDiskon, kalkulasi, notify }) {
  const [memberDipilih, setMemberDipilih] = useState(null);
  const [kodePromoInput, setKodePromoInput] = useState("");
  const [diskonCustomInput, setDiskonCustomInput] = useState("");
  const [diskonCustomTipe, setDiskonCustomTipe] = useState("%");
  const [showPromoDiskon, setShowPromoDiskon] = useState(false);
  const [promoDipilih, setPromoDipilih] = useState(null);
  const [pilihSatu, setPilihSatu] = useState(null);
  const [kini, setKini] = useState(0);

  useEffect(() => {
    const perbarui = () => {
      setKini(Date.now());
    };
    perbarui();
    const t = setInterval(perbarui, 60000);
    window.addEventListener("dataChanged", perbarui);
    window.addEventListener("settingChanged", perbarui);
    return () => {
      clearInterval(t);
      window.removeEventListener("dataChanged", perbarui);
      window.removeEventListener("settingChanged", perbarui);
    };
  }, []);

  // Pembungkus: inti perhitungan ada di features/booking/lib/diskon.js (murni, bisa
  // dipakai ulang modal edit yang dipanggil halaman lain).
  function hitungDiskon(biaya, memberOverride, promoOverride, nowOverride, durasiOverride) {
    return hitungDiskonMurni(biaya, {
      member: memberOverride !== undefined ? memberOverride : memberDipilih,
      promo: promoOverride !== undefined ? promoOverride : promoDipilih,
      totalJam:
        durasiOverride !== undefined ? durasiOverride : kalkulasi.totalJam,
      aturanDiskon,
      pilihSatu,
      diskonCustomInput,
      diskonCustomTipe,
      now: nowOverride !== undefined ? nowOverride : kini,
      fiturMemberPromo: getFITUR().memberPromo,
      promoKadaluarsa: promoSudahKadaluarsa,
    });
  }

  async function terapkanPromo() {
    const kode = kodePromoInput.trim().toUpperCase();
    if (!kode) return notify("Masukkan kode promo dulu!", "error");
    const promo = daftarPromo.find(
      (p) => String(p.kode || "").toUpperCase() === kode,
    );
    if (!promo)
      return notify(
        "Kode promo tidak valid atau sudah tidak berlaku.",
        "error",
      );
    const now = Date.now();
    const serverValidation = await validasiPromo(promo.id);
    if (!serverValidation.ok)
      return notify(
        "Kode promo tidak valid atau sudah tidak berlaku.",
        "error",
      );
    const dari = promo.berlaku_dari
      ? new Date(promo.berlaku_dari).getTime()
      : null;
    const sampai = promo.berlaku_sampai
      ? new Date(promo.berlaku_sampai).getTime()
      : null;
    const masaBerlaku = (!dari || now >= dari) && (!sampai || now <= sampai);
    const kuotaOk =
      promo.kuota == null || Number(promo.terpakai || 0) < Number(promo.kuota);
    const minOk =
      (kalkulasi.biaya || 0) >= (Number(aturanDiskon.minTransaksi) || 0);
    if (promo.status !== "aktif" || !masaBerlaku || !kuotaOk || !minOk) {
      return notify(
        "Kode promo tidak valid atau sudah tidak berlaku.",
        "error",
      );
    }
    setPromoDipilih(promo);
    setPilihSatu(null);
    notify(`Kode promo ${promo.kode} diterapkan!`);
  }

  return {
    memberDipilih,
    setMemberDipilih,
    kodePromoInput,
    setKodePromoInput,
    diskonCustomInput,
    setDiskonCustomInput,
    diskonCustomTipe,
    setDiskonCustomTipe,
    showPromoDiskon,
    setShowPromoDiskon,
    promoDipilih,
    setPromoDipilih,
    pilihSatu,
    setPilihSatu,
    hitungDiskon,
    terapkanPromo,
  };
}