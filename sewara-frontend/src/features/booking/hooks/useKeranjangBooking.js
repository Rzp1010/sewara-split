"use client";

import { useEffect, useRef, useState } from "react";
import { getStok } from "@/features/inventory/lib/stok";
import { bebasJumlahPerPeriode } from "@/features/inventory/lib/sn";
import { hitungDurasi, hitungSubtotal } from "@/features/transactions/lib/hitung";
import { kondisiUnit, catatanUnit } from "@/features/transactions/lib/kondisi";
import { snsBebasIdx } from "@/features/booking/lib/stok";

// Keranjang booking: item, kalkulasi harga, pilih katalog/S-N, kunci S/N.
export function useKeranjangBooking({
  inv,
  trx,
  ambilWaktu,
  kembaliWaktu,
  mulaiISO,
  selesaiISO,
  pakaiPeriode,
  indeks,
  snsBebasCepat,
  hitungStokBebas,
  snsTerpakaiCepat,
  notify,
}) {
  const [cart, setCart] = useState([]);
  const [kalkulasi, setKalkulasi] = useState({
    error: "Pilih waktu",
    biaya: 0,
    durasi_teks: "-",
  });
  const [selectedProductId, setSelectedProductId] = useState("");
  const [customItemOpen, setCustomItemOpen] = useState(false);
  const [customItemName, setCustomItemName] = useState("");
  const [customItemPrice, setCustomItemPrice] = useState("");
  const [snOptions, setSnOptions] = useState([]);
  const [snDipilih, setSnDipilih] = useState("");
  const [snKeranjang, setSnKeranjang] = useState(null);
  const cartRef = useRef(cart);
  const hitungTotalRef = useRef(null);

  function hitungTotal(daftar, ambilOverride, kembaliOverride) {
    const ambil =
      ambilOverride || (ambilWaktu ? new Date(ambilWaktu).toISOString() : "");
    const kembali =
      kembaliOverride ||
      (kembaliWaktu ? new Date(kembaliWaktu).toISOString() : "");
    const dur = hitungDurasi(ambil, kembali);

    if (dur.error) {
      setCart(daftar);
      setKalkulasi({ error: dur.error, biaya: 0, durasi_teks: dur.error });
      return;
    }

    let totalBiaya = 0;
    const updated = daftar.map((item) => {
      const sub = item.custom ? Number(item.hargaSatuan) || 0 : hitungSubtotal(item, dur);
      const subtotal = sub * item.qty;
      totalBiaya += subtotal;
      return { ...item, hargaSatuan: sub, subtotal };
    });
    setCart(updated);
    setKalkulasi({
      error: null,
      biaya: totalBiaya,
      durasi_teks: dur.durasi_teks,
      totalJam: dur.totalJam,
    });
  }

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    hitungTotalRef.current = hitungTotal;
  });

  useEffect(() => {
    if (!ambilWaktu || !kembaliWaktu || cart.length === 0) return;
    const ambilISO = new Date(ambilWaktu).toISOString();
    const kembaliISO = new Date(kembaliWaktu).toISOString();
    queueMicrotask(() => {
      hitungTotalRef.current?.(cartRef.current, ambilISO, kembaliISO);
    });
  }, [ambilWaktu, kembaliWaktu, cart.length]);

  function pilihKatalog(id) {
    if (!id) return;
    const item = inv.find((i) => i.id == id);
    if (!item) return;
    if (item.jenis === "satuan") {
      const snDiCart = cartRef.current
        .filter((c) => c.idBarang == item.id)
        .flatMap((c) => (c.sn || "").split(", "));
      const snBebas =
        mulaiISO && selesaiISO
          ? snsBebasIdx(indeks, item.id, mulaiISO, selesaiISO)
          : [...(item.sns || [])];
      // Maintenance tak boleh disewa; sembunyikan dari opsi (server tetap otoritatif).
      const snTersedia = snBebas.filter(
        (s) => !snDiCart.includes(s) && kondisiUnit(item, s) !== "maintenance",
      );
      if (snTersedia.length === 0) {
        setSnOptions([]);
        setSnDipilih("");
      } else {
        const opts = [];
        snTersedia.forEach((s) => {
          const catatan = catatanUnit(item, s);
          const bermasalah = kondisiUnit(item, s) === "bermasalah";
          opts.push({
            value: s,
            label: `S/N: ${s}${bermasalah ? " ⚠ Bermasalah" : ""}`,
            title: catatan || undefined,
          });
        });
        if (!mulaiISO || !selesaiISO)
          opts.push({
            value: "",
            label: "Ketersediaan per tanggal: isi waktu ambil/kembali dulu",
            disabled: true,
          });
        setSnOptions(opts);
        setSnDipilih(snTersedia[0]); // auto-pilih S/N paling awal
      }
    } else {
      setSnDipilih("");
      setSnOptions([]);
    }
  }

  function tambahKeKeranjang() {
    const idBarang = selectedProductId;
    if (!idBarang) return;
    const refBarang = inv.find((i) => i.id == idBarang);
    if (!refBarang) return;
    const c = [...cartRef.current];
    const exist = c.find((item) => item.idBarang == idBarang);
    const stok = pakaiPeriode
      ? bebasJumlahPerPeriode(inv, trx, refBarang, mulaiISO, selesaiISO)
      : getStok(refBarang, inv);
    const qtyBaru = exist ? exist.qty + 1 : 1;
    if (qtyBaru > stok)
      return notify(`Unit bebas tidak cukup (sisa ${stok}).`, "error");

    if (exist) {
      if (exist.sn) notify("S/N yang dikunci dilepas karena jumlah unit berubah.", "warning");
      exist.qty = qtyBaru;
      if (refBarang.jenis === "satuan") exist.sn = "";
    } else {
      c.push({
        idBarang,
        ref: refBarang,
        qty: 1,
        sn: refBarang.jenis === "satuan" ? "" : undefined,
        subtotal: 0,
      });
    }
    hitungTotal(c);
    setSelectedProductId("");
    setSnDipilih("");
    setSnOptions([]);
  }

  function tambahItemCustom() {
    const nama = customItemName.trim();
    const harga = Number(String(customItemPrice).replace(/\D/g, ""));
    if (!nama) return notify("Nama barang wajib diisi.", "error");
    if (!Number.isSafeInteger(harga) || harga <= 0)
      return notify("Harga harus lebih dari 0.", "error");
    hitungTotal([
      ...cartRef.current,
      {
        idBarang: `custom-${crypto.randomUUID()}`,
        custom: true,
        ref: { nama, jenis: "custom" },
        qty: 1,
        hargaSatuan: harga,
        subtotal: harga,
      },
    ]);
    setCustomItemName("");
    setCustomItemPrice("");
    setCustomItemOpen(false);
  }

  function hapusDariKeranjang(idx) {
    const c = [...cartRef.current];
    c.splice(idx, 1);
    hitungTotal(c);
  }

  function ubahQtyKeranjang(idx, nilai) {
    const c = [...cartRef.current];
    // Qty minimal 1: kolom tidak lagi bisa 0, jadi item tidak pernah terhapus
    // otomatis dari sini (hapus hanya lewat tombol Hapus).
    const qty = Math.max(1, parseInt(nilai, 10) || 1);
    const item = c[idx];
    if (item.custom) return;
    const stok = pakaiPeriode
      ? bebasJumlahPerPeriode(inv, trx, item.ref, mulaiISO, selesaiISO)
      : getStok(item.ref, inv);
    if (qty > stok)
      return notify(`Unit bebas tidak cukup (sisa ${stok}).`, "error");
    const sns = (item.sn || "").split(", ").filter(Boolean);
    if (sns.length && sns.length !== qty)
      return notify("Jumlah S/N terkunci harus sama dengan jumlah unit.", "error");
    item.qty = qty;
    hitungTotal(c);
  }

  // Satu modal untuk seluruh keranjang: barang satuan yang belum dikunci S/N
  // ikut tampil sekaligus, bukan satu baris per modal.
  function kunciSNKeranjang() {
    const entries = cartRef.current
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => item.ref?.jenis === "satuan")
      .map(({ item, idx }) => ({
        key: String(idx),
        nama: item.ref?.nama ?? "(barang tidak ditemukan)",
        butuh: item.qty || 1,
        bebas: snsBebasCepat(item.idBarang, mulaiISO, selesaiISO),
        pilihan: (item.sn || "").split(", ").filter(Boolean),
      }));
    if (entries.length === 0) return;
    setSnKeranjang(entries);
  }

  function simpanKunciSNKeranjang(entries) {
    const c = [...cartRef.current];
    for (const e of entries) {
      const item = c[Number(e.key)];
      if (!item) continue;
      item.sn = (e.pilihan || []).join(", ");
    }
    hitungTotal(c);
    setSnKeranjang(null);
  }

  function revalidasiKeranjang(mulai, selesai) {
    if (!mulai || !selesai) return;
    const c = [...cartRef.current];
    const hasil = [];
    let berubah = false;
    c.forEach((item) => {
      if (item.custom) {
        hasil.push(item);
        return;
      }
      if (item.ref.jenis === "satuan") {
        if (!item.sn) {
          hasil.push(item);
          return;
        }
        const terpakai = snsTerpakaiCepat(item.idBarang, mulai, selesai);
        const snsBaru = item.sn
          .split(", ")
          .filter((s) => !terpakai.includes(s));
        if (snsBaru.length !== item.sn.split(", ").length) berubah = true;
        if (snsBaru.length > 0)
          hasil.push({ ...item, sn: snsBaru.join(", "), qty: snsBaru.length });
      } else {
        const stok = hitungStokBebas(item.ref, mulai, selesai);
        const qtyBaru = Math.min(item.qty, stok);
        if (qtyBaru !== item.qty) berubah = true;
        if (qtyBaru > 0) hasil.push({ ...item, qty: qtyBaru });
      }
    });
    if (berubah) {
      notify(
        "Waktu diganti: barang yang bertabrakan di periode baru dihapus/disesuaikan.",
        "error",
      );
      hitungTotal(hasil);
    } else {
      hitungTotal(c);
    }
  }

  return {
    cart,
    setCart,
    kalkulasi,
    setKalkulasi,
    selectedProductId,
    setSelectedProductId,
    customItemOpen,
    setCustomItemOpen,
    customItemName,
    setCustomItemName,
    customItemPrice,
    setCustomItemPrice,
    snOptions,
    setSnOptions,
    snDipilih,
    setSnDipilih,
    snKeranjang,
    setSnKeranjang,
    cartRef,
    hitungTotal,
    pilihKatalog,
    tambahKeKeranjang,
    tambahItemCustom,
    hapusDariKeranjang,
    ubahQtyKeranjang,
    kunciSNKeranjang,
    simpanKunciSNKeranjang,
    revalidasiKeranjang,
  };
}