"use client";

// State + aksi daftar barang (dan pilih S/N) pada modal edit transaksi.
import { useState } from "react";
import { bebasJumlahPerPeriode } from "@/features/inventory/lib/sn";
import { getStok } from "@/features/inventory/lib/stok";
import { kondisiUnit, catatanUnit } from "@/features/transactions/lib/kondisi";

export function useEditItems({
  inv,
  trxAll,
  trx,
  editForm,
  mulaiISO,
  selesaiISO,
  snsBebasCepat,
  notify,
}) {
  const [editItems, setEditItems] = useState(() =>
    JSON.parse(JSON.stringify(trx.items || [])),
  );
  const [editSelectedId, setEditSelectedId] = useState("");
  const [editSnModal, setEditSnModal] = useState(null);
  const [editSnOptions, setEditSnOptions] = useState([]);
  const [editSnDipilih, setEditSnDipilih] = useState("");
  const [showEditSn, setShowEditSn] = useState(false);

  function tambahEditItem() {
    if (!editSelectedId) return notify("Pilih barang dulu!", "error");
    const refBarang = inv.find((i) => i.id == editSelectedId);
    if (!refBarang) return notify("Barang tidak ditemukan!", "error");
    const mulai = editForm.waktu_ambil_rencana
      ? new Date(editForm.waktu_ambil_rencana).toISOString()
      : "";
    const selesai = editForm.waktu_kembali_rencana
      ? new Date(editForm.waktu_kembali_rencana).toISOString()
      : "";
    const stok =
      mulai && selesai
        ? bebasJumlahPerPeriode(inv, trxAll, refBarang, mulai, selesai, trx.id)
        : getStok(refBarang, inv);
    if (stok < 1) return notify("Stok habis!", "error");

    if (refBarang.jenis === "satuan") {
      const qtyInput = document.getElementById("edit_qty_input");
      const qty = Math.max(1, parseInt(qtyInput?.value || 1, 10) || 1);
      const exist = editItems.find((x) => x.idBarang == editSelectedId);
      const totalQty = (exist?.qty || 0) + qty;
      if (totalQty > stok)
        return notify(`Unit bebas tidak cukup (sisa ${stok}).`, "error");
      if (exist) {
        exist.qty = totalQty;
        exist.sn = "";
      } else {
        editItems.push({ idBarang: editSelectedId, ref: refBarang, qty, sn: "", subtotal: 0 });
      }
    } else {
      const qtyInput = document.getElementById("edit_qty_input");
      const qty = parseInt(qtyInput?.value || 1);
      const exist = editItems.find((x) => x.idBarang == editSelectedId);
      if (qty < 1 || qty + (exist?.qty || 0) > stok)
        return notify(`Unit bebas tidak cukup (sisa ${stok}).`, "error");
      if (exist) {
        exist.qty += qty;
      } else {
        editItems.push({
          idBarang: editSelectedId,
          ref: refBarang,
          qty,
          subtotal: 0,
        });
      }
    }
    setEditItems([...editItems]);
    // Refresh pilihan: produk & S/N kembali kosong utk input berikutnya
    setEditSelectedId("");
    setEditSnDipilih("");
    setEditSnOptions([]);
    setShowEditSn(false);
  }

  function hapusEditItem(idx) {
    editItems.splice(idx, 1);
    setEditItems([...editItems]);
  }

  function ubahQtyEdit(idx, nilai) {
    // Qty minimal 1 (sama seperti keranjang): tidak ada penghapusan otomatis.
    const qty = Math.max(1, parseInt(nilai, 10) || 1);
    const items = [...editItems];
    const item = items[idx];
    const mulai = editForm.waktu_ambil_rencana?.toISOString() || "";
    const selesai = editForm.waktu_kembali_rencana?.toISOString() || "";
    const stok = mulai && selesai
      ? bebasJumlahPerPeriode(inv, trxAll, item.ref, mulai, selesai, trx?.id)
      : getStok(item.ref, inv);
    if (qty > stok) return notify(`Unit bebas tidak cukup (sisa ${stok}).`, "error");
    const sns = (item.sn || "").split(", ").filter(Boolean);
    if (sns.length && sns.length !== qty) return notify("Jumlah S/N terkunci harus sama dengan jumlah unit.", "error");
    items[idx] = { ...item, qty };
    setEditItems(items);
  }

  // Satu modal untuk semua baris satuan (selaras modal booking/status sewa).
  function kunciSNEdit() {
    const mulai = editForm.waktu_ambil_rencana
      ? new Date(editForm.waktu_ambil_rencana).toISOString()
      : "";
    const selesai = editForm.waktu_kembali_rencana
      ? new Date(editForm.waktu_kembali_rencana).toISOString()
      : "";
    const entries = editItems
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => item?.ref?.jenis === "satuan")
      .map(({ item, idx }) => ({
        key: String(idx),
        nama: item.ref?.nama ?? "(barang tidak ditemukan)",
        butuh: item.qty || 1,
        bebas: snsBebasCepat(item.idBarang, mulai, selesai, trx.id),
        pilihan: (item.sn || "").split(", ").filter(Boolean),
      }));
    if (entries.length === 0) return;
    setEditSnModal(entries);
  }

  function simpanKunciSNEdit(entries) {
    const items = [...editItems];
    for (const e of entries) {
      const item = items[Number(e.key)];
      if (!item) continue;
      items[Number(e.key)] = { ...item, sn: (e.pilihan || []).join(", ") };
    }
    setEditItems(items);
    setEditSnModal(null);
  }

  function isiSnEdit(v) {
    const item = inv.find((i) => i.id == v);
    if (item?.jenis === "satuan") {
      setShowEditSn(true);
      setEditSnDipilih("");
      const snInEdit = editItems
        .filter((x) => x.idBarang == v)
        .flatMap((x) => x.sn.split(", "));
      const snBebas =
        mulaiISO && selesaiISO
          ? snsBebasCepat(item.id, mulaiISO, selesaiISO, trx.id)
          : [...(item.sns || [])];
      const snAvail = snBebas.filter(
        (s) => !snInEdit.includes(s) && kondisiUnit(item, s) !== "maintenance",
      );
      if (snAvail.length === 0) {
        setEditSnOptions([]);
        setEditSnDipilih("");
      } else {
        const opts = [];
        snAvail.forEach((s) => {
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
        setEditSnOptions(opts);
        const masihAda = opts.some(
          (o) => o.value === editSnDipilih && !o.disabled,
        );
        setEditSnDipilih(masihAda ? editSnDipilih : snAvail[0]); // auto-pilih S/N paling awal
      }
    } else {
      setShowEditSn(false);
      setEditSnOptions([]);
      setEditSnDipilih("");
    }
  }

  return {
    editItems,
    setEditItems,
    editSelectedId,
    setEditSelectedId,
    editSnModal,
    setEditSnModal,
    tambahEditItem,
    hapusEditItem,
    ubahQtyEdit,
    kunciSNEdit,
    simpanKunciSNEdit,
    isiSnEdit,
  };
}
