"use client";

import { useCallback, useState } from "react";
import { getInventory, tambahLogs, getNamaInvoice } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import {
  getTransactions,
  getTransactionById,
  updateTransactions,
  paksaSelesaiTransaksi,
  kembalikanTransaksi,
  uploadBuktiBayar,
} from "@/features/transactions/api";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { hitungDurasi, hitungPembayaran } from "@/features/transactions/lib/hitung";
import { kondisiUnit, catatanUnit } from "@/features/transactions/lib/kondisi";
import {
  geserWaktuKembaliRencana,
  hitungUsulanPerpanjangan,
  tierDurasiBerikut,
} from "@/features/transactions/lib/perpanjang";
import { idBarangItem } from "@/features/transactions/lib/item";
import { snsBebasPerPeriode } from "@/features/inventory/lib/sn";
import { pisahSN, snsKeluarSekarang } from "@/features/booking/lib/stok";
import { getFITUR } from "@/lib/features";
import { ROLE_OWNER, ROLE_SUPERADMIN } from "@/lib/role";
import {
  buatLog,
  kurangTrx,
  aksesorisTrx,
  kunciKurang,
} from "@/features/status/lib/transaksi";

// Cermin konstanta backend masaTungguPaksaSelesai (handlers_transactions.go): 30 hari.
// Ubah keduanya bersamaan bila masa tunggu berubah.
const MASA_TUNGGU_PAKSA_MS = 30 * 24 * 60 * 60 * 1000;

// Aksi transaksi board Status Sewa: ambil, kembali, lengkapi, perpanjang,
// paksa selesai, bayar, edit/hapus pembayaran + state modal yang dipakainya.
export function useStatusAksi({
  setRefresh,
  notify,
  konfirm,
  confirmChoice,
  userRole,
  detailTrx,
  editBayarIdx,
  setEditBayarIdx,
}) {
  const [modalPerpanjang, setModalPerpanjang] = useState(null);
  const [snModal, setSnModal] = useState(null);
  const [kondisiModal, setKondisiModal] = useState(null);
  const [lengkapiModal, setLengkapiModal] = useState(null);
  const [bayarTrx, setBayarTrx] = useState(null);
  const [bayarJumlah, setBayarJumlah] = useState("");
  const [bayarMetode, setBayarMetode] = useState("Tunai");
  const [bayarCatatan, setBayarCatatan] = useState("");
  const [bayarBukti, setBayarBukti] = useState(null);

  // Tombol "Paksa selesai" hanya muncul saat owner/superadmin berhak DAN sudah siap:
  // status Belum Selesai + mengendap >= 30 hari sejak waktu_kembali_aktual.
  const siapPaksaSelesai = (t) =>
    (userRole === ROLE_OWNER || userRole === ROLE_SUPERADMIN) &&
    t.status === "Belum Selesai" &&
    t.waktu_kembali_aktual &&
    Date.now() - new Date(t.waktu_kembali_aktual).getTime() >= MASA_TUNGGU_PAKSA_MS;

  function kebijakanTelat() {
    return getSetting("kebijakan_telat", getSetting("denda_aktif", "1") === "0" ? "tanpa" : "perjam");
  }

  function janjiBerikutnya(transaksi, daftarTrx, acuanMs) {
    const ids = new Set((transaksi.items || []).flatMap(idBarangItem).map(String));
    const batas = new Date(transaksi.waktu_ambil_aktual || acuanMs || 0).getTime();
    return (daftarTrx || []).filter((t) =>
      t.id !== transaksi.id && ["Booking", "Disewa"].includes(t.status) &&
      (t.items || []).some((item) => idBarangItem(item).some((id) => ids.has(String(id)))) &&
      t.waktu_ambil_rencana && new Date(t.waktu_ambil_rencana).getTime() > batas
    ).map((t) => ({ no_invoice: t.no_invoice, penyewa: t.penyewa, ambil: t.waktu_ambil_rencana }))
      .sort((a, b) => new Date(a.ambil) - new Date(b.ambil));
  }

  async function prosesAmbil(trxId) {
    const trx = await getTransactionById(trxId);
    if (!trx) return;
    const itemsAwal = trx.items || [];
    const perluSN = [];
    for (let ii = 0; ii < itemsAwal.length; ii++) {
      const item = itemsAwal[ii];
      if (item.ref?.jenis === "satuan") {
        const terpasang = String(item.sn || "").split(",").map((sn) => sn.trim()).filter(Boolean);
        // idBarangItem() mengembalikan array; di sini butuh satu id barang.
        perluSN.push({ key: `${ii}:satuan`, itemIndex: ii, idBarang: item.idBarang, nama: item.ref?.nama ?? "(barang tidak ditemukan)", butuh: item.qty || 1, terpasang, jenis: "satuan" });
      } else if (item.ref?.jenis === "bundling") {
        for (const komp of item.ref?.komponen || []) {
          const idKomp = komp.idBarang ?? komp.id;
          const lama = (item.assignedSNs || []).find((a) => String(a.idKomp) === String(idKomp));
          const terpasang = lama?.sns || [];
          perluSN.push({ key: `${ii}:${idKomp}`, itemIndex: ii, idKomp, idBarang: idKomp, nama: `${item.ref?.nama ?? "(barang tidak ditemukan)"} — ${komp.nama}`, butuh: (item.qty || 1) * (komp.qty || 1), terpasang, jenis: "bundling" });
        }
      }
    }
    // Selalu tampilkan modal bila ada item ber-S/N: yang sudah terkunci hanya
    // perlu dikonfirmasi ("Simpan"), yang belum dipilih dari unit bebas.
    if (perluSN.length) {
      const [inv, daftarTrx] = await Promise.all([getInventory(), getTransactions()]);
      const entri = perluSN.map((e) => {
        const keluar = snsKeluarSekarang(daftarTrx, e.idBarang, trx.id);
        return {
          ...e,
          // Unit yang sedang di tangan penyewa (Disewa, belum kembali) tidak
          // boleh ditawarkan walau jadwal rencananya tidak bertumpuk.
          bebas: snsBebasPerPeriode(inv, daftarTrx, e.idBarang, trx.waktu_ambil_rencana, trx.waktu_kembali_rencana, trx.id)
            .filter((s) => !keluar.sns.has(String(s).trim())),
          keluar,
          pilihan: [...(e.terpasang || [])],
        };
      });
      const kurang = entri.find((e) => e.bebas.length < e.butuh);
      if (kurang) {
        const sebab = kurang.keluar.trx.length
          ? ` Masih keluar di ${kurang.keluar.trx.map((t) => `${t.no_invoice} (${t.penyewa})`).join(", ")} — belum dikembalikan.`
          : "";
        return notify(`Unit bebas tidak cukup untuk ${kurang.nama} (sisa ${kurang.bebas.length}).${sebab}`, "error");
      }
      const pilihan = await new Promise((resolve) => setSnModal({ entries: entri, resolve }));
      if (!pilihan) return;
      for (const e of pilihan) {
        const item = trx.items[e.itemIndex];
        if (e.jenis === "satuan") item.sn = e.pilihan.join(", ");
        else {
          const assigned = (item.assignedSNs || []).filter((a) => a.idKomp !== e.idKomp);
          item.assignedSNs = [...assigned, { idKomp: e.idKomp, sns: e.pilihan }];
        }
      }
    }
    if (!(await konfirm(`Serahkan barang ke ${trx.penyewa}?`))) return;

    trx.waktu_ambil_aktual = new Date().toISOString();
    trx.status = "Disewa";
    let detailSnOut = [];
    (trx.items || []).forEach((c) => {
      if (c.ref?.jenis === "satuan") detailSnOut.push(`[${c.sn}]`);
      else
        (c.assignedSNs || []).forEach((a) =>
          detailSnOut.push(`[Paket -> ${a.sns.join(",")}]`),
        );
    });

    let kembaliBaru = geserWaktuKembaliRencana(
      trx.waktu_ambil_rencana,
      trx.waktu_ambil_aktual,
      trx.waktu_kembali_rencana,
      getSetting("aturan_ambil_cepat", "aktual"),
      getSetting("aturan_ambil_telat", "rencana"),
    );
    if (kembaliBaru) {
      const daftar = await getTransactions();
      const bentrok = janjiBerikutnya(trx, daftar).filter(
        (j) => new Date(j.ambil) < new Date(kembaliBaru),
      );
      if (bentrok.length > 0) {
        const pilih = await confirmChoice(
          `Jadwal kembali baru (${formatTanggal(kembaliBaru)}) bentrok dengan ${bentrok.map((j) => `${j.no_invoice} (${formatTanggal(j.ambil)})`).join(", ")}.\n\nGeser jadwal tetap dilakukan?`,
          [
            { label: "Tetap geser (bentrok)", value: "geser" },
            {
              label: "Batalkan geser (pakai jadwal awal)",
              value: "batal",
              variant: "secondary",
            },
          ],
          { icon: "peringatan" },
        );
        if (!pilih) return;
        if (pilih === "batal") kembaliBaru = null;
      }
      if (kembaliBaru) {
        trx.waktu_kembali_rencana = kembaliBaru;
        notify(
          `Jadwal kembali digeser ke ${formatTanggal(kembaliBaru)}` +
            (bentrok.length
              ? `\nBentrok dengan ${bentrok.map((j) => `${j.no_invoice} (${formatTanggal(j.ambil)})`).join(", ")}`
              : ""),
          "warning",
        );
      }
    }

    const namaPelayan = (await getNamaInvoice()) || "-";
    trx.riwayatDilayani = [
      ...(trx.riwayatDilayani || []),
      { aksi: "serahkan", nama: namaPelayan, tgl: new Date().toISOString() },
    ];
    trx.dilayani_oleh = namaPelayan;
    if (!(await updateTransactions([trx])))
      return notify(
        "Gagal menyimpan status Disewa. Silakan coba lagi.",
        "error",
      );
    const logOk = await tambahLogs([
      buatLog(
        "Keluar (Disewa)",
        detailSnOut.join(", "),
        "-",
        trx.waktu_ambil_aktual,
        namaPelayan,
        `${trx.penyewa} • ${trx.no_invoice}`,
      ),
    ]);
    setRefresh((r) => r + 1);
    if (!logOk)
      return notify(
        "Status Disewa tersimpan, tapi gagal mencatat log.",
        "error",
      );
    if (hitungPembayaran(trx).status !== "Lunas") bukaBayar(trx);
  }

  // Perpanjang dijalankan dari menu kartu, terpisah dari alur kembali:
  // status tetap Disewa, hanya jatuh tempo + harga + durasi yang berubah.
  async function prosesPerpanjang(trxId) {
    const trx = await getTransactionById(trxId);
    if (!trx || trx.status !== "Disewa") return;
    const ambilAcuan = trx.waktu_ambil_aktual || trx.waktu_ambil_rencana;
    const durasiTersimpan = hitungDurasi(ambilAcuan, trx.waktu_kembali_rencana);
    const durasiBerjalan = hitungDurasi(ambilAcuan, new Date().toISOString());
    // Perpanjangan mendarat di tier durasi (6/12/24/36/48 jam...), bukan jam
    // ngasal. Acuan = jam terbesar antara durasi tersimpan dan yang berjalan.
    const fleksibel = (trx.items || []).some(
      (c) => (c.ref?.tipeSewa || "fleksibel") !== "harian",
    );
    const jamAcuan = Math.max(
      durasiTersimpan?.error ? 0 : durasiTersimpan.totalJam,
      durasiBerjalan?.error ? 0 : durasiBerjalan.totalJam,
    );
    const tier1 = tierDurasiBerikut(jamAcuan, { fleksibel });
    // Sewa >= 24 jam boleh tambah 1/2 hari atau langsung 1 hari.
    const daftarTier = jamAcuan >= 24 ? [tier1, tier1 + 12] : [tier1];
    const daftar = await getTransactions();
    const bentrokUntuk = (kembali) =>
      janjiBerikutnya(trx, daftar)
        .filter((j) => new Date(j.ambil) < new Date(kembali))
        .map((j) => `${j.no_invoice} (${formatTanggal(j.ambil)})`)
        .join(", ");
    const jamTersimpan = durasiTersimpan?.error ? 0 : durasiTersimpan.totalJam;
    const muat = daftarTier
      .map((tier) => {
        const kembali = new Date(
          new Date(ambilAcuan).getTime() + tier * 3600000,
        ).toISOString();
        return {
          kembali,
          ...hitungUsulanPerpanjangan(
            trx.items,
            ambilAcuan,
            kembali,
            trx.diskon?.totalDiskon || 0,
          ),
        };
      })
      .filter(
        // Durasi harus bertambah; harga boleh tetap — durasi non-tier (mis. 8
        // jam) sudah dibayar tarif tier berikutnya (h12), jadi membandingkan
        // biaya akan menyaring opsi yang sah.
        (u) => u && !u.dur.error && u.dur.totalJam > jamTersimpan,
      );
    if (!muat.length)
      return notify(
        `Tidak ada tier perpanjangan di atas durasi tersimpan (tier ${daftarTier.join("/")} jam, durasi ${jamTersimpan} jam). Ubah manual lewat Edit booking.`,
        "error",
      );
    const durasiLama = trx.durasi_teks;
    const opsi = muat.map((u) => ({ ...u, bentrok: bentrokUntuk(u.kembali) }));
    setModalPerpanjang({
      opsi,
      durasiLama,
      kembaliLama: trx.waktu_kembali_rencana,
      menitTelat: Math.max(0, Math.floor((Date.now() - new Date(trx.waktu_kembali_rencana).getTime()) / 60000)),
      biayaLama: trx.biaya || 0,
      jamLama: jamTersimpan,
      penyewa: trx.penyewa,
      invoice: trx.no_invoice,
      terapkan: async (dipilih) => {
        const namaPelayan = (await getNamaInvoice()) || "-";
        const bentrok = dipilih.bentrok;
        // Salin dulu: kalau simpan gagal, objek modal tetap bersih untuk retry.
        const baru = {
          ...trx,
          items: dipilih.items,
          biaya: dipilih.biaya,
          durasi_teks: dipilih.dur.durasi_teks,
          waktu_kembali_rencana: dipilih.kembali,
          riwayatDilayani: [
            ...(trx.riwayatDilayani || []),
            {
              aksi: "perpanjang",
              nama: namaPelayan,
              tgl: new Date().toISOString(),
              catatan: `${durasiLama} -> ${dipilih.dur.durasi_teks}, biaya ${formatRupiah(dipilih.biaya)}${bentrok ? `\nPERINGATAN: jadwal bentrok ${bentrok}` : ""}`,
            },
          ],
          dilayani_oleh: namaPelayan,
          // Perpanjang mengubah biaya transaksi yang mungkin sudah dibayar; modal
          // ini sudah jadi konfirmasi user, jadi lewati guard server.
          konfirmasi_perubahan_total: true,
        };
        if (trx.total_akhir != null)
          baru.total_akhir = (dipilih.biaya || 0) + (trx.denda || 0);
        if (!(await updateTransactions([baru])))
          return notify("Gagal menyimpan perpanjangan. Silakan coba lagi.", "error");
        setModalPerpanjang(null);
        setRefresh((r) => r + 1);
        notify(
          `Sewa diperpanjang sampai ${formatTanggal(dipilih.kembali)}.\n${dipilih.dur.durasi_teks} — ${formatRupiah(dipilih.biaya)}${bentrok ? `\nPERINGATAN bentrok: ${bentrok}` : ""}`,
        );
      },
    });
  }

  async function prosesKembali(trxId) {
    const trx = await getTransactionById(trxId);
    if (!trx) return;
    const aktual = new Date();
    // denda lokal HANYA untuk dialog konfirmasi (display). Angka tersimpan
    // dihitung server dari snapshot booking + setting tenant.
    let denda = 0;
    let waiveDenda = false;
    const telatMenit = (aktual - new Date(trx.waktu_kembali_rencana)) / 60000;
    const toleransi = parseInt(getSetting("denda_dispensasi_menit", "15"), 10) || 0;
    const telatEfektif = Math.max(0, telatMenit - toleransi);
    const telatJam = Math.ceil(telatEfektif / 60);
    let namaPelayan = (await getNamaInvoice()) || "-";
    const modeTelat = kebijakanTelat();
    if (modeTelat === "perjam" && telatEfektif > 0) {
      (trx.items || []).forEach((c) => (denda += (c.ref?.denda || 0) * c.qty * telatJam));
      if (denda > 0) {
        const pilih = await confirmChoice(
          `KETERLAMBATAN!\nTelat ${telatJam} Jam.\nDenda: ${formatRupiah(denda)}.`,
          [
            {
              label: `Kenakan Denda ${formatRupiah(denda)}`,
              value: "denda",
            },
            { label: "Tanpa Denda", value: "tanpa", variant: "secondary" },
          ],
          { icon: "peringatan" },
        );
        if (pilih === null) return;
        if (pilih === "tanpa") {
          waiveDenda = true;
          denda = 0;
        }
      }
    }

    // Gerbang pengembalian: normal (semua kembali) atau ada barang kurang.
    const pintu = await confirmChoice(
      `Terima kembali dari ${trx.penyewa}?`,
      [
        { label: "Kurang", value: "kurang", variant: "secondary" },
        { label: "Semua", value: "semua" },
      ],
      { icon: "terima" },
    );
    if (!pintu) return;
    const modeKurang = pintu === "kurang";

    // Stok inventaris untuk mengisi nama/kondisi awal tiap unit checklist.
    const inv = await getInventory();

    // Entri checklist: tiap unit ber-S/N (item + komponen paket) + tiap aksesoris.
    // Mode kurang menambah kolom status per baris; mode normal hanya kondisi.
    const entries = [];
    (trx.items || []).forEach((c) => {
      const daftar = [];
      if (c.ref?.jenis === "satuan") {
        daftar.push({ idBarang: c.idBarang, sns: pisahSN(c.sn) });
      } else {
        (c.assignedSNs || []).forEach((a) =>
          daftar.push({ idBarang: a.idKomp, sns: a.sns || [] }),
        );
      }
      daftar.forEach(({ idBarang, sns }) => {
        const db = inv.find((i) => i.id == idBarang);
        sns.forEach((sn) =>
          entries.push({
            aksesoris: false,
            idBarang,
            sn,
            nama: db?.nama || "",
            status: "kembali",
            kondisi: kondisiUnit(db, sn),
            catatan: catatanUnit(db, sn) || "",
          }),
        );
      });
    });
    if (modeKurang) {
      aksesorisTrx(trx).forEach((nama) =>
        entries.push({
          aksesoris: true,
          idBarang: null,
          sn: "",
          nama,
          status: "kembali",
          kondisi: "baik",
          catatan: "",
        }),
      );
    }

    // Modal checklist — catat kondisi tiap unit & tandai barang yang belum balik.
    // Batal = tidak menyimpan apa-apa; transaksi tetap Disewa (alur lama tak jalan).
    const logKondisi = [];
    let hasil = [];
    if (entries.length > 0) {
      hasil = await new Promise((resolve) => {
        setKondisiModal({
          mode: modeKurang ? "kurang" : "normal",
          judul: `${modeKurang ? "Barang Kembali" : "Kondisi Barang Kembali"} - ${trx.penyewa}`,
          entries,
          resolve,
        });
      });
      if (!hasil) return; // batal: tidak simpan apa-apa
    }

    // Kirim checklist ke server; server jadi otoritas stok (mutasi inventory.sns
    // + kondisi_sn atomik bersama status). Entri tanpa status dianggap "kembali".
    const hasilKirim = (hasil.length ? hasil : entries).map((e) => ({
      aksesoris: !!e.aksesoris,
      idBarang: e.aksesoris ? null : (e.idBarang ?? null),
      sn: e.aksesoris ? "" : e.sn || "",
      nama: e.nama || "",
      status: e.status || "kembali",
      kondisi: e.aksesoris ? "" : e.kondisi || "",
      catatan: e.aksesoris ? "" : e.catatan || "",
    }));
    const hasilKurang = hasilKirim.filter((e) => e.status !== "kembali");
    const adaKurang = hasilKurang.length > 0;
    const cekLunas = { ...trx, denda, total_akhir: (trx.biaya || 0) + denda };
    const statusBaru =
      adaKurang ||
      (getFITUR().boardBelumSelesai && hitungPembayaran(cekLunas).status !== "Lunas")
        ? "Belum Selesai"
        : "Selesai";
    // Log kondisi hanya unit yang kembali & kondisinya berubah (audit terpisah).
    hasilKirim
      .filter((e) => !e.aksesoris && e.status === "kembali" && e.kondisi)
      .forEach((e) => {
        if (e.kondisi === "baik") return;
        logKondisi.push(
          `ubah kondisi: ${e.sn} → ${e.kondisi}${e.catatan ? ` (${e.catatan})` : ""}`,
        );
      });

    const updated = await kembalikanTransaksi(trx.id, {
      waive_denda: waiveDenda,
      waktu_kembali_aktual: aktual.toISOString(),
      status: statusBaru,
      entries: hasilKirim,
    });
    if (!updated)
      return notify("Gagal menyimpan status. Silakan coba lagi.", "error");

    const logOk = await tambahLogs([
      buatLog(
        adaKurang
          ? "Masuk (Barang Kurang)"
          : statusBaru === "Selesai"
            ? "Masuk (Selesai)"
            : "Masuk (Belum Selesai)",
        "-",
        `Denda: ${formatRupiah(updated.denda)}`,
        aktual.toISOString(),
        namaPelayan,
        `${trx.penyewa} • ${trx.no_invoice}`,
      ),
      ...(adaKurang
        ? [
            buatLog(
              "Barang Kurang",
              hasilKurang
                .map((x) => `${x.nama}${x.sn ? ` (${x.sn})` : ""}: ${x.status}`)
                .join(", "),
              "-",
              aktual.toISOString(),
              namaPelayan,
              `${trx.penyewa} • ${trx.no_invoice}`,
            ),
          ]
        : []),
      // Log entri kondisi terpisah (bukan prioritas, tapi data kondisi tetap tersimpan).
      ...(logKondisi.length > 0
        ? [
            buatLog(
              "Ubah Kondisi",
              logKondisi.join(", "),
              "-",
              aktual.toISOString(),
              namaPelayan,
              `${trx.penyewa} • ${trx.no_invoice}`,
            ),
          ]
        : []),
    ]);
    setRefresh((r) => r + 1);
    if (!logOk)
      return notify("Barang diterima, tapi gagal mencatat log.", "error");
    notify(
      adaKurang
        ? `Barang diterima sebagian.\n${hasilKurang.length} barang belum kembali — ditandai "Kurang" di board.`
        : `Barang sudah diterima.\nTotal: ${formatRupiah(updated.total_akhir)}`,
    );
    if (!adaKurang && hitungPembayaran(updated).status !== "Lunas")
      bukaBayar(updated);
  }

  // Lengkapi pengembalian: tandai barang "Kurang" yang sudah datang, kembalikan
  // S/N-nya ke stok, dan tutup transaksi bila sudah lengkap + lunas.
  async function prosesLengkapi(trxId) {
    const trx = await getTransactionById(trxId);
    if (!trx) return;
    const kurang = kurangTrx(trx);
    if (!kurang.length) return;
    const hasil = await new Promise((resolve) =>
      setLengkapiModal({
        judul: `Barang Kurang - ${trx.penyewa}`,
        entries: kurang.map((x) => ({ ...x, balik: true })),
        resolve,
      }),
    );
    if (!hasil) return;
    const balik = hasil.filter((e) => e.balik);
    if (!balik.length)
      return notify("Tidak ada barang yang ditandai kembali.", "error");

    const namaPelayan = (await getNamaInvoice()) || "-";
    // Sisa lokal (pra-server) hanya untuk menentukan status penutup.
    const balikSet = new Set(balik.map(kunciKurang));
    const sisaLokal = kurang.filter((x) => !balikSet.has(kunciKurang(x)));
    const statusLengkapi =
      !sisaLokal.length && hitungPembayaran(trx).status === "Lunas"
        ? "Selesai"
        : "Belum Selesai";

    const updated = await kembalikanTransaksi(trx.id, {
      status: statusLengkapi,
      entries: balik.map((e) => ({
        aksesoris: !!e.aksesoris,
        idBarang: e.aksesoris ? null : e.idBarang,
        sn: e.aksesoris ? "" : e.sn,
        nama: e.nama || "",
        status: "kembali",
      })),
    });
    if (!updated)
      return notify("Gagal menyimpan. Silakan coba lagi.", "error");
    const sisa = kurangTrx(updated);
    await tambahLogs([
      buatLog(
        "Lengkapi Barang",
        balik.map((e) => `${e.nama}${e.sn ? ` (${e.sn})` : ""}`).join(", "),
        "-",
        new Date().toISOString(),
        namaPelayan,
        `${trx.penyewa} • ${trx.no_invoice}`,
      ),
    ]);
    setLengkapiModal(null);
    setRefresh((r) => r + 1);
    notify(
      sisa.length
        ? `Barang dikembalikan. Sisa kurang: ${sisa.length}.`
        : "Semua barang lengkap. Transaksi ditutup.",
    );
  }

  function submitKondisiModal() {
    if (!kondisiModal) return;
    for (const e of kondisiModal.entries) {
      if (e.aksesoris) continue;
      if (kondisiModal.mode === "kurang" && e.status !== "kembali") continue;
      if (e.kondisi === "bermasalah" && !String(e.catatan || "").trim())
        return notify(
          `Catatan wajib untuk S/N ${e.sn} yang bermasalah!`,
          "error",
        );
    }
    kondisiModal.resolve(kondisiModal.entries);
    setKondisiModal(null);
  }

  async function catatBayar() {
    const jumlah = parseFloat(bayarJumlah) || 0;
    if (jumlah <= 0) return notify("Isi jumlah pembayaran!", "error");
    const trx = await getTransactionById(bayarTrx.id);
    if (!trx) return;
    const pay = hitungPembayaran(trx);
    if (pay.sisa === 0)
      return notify(
        "Transaksi ini sudah lunas. Tidak perlu pembayaran lagi.",
        "error",
      );
    if (jumlah > pay.sisa) {
      if (
        !(await konfirm(
          `Jumlah bayar ${formatRupiah(jumlah)} melebihi sisa ${formatRupiah(pay.sisa)}.\nKembalian ${formatRupiah(jumlah - pay.sisa)}.\nTetap catat?`,
        ))
      )
        return;
    }
    // pembayaran bisa {} (default RPC) — guard cek riwayatBayar, bukan object-nya.
    if (!Array.isArray(trx.pembayaran?.riwayatBayar))
      trx.pembayaran = {
        dp: 0,
        metodeDp: "",
        tglDp: "",
        ...trx.pembayaran,
        riwayatBayar: [],
      };
    const entriBaru = {
      id: crypto.randomUUID(),
      jumlah,
      metode: bayarMetode,
      tgl: new Date().toISOString(),
      catatan: bayarCatatan,
    };
    trx.pembayaran.riwayatBayar.push(entriBaru);
    if (trx.pembayaran.dp === 0) {
      trx.pembayaran.dp = jumlah;
      trx.pembayaran.metodeDp = bayarMetode;
      trx.pembayaran.tglDp = new Date().toISOString();
    }
    const namaPelayan = (await getNamaInvoice()) || "-";
    trx.riwayatDilayani = [
      ...(trx.riwayatDilayani || []),
      { aksi: "bayar", nama: namaPelayan, tgl: new Date().toISOString() },
    ];
    trx.dilayani_oleh = namaPelayan;
    if (!(await updateTransactions([trx])))
      return notify("Gagal mencatat pembayaran. Silakan coba lagi.", "error");
    // Pembayaran sudah tersimpan; tutup modal + refresh supaya langkah lanjutan
    // yang gagal (log/status) tidak memancing klik ulang = bayar dobel.
    setBayarTrx(null);
    setBayarJumlah("");
    setBayarCatatan("");
    setBayarBukti(null);
    setRefresh((r) => r + 1);
    if (bayarBukti) {
      const path = await uploadBuktiBayar(bayarBukti, trx.id);
      if (!path) {
        notify("Pembayaran tercatat, tapi foto bukti gagal diupload.", "warning");
      } else {
        entriBaru.bukti = path;
        await updateTransactions([trx]);
      }
    }
    if (
      !(await tambahLogs([
        buatLog(
          "Pembayaran",
          "-",
          `${formatRupiah(jumlah)} via ${bayarMetode}`,
          new Date().toISOString(),
          namaPelayan,
          `${trx.penyewa} • ${trx.no_invoice}`,
        ),
      ]))
    )
      return notify("Pembayaran tercatat, tapi gagal menyimpan log.", "error");
    if (
      getFITUR().boardBelumSelesai &&
      trx.status === "Belum Selesai" &&
      hitungPembayaran(trx).status === "Lunas"
    ) {
      trx.status = "Selesai";
      if (!(await updateTransactions([trx])))
        return notify(
          "Pembayaran tercatat, tapi gagal menutup status Selesai.",
          "error",
        );
      if (
        !(await tambahLogs([
          buatLog(
            "Masuk (Selesai)",
            "-",
            "Lunas setelah pembayaran",
            new Date().toISOString(),
            namaPelayan,
            `${trx.penyewa} • ${trx.no_invoice}`,
          ),
        ]))
      )
        return notify("Pembayaran tercatat, tapi gagal mencatat log.", "error");
      notify("Lunas! Transaksi dipindah ke Selesai.");
    }
    notify(`Pembayaran ${formatRupiah(jumlah)} dicatat.`);
  }

  async function prosesPaksaSelesai(t) {
    if (!siapPaksaSelesai(t)) return;
    if (
      !(await konfirm(
        `Paksa selesai transaksi ${t.penyewa} (${t.no_invoice})?\n` +
          "Status jadi Selesai. Data, pembayaran, dan riwayat tetap tersimpan.",
      ))
    )
      return;
    const hasil = await paksaSelesaiTransaksi(t.id);
    if (!hasil) return;
    setRefresh((r) => r + 1);
    notify(`Transaksi ${t.no_invoice} dipaksa selesai.`);
  }

  const bukaBayar = useCallback((trx) => {
    setBayarTrx(trx);
    setBayarJumlah("");
    setBayarCatatan("");
    setBayarBukti(null);
    setEditBayarIdx(null);
  }, [setEditBayarIdx]);

  async function sinkronSetelahUbahBayar(trx, aksi, detailLog) {
    // (a) Snapshot DP dari entri pertama yang tersisa
    const riwayat = trx.pembayaran?.riwayatBayar || [];
    const first = riwayat[0];
    trx.pembayaran = {
      ...(trx.pembayaran || {}),
      dp: first ? first.jumlah : 0,
      metodeDp: first ? first.metode : "",
      tglDp: first ? first.tgl : "",
      riwayatBayar: riwayat,
    };
    // (b) Sinkron status transaksi (replikasi logika L301 & L338)
    const pay = hitungPembayaran(trx);
    if (trx.status === "Selesai" || trx.status === "Belum Selesai") {
      trx.status =
        getFITUR().boardBelumSelesai && pay.status !== "Lunas"
          ? "Belum Selesai"
          : "Selesai";
    }
    // (c) Riwayat pelayan + log
    const namaPelayan = (await getNamaInvoice()) || "-";
    trx.riwayatDilayani = [
      ...(trx.riwayatDilayani || []),
      {
        aksi: aksi === "Pembayaran diubah" ? "edit_bayar" : "hapus_bayar",
        nama: namaPelayan,
        tgl: new Date().toISOString(),
      },
    ];
    trx.dilayani_oleh = namaPelayan;
    if (!(await updateTransactions([trx]))) {
      notify("Gagal menyimpan pembayaran. Silakan coba lagi.", "error");
      return false;
    }
    if (
      !(await tambahLogs([
        buatLog(
          aksi,
          "-",
          detailLog,
          new Date().toISOString(),
          namaPelayan,
          `${trx.penyewa} • ${trx.no_invoice}`,
        ),
      ]))
    ) {
      notify("Pembayaran tersimpan, tapi gagal mencatat log.", "error");
      return false;
    }
    setRefresh((r) => r + 1);
    return true;
  }

  async function simpanEditBayar(form) {
    const jumlah = parseFloat(form.jumlah) || 0;
    if (jumlah <= 0) return notify("Isi jumlah pembayaran!", "error");
    const trx = await getTransactionById(detailTrx.id);
    if (!trx) return;
    const riwayat = [...(trx.pembayaran?.riwayatBayar || [])];
    if (editBayarIdx < 0 || editBayarIdx >= riwayat.length) return;
    riwayat[editBayarIdx] = {
      ...riwayat[editBayarIdx],
      jumlah,
      metode: form.metode,
      catatan: form.catatan,
    };
    if (form.hapusBukti) delete riwayat[editBayarIdx].bukti;
    trx.pembayaran = { ...(trx.pembayaran || {}), riwayatBayar: riwayat };
    const ok = await sinkronSetelahUbahBayar(
      trx,
      "Pembayaran diubah",
      `${formatRupiah(jumlah)} via ${form.metode}`,
    );
    if (!ok) return;
    if (form.buktiBaru) {
      const path = await uploadBuktiBayar(form.buktiBaru, trx.id);
      if (!path) {
        notify("Pembayaran tersimpan, tapi foto bukti gagal diupload.", "warning");
      } else {
        riwayat[editBayarIdx] = { ...riwayat[editBayarIdx], bukti: path };
        trx.pembayaran = { ...(trx.pembayaran || {}), riwayatBayar: riwayat };
        await updateTransactions([trx]);
      }
    }
    setEditBayarIdx(null);
    notify("Pembayaran diubah.");
  }

  async function hapusBayar(bi) {
    const riwayat = detailTrx.pembayaran?.riwayatBayar || [];
    const b = riwayat[bi];
    if (!b) return;
    if (
      !(await konfirm(
        `Hapus pembayaran ${formatRupiah(b.jumlah)} (${b.metode})?`,
      ))
    )
      return;
    const trx = await getTransactionById(detailTrx.id);
    if (!trx) return;
    const rBaru = [...(trx.pembayaran?.riwayatBayar || [])];
    if (bi >= rBaru.length) return;
    rBaru.splice(bi, 1);
    trx.pembayaran = { ...(trx.pembayaran || {}), riwayatBayar: rBaru };
    const ok = await sinkronSetelahUbahBayar(
      trx,
      "Pembayaran dihapus",
      `${formatRupiah(b.jumlah)} via ${b.metode}`,
    );
    if (!ok) return;
    notify("Pembayaran dihapus.");
  }

  return {
    modalPerpanjang,
    setModalPerpanjang,
    snModal,
    setSnModal,
    kondisiModal,
    setKondisiModal,
    lengkapiModal,
    setLengkapiModal,
    bayarTrx,
    setBayarTrx,
    bayarJumlah,
    setBayarJumlah,
    bayarMetode,
    setBayarMetode,
    bayarCatatan,
    setBayarCatatan,
    bayarBukti,
    setBayarBukti,
    siapPaksaSelesai,
    prosesAmbil,
    prosesPerpanjang,
    prosesKembali,
    prosesLengkapi,
    prosesPaksaSelesai,
    submitKondisiModal,
    catatBayar,
    bukaBayar,
    simpanEditBayar,
    hapusBayar,
  };
}