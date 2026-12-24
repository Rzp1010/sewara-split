"use client";

// Validasi + simpan perubahan modal edit transaksi (dipindah verbatim dari
// ModalEditTransaksi). Semua state masuk lewat parameter.
import { updateInventory, getNamaInvoice } from "@/lib/db";
import { getInventoryByIds, validasiPromo, pakaiPromo } from "@/features/booking/api";
import { getSetting } from "@/lib/settings";
import { getTransactionsAktif, updateTransactions, getLastDbError } from "@/features/transactions/api";
import { getFITUR } from "@/lib/features";
import { hpNormal } from "@/lib/penyewa";
import { parseJaminan } from "@/features/booking/lib/jaminan";
import { promoSudahKadaluarsa } from "@/features/booking/lib/kadaluarsa";
import { hitungDiskonMurni } from "@/features/booking/lib/diskon";
import {
  bangunIndeks,
  hitungStokIdx,
  snsRujukLainIdx,
  snsTerpakaiIdx,
} from "@/features/booking/lib/stok";
import { bebasJumlahPerPeriode } from "@/features/inventory/lib/sn";
import { hitungDurasi, hitungSubtotal } from "@/features/transactions/lib/hitung";
import { formatRupiah } from "@/lib/format";

export function useSimpanEdit({
  trx,
  inv,
  notify,
  setLoading,
  onClose,
  onSaved,
  editForm,
  editItems,
  editPrintilanTerpilih,
  editPrintilanCustom,
  printilanMode,
  printilanDaftar,
  diskonCustomInput,
  diskonCustomTipe,
  diskonCustomDirty,
  diskonCustomLama,
  diskonTersimpanAda,
  memberDiskonId,
  memberDiskonTerpilih,
  kodePromoEdit,
  promoTerpilih,
  promoTerapkanUlang,
  pilihSatu,
  aturanDiskon,
  adaPembayaran,
  adaPerubahan,
  lewatJamTutup,
  konfirmasiEdit,
  setKonfirmasiEdit,
}) {
  function buildPrintilanSnapshot(terpilih, custom) {
    return {
      mode: printilanMode,
      daftar: printilanDaftar,
      terpilih,
      custom: String(custom || "").trim(),
    };
  }

  async function simpanEdit() {
    const t = trx;
    if (!t || !adaPerubahan) return;
    const promoBerubah = (trx.diskon?.kodePromo || "") !== (kodePromoEdit || "");
    const ambil = editForm.waktu_ambil_rencana?.toISOString() || "";
    const kembali = editForm.waktu_kembali_rencana?.toISOString() || "";
    const dur = hitungDurasi(ambil, kembali);
    if (dur.error) return notify(dur.error, "error");
    if (lewatJamTutup(editForm.waktu_kembali_rencana))
      notify(
        `Waktu kembali lewat jam tutup (${parseInt(getSetting("jam_tutup", "22"), 10) || 22}.00). Perubahan tetap tersimpan.`,
        "warning",
      );

    setLoading("Menyimpan perubahan jadwal...");
    try {
      const idsInv = new Set();
      const kumpulIds = (daftar) =>
        daftar.forEach((item) => {
          idsInv.add(item.idBarang);
          (item.ref?.komponen || []).forEach((k) => idsInv.add(k.idBarang));
          (item.assignedSNs || []).forEach((a) => idsInv.add(a.idKomp));
        });
      kumpulIds(t.items || []);
      kumpulIds(editItems);
      const rawInv = await getInventoryByIds([...idsInv]);
      const trxAllSebelum = await getTransactionsAktif();
      let tempInv = JSON.parse(JSON.stringify(rawInv));
      const idx = bangunIndeks(trxAllSebelum, rawInv);
      const invDiubah = new Set();

      // Kembalikan stok barang lama (hanya bila tidak dipakai transaksi aktif lain)
      for (let item of t.items) {
        if (item.ref.jenis === "satuan") {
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

      // Validasi periode baru terhadap transaksi lain
      for (let item of editItems) {
        if (item.custom || item.item_type === "custom" || item.jenis === "custom" || item.ref?.jenis === "custom") continue;
        const refInventaris = rawInv.find((i) => i.id == item.idBarang || i.id == item.inventory_id) || item.ref;
        const stokBebasJumlah = bebasJumlahPerPeriode(inv, trxAllSebelum, refInventaris, ambil, kembali, t.id);
        if (item.qty > stokBebasJumlah)
          return notify(`Unit bebas tidak cukup untuk ${item.ref?.nama ?? "barang tidak ditemukan"} (sisa ${stokBebasJumlah}).`, "error");
        if (item.ref.jenis === "satuan") {
          const snsTerkunci = (item.sn || "").split(", ").filter(Boolean);
          if (snsTerkunci.length && snsTerkunci.length !== item.qty)
            return notify("Jumlah S/N terkunci harus sama dengan jumlah unit.", "error");
          const terpakai = snsTerpakaiIdx(
            idx,
            item.idBarang,
            ambil,
            kembali,
            t.id,
          );
          for (let s of (item.sn || "").split(", ").filter(Boolean)) {
            if (terpakai.includes(s))
              return notify(
                `S/N ${s} pada ${item.ref?.nama ?? "barang tidak ditemukan"} sudah di-booking pada periode tersebut.`,
                "error",
              );
          }
        } else {
          const stokBebas = hitungStokIdx(idx, item.ref, ambil, kembali, t.id);
          if (item.qty > stokBebas)
            return notify(
              `Stok ${item.ref?.nama ?? "barang tidak ditemukan"} tidak cukup pada periode tersebut.`,
              "error",
            );
        }
      }

      // Kurangi stok untuk barang baru di editItems (pakai salinan agar tidak memutasi state)
      const editItemsBaru = editItems.map((item) => ({ ...item }));
      for (let item of editItemsBaru) {
        if (item.ref.jenis === "satuan") {
          let dbItem = tempInv.find((i) => i.id == item.idBarang);
          if (!dbItem)
            return notify(`Barang ${item.ref?.nama ?? "barang tidak ditemukan"} tidak ditemukan!`, "error");
          let snList = (item.sn || "").split(", ").filter(Boolean);
          for (let s of snList) {
            let snIdx = (dbItem.sns || []).indexOf(s);
            if (snIdx !== -1) dbItem.sns.splice(snIdx, 1);
          }
          if (snList.length) invDiubah.add(dbItem.id);
        }
        // Paket: S/N komponen dipilih saat Serahkan; tidak ada pencadangan di sini.
      }

      let totalBiaya = 0;
      editItemsBaru.forEach((item) => {
        const sub = hitungSubtotal(item, dur);
        item.hargaSatuan = sub;
        item.subtotal = sub * item.qty;
        totalBiaya += item.subtotal;
      });

      const memberDiskon = memberDiskonTerpilih;
      const promoDiskon = kodePromoEdit ? promoTerpilih : null;
      if (kodePromoEdit && !promoDiskon) return notify("Promo yang dipilih tidak tersedia. Terapkan ulang atau hapus promo.", "error");
      const now = Date.now();
      if (promoDiskon && promoBerubah && !promoTerapkanUlang) return notify("Terapkan ulang promo yang dipilih sebelum menyimpan.", "error");
      if (promoBerubah && !promoDiskon && t.diskon?.kodePromo) return notify("Gunakan tombol Hapus untuk menghapus promo aktif.", "error");
      if (promoDiskon && (promoBerubah || promoTerapkanUlang)) {
        const validasi = await validasiPromo(promoDiskon.id);
        if (!validasi.ok) return notify(validasi.error || "Promo tidak valid atau kuotanya habis.", "error");
        if ((promoDiskon.kuota != null && Number(promoDiskon.terpakai || 0) >= Number(promoDiskon.kuota)) || totalBiaya < aturanDiskon.minTransaksi)
          return notify("Promo tidak memenuhi kuota atau minimum transaksi.", "error");
      }
      const diskonEditDiaktif = getFITUR().memberPromo && (diskonTersimpanAda || Boolean(memberDiskonId || kodePromoEdit || promoTerapkanUlang || diskonCustomDirty));
      const customHitung = !diskonEditDiaktif ? "0" : diskonCustomDirty ? diskonCustomInput : String(diskonCustomLama || "");
      const customTipeHitung = diskonCustomDirty ? diskonCustomTipe : "Rp";
      const pilihDiskon = (member) => hitungDiskonMurni(totalBiaya, {
        member,
        promo: promoDiskon,
        totalJam: dur.totalJam,
        aturanDiskon,
        pilihSatu,
        diskonCustomInput: customHitung,
        diskonCustomTipe: customTipeHitung,
        now,
        fiturMemberPromo: getFITUR().memberPromo,
        promoKadaluarsa: promoSudahKadaluarsa,
      });
      let dEdit = diskonEditDiaktif
        ? pilihDiskon(memberDiskon)
        : { totalDiskon: 0, biayaAkhir: totalBiaya, diskonMember: 0, diskonPromo: 0, diskonCustom: 0, persenEfektif: 0, sumberDiskon: null };
      if (diskonEditDiaktif && aturanDiskon.stack === "satu" && memberDiskon && promoDiskon && !pilihSatu)
        return notify("Pilih Diskon Member atau Diskon Promo sebelum menyimpan.", "error");
      if (diskonEditDiaktif && promoDiskon && dEdit.diskonPromo === 0)
        return notify("Promo tidak memenuhi syarat transaksi saat ini.", "error");
      const dendaLama = Number(t.denda) || 0;
      const totalBaru = dEdit.biayaAkhir + dendaLama;
      const diskonBaru = diskonEditDiaktif ? {
        memberId: memberDiskon?.id || null,
        memberNama: memberDiskon?.nama || null,
        diskonMember: dEdit.diskonMember,
        memberPersen: dEdit.persenEfektif,
        memberSumber: dEdit.sumberDiskon,
        kodePromo: promoDiskon?.kode || null,
        pilihSatu: aturanDiskon.stack === "satu" ? pilihSatu : null,
        diskonPromo: dEdit.diskonPromo,
        diskonCustomNilai: Number(String(customHitung).replace(/\D/g, "")) || 0,
        diskonCustomTipe: customTipeHitung,
        diskonCustom: dEdit.diskonCustom,
        totalDiskon: dEdit.totalDiskon,
        biayaAsli: totalBiaya,
      } : null;
      const diskonTersimpanBaru = diskonEditDiaktif && dEdit.totalDiskon > 0 ? diskonBaru : null;
      const biayaAkhirBaru = dEdit.biayaAkhir;
      const perubahan = [];
      const penyewaBerubah = editForm.penyewa !== t.penyewa || hpNormal(editForm.hp_penyewa) !== hpNormal(t.hp_penyewa) || editForm.alamat_penyewa !== (t.alamat_penyewa || "");
      const jaminanBerubah = JSON.stringify((editForm.jaminan_sewa || []).slice().sort()) !== JSON.stringify(parseJaminan(t.jaminan_sewa).slice().sort());
      const ambilLama = t.waktu_ambil_rencana ? new Date(t.waktu_ambil_rencana).toLocaleString("id-ID") : "-";
      const kembaliLama = t.waktu_kembali_rencana ? new Date(t.waktu_kembali_rencana).toLocaleString("id-ID") : "-";
      const ambilBaru = editForm.waktu_ambil_rencana?.toLocaleString("id-ID") || "-";
      const kembaliBaru = editForm.waktu_kembali_rencana?.toLocaleString("id-ID") || "-";
      const ambilLamaISO = t.waktu_ambil_rencana ? new Date(t.waktu_ambil_rencana).toISOString() : "";
      const kembaliLamaISO = t.waktu_kembali_rencana ? new Date(t.waktu_kembali_rencana).toISOString() : "";
      const ambilBerubah = (ambil || "") !== ambilLamaISO;
      const kembaliBerubah = (kembali || "") !== kembaliLamaISO;
      const itemBerubah = JSON.stringify(editItemsBaru) !== JSON.stringify(t.items || []);
      const aksesorisBerubah = JSON.stringify(editPrintilanTerpilih) !== JSON.stringify(t.printilan?.terpilih || []) || editPrintilanCustom !== (t.printilan?.custom || "");
      const diskonCustomBerubah = Number(dEdit.diskonCustom) !== Number(t.diskon?.diskonCustom || 0);
      const diskonBerubah = JSON.stringify(diskonTersimpanBaru) !== JSON.stringify(t.diskon || null);
      const biayaTersimpan = Number(t.biaya) || (Number(t.total_akhir || 0) - (Number(t.denda) || 0));
      const perubahanFinansial = biayaAkhirBaru !== biayaTersimpan || totalBaru !== Number(t.total_akhir || 0) || JSON.stringify(diskonTersimpanBaru) !== JSON.stringify(t.diskon || null);
      const namaPelayan = (await getNamaInvoice()) || "-";
      const trxBaru = {
        ...t,
        items: editItemsBaru,
        penyewa: editForm.penyewa,
        hp_penyewa: hpNormal(editForm.hp_penyewa),
        alamat_penyewa: editForm.alamat_penyewa,
        jaminan_sewa: editForm.jaminan_sewa,
        waktu_ambil_rencana: ambil,
        waktu_kembali_rencana: kembali,
        durasi_teks: dur.durasi_teks,
        biaya: biayaAkhirBaru,
        total_akhir: totalBaru,
        diskon: diskonTersimpanBaru,
        konfirmasi_perubahan_total: adaPembayaran && perubahanFinansial,
        riwayatDilayani: [...(t.riwayatDilayani || []), { aksi: "edit", nama: namaPelayan, tgl: new Date().toISOString() }],
        dilayani_oleh: namaPelayan,
        printilan: buildPrintilanSnapshot(editPrintilanTerpilih, editPrintilanCustom),
      };
      const invUpdate = tempInv.filter((i) => invDiubah.has(i.id));
      if (penyewaBerubah) {
        const barisPenyewa = [];
        if ((editForm.penyewa || "") !== (t.penyewa || "")) barisPenyewa.push(["Nama", t.penyewa || "-", editForm.penyewa || "-"]);
        if (hpNormal(editForm.hp_penyewa) !== hpNormal(t.hp_penyewa)) barisPenyewa.push(["No. HP", t.hp_penyewa || "-", editForm.hp_penyewa || "-"]);
        if ((editForm.alamat_penyewa || "") !== (t.alamat_penyewa || "")) barisPenyewa.push(["Alamat", t.alamat_penyewa || "-", editForm.alamat_penyewa || "-"]);
        if (barisPenyewa.length) perubahan.push({ grup: "Penyewa", baris: barisPenyewa });
      }
      if (jaminanBerubah) perubahan.push({ grup: "Penyewa", baris: [["Jaminan", parseJaminan(t.jaminan_sewa).join(", ") || "-", (editForm.jaminan_sewa || []).join(", ") || "-"]] });
      if (ambilBerubah || kembaliBerubah) perubahan.push({ grup: "Jadwal", baris: [...(ambilBerubah ? [["Waktu ambil", ambilLama, ambilBaru]] : []), ...(kembaliBerubah ? [["Waktu kembali", kembaliLama, kembaliBaru]] : [])] });
      if (itemBerubah) perubahan.push({ grup: "Barang", baris: [["Barang / jumlah", `${(t.items || []).length} item`, `${editItemsBaru.length} item`]] });
      if (aksesorisBerubah) perubahan.push({ grup: "Barang", baris: [["Aksesoris", (t.printilan?.terpilih || []).join(", ") || "-", editPrintilanTerpilih.join(", ") || "-"]] });
      if (diskonCustomBerubah) perubahan.push({ grup: "Pembayaran", baris: [["Diskon custom", formatRupiah(Number(t.diskon?.diskonCustom) || 0), formatRupiah(dEdit.diskonCustom)]] });
      if (perubahanFinansial) perubahan.push({ grup: "Pembayaran", baris: [["Total", formatRupiah(Number(t.total_akhir) || 0), formatRupiah(totalBaru)]] });
      if (perubahan.length === 0) return;
      setKonfirmasiEdit({ perubahan, trxBaru, invUpdate, promoId: promoDiskon && (promoBerubah || promoTerapkanUlang) ? promoDiskon.id : null });
    } finally {
      setLoading("");
    }
  }

  async function konfirmasiSimpanEdit() {
    if (!konfirmasiEdit) return;
    setLoading("menyimpan");
    try {
      if (!(await updateTransactions([konfirmasiEdit.trxBaru])))
        return notify(getLastDbError() || "Gagal memperbarui jadwal. Silakan coba lagi.", "error");
      if (konfirmasiEdit.promoId) {
        const hasilPromo = await pakaiPromo(konfirmasiEdit.promoId);
        if (!hasilPromo.ok) notify(`Transaksi tersimpan, tetapi kuota promo gagal diperbarui: ${hasilPromo.error}`, "warning");
      }
      if (!(await updateInventory(konfirmasiEdit.invUpdate)))
        return notify("Jadwal tersimpan, tapi gagal memperbarui stok. Cek inventaris!", "error");
      setKonfirmasiEdit(null);
      onClose();
      onSaved();
      notify("Jadwal berhasil diperbarui!");
    } finally {
      setLoading("");
    }
  }

  return { simpanEdit, konfirmasiSimpanEdit };
}
