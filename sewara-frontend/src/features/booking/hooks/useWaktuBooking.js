"use client";

import { useState } from "react";

const DURASI_CEPAT = [
  { label: "6 Jam", jam: 6 },
  { label: "12 Jam", jam: 12 },
  { label: "24 Jam", jam: 24 },
  { label: "3 Hari", jam: 72 },
  { label: "7 Hari", jam: 168 },
];

// State waktu sewa + handler chip durasi/custom. Aksi hitung keranjang diambil
// lewat keranjangRef (dipanggil saat event, bukan saat render) untuk memutus
// ketergantungan melingkar dengan useKeranjangBooking.
export function useWaktuBooking({ notify, keranjangRef }) {
  const [ambilWaktu, setAmbilWaktu] = useState(null);
  const [kembaliWaktu, setKembaliWaktu] = useState(null);
  const [showCustom, setShowCustom] = useState(false);
  const [selectedDurasi, setSelectedDurasi] = useState(null);

  function isiDurasi(jam) {
    if (!ambilWaktu) return notify("Isi waktu ambil dulu!", "error");
    const { cartRef, hitungTotal, revalidasiKeranjang } = keranjangRef.current;
    setShowCustom(false);
    setSelectedDurasi(jam);
    const k = new Date(ambilWaktu.getTime() + jam * 3600000);
    setKembaliWaktu(k);
    const ambilISO = new Date(ambilWaktu).toISOString();
    const kembaliISO = k.toISOString();
    hitungTotal(cartRef.current, ambilISO, kembaliISO);
    revalidasiKeranjang(ambilISO, kembaliISO);
  }

  function pilihCustom() {
    if (!ambilWaktu) return notify("Isi waktu ambil dulu!", "error");
    setShowCustom(true);
    setSelectedDurasi(null);
    if (!kembaliWaktu) {
      const { cartRef, hitungTotal, revalidasiKeranjang } = keranjangRef.current;
      const k = new Date(ambilWaktu.getTime() + 3600000);
      setKembaliWaktu(k);
      const ambilISO = new Date(ambilWaktu).toISOString();
      const kembaliISO = k.toISOString();
      hitungTotal(cartRef.current, ambilISO, kembaliISO);
      revalidasiKeranjang(ambilISO, kembaliISO);
    }
  }

  function gantiAmbil(waktu) {
    setAmbilWaktu(waktu);
    setSelectedDurasi(null);
    setShowCustom(false);
    setKembaliWaktu(null);
    const ambilISO = waktu ? new Date(waktu).toISOString() : "";
    setTimeout(() => {
      const { cartRef, hitungTotal } = keranjangRef.current;
      hitungTotal(cartRef.current, ambilISO, "");
    }, 0);
  }

  function gantiKembali(waktu) {
    setKembaliWaktu(waktu);
    setShowCustom(true);
    setSelectedDurasi(null);
    /* Override ISO eksplisit: state kembaliWaktu belum ke-update di closure ini.
       Tanpa override, hitungTotal pakai nilai lama → harga custom gak refresh. */
    const ambilISO = ambilWaktu ? new Date(ambilWaktu).toISOString() : "";
    const kembaliISO = waktu ? new Date(waktu).toISOString() : "";
    setTimeout(() => {
      const { cartRef, hitungTotal, revalidasiKeranjang } = keranjangRef.current;
      hitungTotal(cartRef.current, ambilISO, kembaliISO);
      revalidasiKeranjang(ambilISO, kembaliISO);
    }, 0);
  }

  return {
    ambilWaktu,
    setAmbilWaktu,
    kembaliWaktu,
    setKembaliWaktu,
    showCustom,
    setShowCustom,
    selectedDurasi,
    setSelectedDurasi,
    durasiCepat: DURASI_CEPAT,
    isiDurasi,
    pilihCustom,
    gantiAmbil,
    gantiKembali,
  };
}