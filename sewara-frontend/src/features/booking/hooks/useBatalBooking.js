"use client";

import { useState } from "react";
import {
  updateInventory,
  tambahLogs,
  getNamaInvoice,
} from "@/lib/db";
import { getInventoryByIds } from "@/features/booking/api";
import {
  getTransactionsAktif,
  updateTransactions,
} from "@/features/transactions/api";
import { bangunIndeks, snsRujukLainIdx } from "@/features/booking/lib/stok";

// Alur batal booking: kembalikan S/N ke inventaris lalu tandai transaksi Dibatalkan.
export function useBatalBooking({ setLoading, refreshData, notify }) {
  const [batalModal, setBatalModal] = useState(null);

  function bukaBatal(t) {
    if (!t) return;
    if (t.status === "Disewa")
      return notify(
        "Barang sudah diambil, tidak bisa dibatalkan. Gunakan Terima Kembali di board Status Sewa.",
        "error",
      );
    // Buka modal DP Hangus (bukan confirm browser)
    setBatalModal(t);
  }

  async function prosesBatalBooking({ dp_hangus, dp_hangus_aturan }) {
    const t = batalModal;
    if (!t) return;
    setBatalModal(null);
    setLoading("Membatalkan booking...");
    try {
      const idsInv = new Set();
      (t.items || []).forEach((item) => {
        idsInv.add(item.idBarang);
        (item.ref?.komponen || []).forEach((k) => idsInv.add(k.idBarang));
        (item.assignedSNs || []).forEach((a) => idsInv.add(a.idKomp));
      });
      const rawInv = await getInventoryByIds([...idsInv]);
      const trxAllSebelum = await getTransactionsAktif();
      let tempInv = JSON.parse(JSON.stringify(rawInv));
      const idx = bangunIndeks(trxAllSebelum, rawInv);
      const invDiubah = new Set();

      for (let item of t.items) {
        if (item.ref?.jenis === "satuan") {
          let dbItem = tempInv.find((i) => i.id == item.idBarang);
          if (dbItem) {
            const rujuk = snsRujukLainIdx(idx, t.id, item.idBarang);
            let snList = (item.sn || "").split(", ").filter(Boolean);
            snList.forEach((s) => {
              if (!rujuk.has(s) && !dbItem.sns.includes(s)) dbItem.sns.push(s);
            });
            invDiubah.add(dbItem.id);
          }
        } else {
          for (let asn of item.assignedSNs || []) {
            let dbKomp = tempInv.find((i) => i.id == asn.idKomp);
            if (dbKomp) {
              const rujuk = snsRujukLainIdx(idx, t.id, asn.idKomp);
              asn.sns.forEach((s) => {
                if (!rujuk.has(s) && !dbKomp.sns.includes(s))
                  dbKomp.sns.push(s);
              });
              invDiubah.add(dbKomp.id);
            }
          }
        }
      }

      const namaPelayan = (await getNamaInvoice()) || "-";
      const log = {
        id: Date.now(),
        waktu: new Date().toISOString(),
        aktivitas: "Dibatalkan",
        detail: "-",
        catatan: "-",
        pelayan: namaPelayan,
        trx_info: `${t.penyewa} • ${t.no_invoice}`,
      };
      const trxBaru = {
        ...t,
        status: "Dibatalkan",
        waktu_kembali_aktual: new Date().toISOString(),
        dp_hangus: dp_hangus || 0,
        dp_hangus_aturan: dp_hangus_aturan || null,
        riwayatDilayani: [
          ...(t.riwayatDilayani || []),
          {
            aksi: "batalkan",
            nama: namaPelayan,
            tgl: new Date().toISOString(),
          },
        ],
      };
      const invUpdate = tempInv.filter((i) => invDiubah.has(i.id));
      if (!(await updateTransactions([trxBaru])))
        return notify("Gagal membatalkan booking. Silakan coba lagi.", "error");
      if (!(await updateInventory(invUpdate)))
        return notify(
          "Booking dibatalkan, tapi gagal mengembalikan stok. Cek inventaris!",
          "error",
        );
      if (!(await tambahLogs([log])))
        return notify("Booking dibatalkan, tapi gagal mencatat log.", "error");
      refreshData();
      notify(`Booking ${t.no_invoice} dibatalkan.`);
    } catch (err) {
      console.error("[Booking] Batal error:", err);
      notify("Gagal membatalkan booking.", "error");
    } finally {
      setLoading("");
    }
  }

  return { batalModal, setBatalModal, bukaBatal, prosesBatalBooking };
}
