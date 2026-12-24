"use client";

import { updateInventory, tambahLogs, getNamaInvoice } from "@/lib/db";
import { getInventoryByIds, pakaiPromo } from "@/features/booking/api";
import { getSetting } from "@/lib/settings";
import { getTransactionsAktif, updateTransactions, tambahTransactions, getLastDbError, buatIDUnik, uploadBuktiBayar } from "@/features/transactions/api";
import { bebasJumlahPerPeriode } from "@/features/inventory/lib/sn";
import {
  bangunIndeks,
  snsTerpakaiIdx,
  hitungStokIdx,
  batasAmbilMundur,
} from "@/features/booking/lib/stok";
import {
  cariBookingSama,
  susunTransaksiBooking,
  susunMergeTarget,
} from "@/features/booking/lib/susun";

// Aksi simpan booking baru / gabung ke booking sama. Body dipindah apa adanya
// dari FormBookingBaru; semua state masuk lewat parameter.
export function useSimpanBooking({
  notify,
  confirmChoice,
  onSukses,
  namaPenyewa,
  hp_penyewa,
  alamat_penyewa,
  jaminanTerpilih,
  kalkulasi,
  cartRef,
  dpJumlah,
  dpMetode,
  buktiFile,
  ambilWaktu,
  kembaliWaktu,
  hitungDiskon,
  memberDipilih,
  promoDipilih,
  inv,
  buildPrintilanSnapshot,
  resetFormBooking,
  setLoading,
}) {
  async function buatBooking() {
    const pyw = namaPenyewa;
    const hp = hp_penyewa;
    const alamat = alamat_penyewa;
    const jaminan = jaminanTerpilih;
    if (!pyw || !hp) return notify("Lengkapi Identitas!", "error");
    if (!jaminan.length) return notify("Pilih minimal 1 jaminan.", "error");
    if (kalkulasi.error) return notify(kalkulasi.error, "error");
    const c = JSON.parse(JSON.stringify(cartRef.current));
    if (c.length === 0) return notify("Keranjang kosong!", "error");

    const dpWajib = getSetting("aturan_dp", "bebas") === "wajib";
    const dp = parseFloat(dpJumlah) || 0;
    if (dpWajib && dp <= 0)
      return notify(
        "Aturan DP aktif: wajib mengisi uang muka (DP) sebelum booking disimpan!",
        "error",
      );
    if (dp > hitungDiskon(kalkulasi.biaya).biayaAkhir)
      return notify("DP tidak boleh melebihi total biaya.", "error");

    const ambilISO = ambilWaktu ? new Date(ambilWaktu).toISOString() : "";
    const kembaliISO = kembaliWaktu ? new Date(kembaliWaktu).toISOString() : "";
    if (!ambilISO || !kembaliISO)
      return notify("Isi waktu ambil & kembali!", "error");

    setLoading("Menyimpan booking...");
    try {
      const idsInv = new Set();
      c.filter((item) => !item.custom).forEach((item) => {
        idsInv.add(item.idBarang);
        (item.ref.komponen || []).forEach((k) => idsInv.add(k.idBarang));
      });
      const rawInv = await getInventoryByIds([...idsInv]);
      const trxAllSebelum = await getTransactionsAktif();
      let tempInv = JSON.parse(JSON.stringify(rawInv));
      const idx = bangunIndeks(trxAllSebelum, rawInv);

      const gabungStatus = getSetting("gabung_status", "booking");
      let mergeTarget = cariBookingSama(trxAllSebelum, {
        gabungStatus,
        penyewa: pyw,
        hp,
        alamat,
        jaminan,
        ambilISO,
        kembaliISO,
      });
      if (mergeTarget) {
        const pilihan = await confirmChoice(
          `Penyewa yang sama (${pyw}) sudah punya booking aktif ${mergeTarget.no_invoice} dengan periode sama persis. Gabungkan item baru ke booking tersebut?`,
          [
            {
              label: "Gabungkan ke Booking",
              value: "gabung",
              bg: "bg-[var(--color-success)] text-white",
            },
            {
              label: "Pisah (Buat Booking Baru)",
              value: "pisah",
              bg: "bg-[var(--ui-blue)] text-white",
            },
          ],
          { icon: "gabung" },
        );
        if (pilihan === null) return;
        if (pilihan !== "gabung") mergeTarget = null;
      }

      const excludeId = mergeTarget ? mergeTarget.id : undefined;

      for (let item of c) {
        if (item.custom) continue;
        const refInventaris = rawInv.find((i) => i.id == item.idBarang) || item.ref;
        const bebas = bebasJumlahPerPeriode(inv, trxAllSebelum, refInventaris, ambilISO, kembaliISO, excludeId);
        if (item.qty > bebas)
          return notify(`Unit bebas tidak cukup untuk ${item.ref.nama} (sisa ${bebas}).`, "error");
        if (item.ref.jenis === "satuan") {
          const snsTerkunci = (item.sn || "").split(", ").filter(Boolean);
          if (snsTerkunci.length && snsTerkunci.length !== item.qty)
            return notify("Jumlah S/N terkunci harus sama dengan jumlah unit.", "error");
          const terpakai = snsTerpakaiIdx(
            idx,
            item.idBarang,
            ambilISO,
            kembaliISO,
            excludeId,
          );
          for (let s of (item.sn || "").split(", ").filter(Boolean)) {
            if (terpakai.includes(s))
              return notify(
                `S/N ${s} pada ${item.ref.nama} sudah di-booking pada periode tersebut.`,
                "error",
              );
            if (mergeTarget) {
              const duplikat = (mergeTarget.items || []).some(
                (it) =>
                  it.idBarang == item.idBarang &&
                  (it.sn || "").split(", ").includes(s),
              );
              if (duplikat)
                return notify(
                  `S/N ${s} pada ${item.ref.nama} sudah ada di booking ${mergeTarget.no_invoice}.`,
                  "error",
                );
            }
          }
        } else {
          const stokBebas = hitungStokIdx(
            idx,
            item.ref,
            ambilISO,
            kembaliISO,
            excludeId,
          );
          if (item.qty > stokBebas)
            return notify(
              `Stok ${item.ref.nama} tidak cukup pada periode tersebut.`,
              "error",
            );
        }
      }

      const invDiubah = new Set();
      for (let item of c) {
        if (item.custom) continue;
        if (item.ref.jenis === "satuan") {
          let dbItem = tempInv.find((i) => i.id == item.idBarang);
          if (!dbItem)
            return notify(
              `Barang ${item.ref.nama} tidak ditemukan di inventaris!`,
              "error",
            );
          let snList = (item.sn || "").split(", ").filter(Boolean);
          for (let s of snList) {
            let snIdx = (dbItem.sns || []).indexOf(s);
            if (snIdx !== -1) dbItem.sns.splice(snIdx, 1);
          }
          if (snList.length) invDiubah.add(dbItem.id);
        }
        // Paket: S/N komponen dipilih saat Serahkan (status/page.js), jadi tidak
        // ada yang dicadangkan di sini; biarkan assignedSNs apa adanya.
      }
      const invUpdate = tempInv.filter((i) => invDiubah.has(i.id));

      if (mergeTarget) {
        const d = hitungDiskon(
          kalkulasi.biaya,
          undefined,
          undefined,
          Date.now(),
        );
        const target = susunMergeTarget(mergeTarget, {
          cart: c,
          diskon: d,
          dp,
          dpMetode,
          memberDipilih,
          promoDipilih,
          biayaAsli: kalkulasi.biaya,
        });

        if (!(await updateTransactions([target])))
          return notify(
            getLastDbError() ||
              "Gagal menggabungkan item ke booking. Silakan coba lagi.",
            "error",
          );
        if (dp > 0 && buktiFile) {
          const idxBaru = target.pembayaran.riwayatBayar.length - 1;
          const path = await uploadBuktiBayar(buktiFile, target.id);
          if (!path) {
            notify("Pembayaran tercatat, tapi foto bukti gagal diupload.", "warning");
          } else {
            target.pembayaran.riwayatBayar[idxBaru] = {
              ...target.pembayaran.riwayatBayar[idxBaru],
              bukti: path,
            };
            await updateTransactions([target]);
          }
        }
        if (promoDipilih) {
          const r = await pakaiPromo(promoDipilih.id);
          if (!r.ok) notify("Gagal menerapkan promo: " + r.error, "error");
        }
        if (!(await updateInventory(invUpdate)))
          return notify(
            "Booking digabung, tapi gagal memperbarui stok. Cek inventaris!",
            "error",
          );

        const namaPelayanMerge = (await getNamaInvoice()) || "-";
        const log = {
          id: Date.now(),
          waktu: new Date().toISOString(),
          aktivitas: "Item Ditambahkan",
          detail: "-",
          catatan: "Item tambahan digabung ke booking",
          pelayan: namaPelayanMerge,
          trx_info: `${target.penyewa} • ${target.no_invoice}`,
        };
        if (!(await tambahLogs([log])))
          return notify("Booking digabung, tapi gagal mencatat log.", "error");

        resetFormBooking();
        onSukses?.(target);
        notify(`Item digabungkan ke booking ${target.no_invoice}!`);
        return;
      }

      const namaPelayan = (await getNamaInvoice()) || "-";
      const d = hitungDiskon(kalkulasi.biaya, undefined, undefined, Date.now());
      const trxBaru = susunTransaksiBooking({
        id: Date.now(),
        noInvoice: await buatIDUnik(),
        penyewa: pyw,
        hp,
        alamat,
        jaminan,
        ambilISO,
        kembaliISO,
        durasiTeks: kalkulasi.durasi_teks,
        cart: c,
        diskon: d,
        memberDipilih,
        promoDipilih,
        dp,
        dpMetode,
        namaPelayan,
        printilan: buildPrintilanSnapshot(),
        biayaAsli: kalkulasi.biaya,
      });

      if (
        ambilWaktu &&
        new Date(ambilWaktu).getTime() < batasAmbilMundur().getTime()
      ) {
        return notify(
          "Waktu ambil terlalu mundur (maksimal 1/2 jam ke belakang).",
          "error",
        );
      }
      const okSimpan = await tambahTransactions([trxBaru]);
      if (!okSimpan) {
        const pesan = getLastDbError();
        return notify(
          pesan || "Gagal menyimpan booking. Silakan coba lagi.",
          "error",
        );
      }
      if (dp > 0 && buktiFile) {
        const path = await uploadBuktiBayar(buktiFile, trxBaru.id);
        if (!path) {
          notify("Pembayaran tercatat, tapi foto bukti gagal diupload.", "warning");
        } else {
          trxBaru.pembayaran.riwayatBayar[0].bukti = path;
          await updateTransactions([trxBaru]);
        }
      }
      if (promoDipilih) {
        const r = await pakaiPromo(promoDipilih.id);
        if (!r.ok) notify("Gagal menerapkan promo: " + r.error, "error");
      }

      const okInv = await updateInventory(invUpdate);
      if (!okInv)
        return notify(
          "Booking tersimpan, tapi gagal memperbarui stok. Cek inventaris!",
          "error",
        );

      resetFormBooking();
      onSukses?.(trxBaru);
      notify(`Booking berhasil! Invoice: ${trxBaru.no_invoice}`);
    } catch (err) {
      // Rejection API tidak boleh hilang diam-diam: sebelumnya hanya `finally`
      // yang me-reset loading, tanpa pesan yang bisa dipulihkan pengguna.
      console.error("[Booking] Simpan error:", err);
      notify(
        err?.message || "Gagal menyimpan booking. Silakan coba lagi.",
        "error",
      );
    } finally {
      setLoading("");
    }
  }

  return { buatBooking };
}
