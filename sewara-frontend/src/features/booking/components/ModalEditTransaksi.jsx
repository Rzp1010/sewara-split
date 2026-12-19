"use client";

// Modal edit transaksi (dipakai halaman Booking; siap dipanggil halaman lain,
// mis. Status Sewa). State edit hidup di dalam komponen ini.
import { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";

import { getInventory, getInventoryByIds, updateInventory, getNamaInvoice, getPelangganSuggestions, getPromoCodes, validasiPromo, pakaiPromo } from "@/lib/db";
import { getSetting, getSettingTenant } from "@/lib/settings";
import { getTransactionsAktif, updateTransactions, getLastDbError } from "@/features/transactions/api";
import { getStok } from "@/features/inventory/lib/stok";
import { promoSudahKadaluarsa } from "@/features/booking/lib/kadaluarsa";
import {
  hitungDurasi,
  hitungSubtotal,
  formatRupiah,
  kondisiUnit,
  catatanUnit,
  hpNormal,
} from "@/lib/utils";
import { bebasJumlahPerPeriode } from "@/features/inventory/lib/sn";
import { getFITUR } from "@/lib/features";
import InputHP from "@/components/ui/InputHP";
import {
  DEFAULT_JAMINAN,
  TANPA_JAMINAN,
  toggleJaminan,
  parseJaminan,
} from "@/features/booking/lib/jaminan";
import {
  bangunIndeks,
  hitungStokIdx,
  snsRujukLainIdx,
  snsTerpakaiIdx,
  snsBebasIdx,
} from "@/features/booking/lib/stok";
import { hitungDiskonMurni } from "@/features/booking/lib/diskon";
import { useJamOperasional } from "@/features/booking/hooks/useJamOperasional";
import { useNotify } from "@/components/NotificationProvider";
import SearchableSelect from "@/components/SearchableSelect";
import DateTimePicker from "@/components/DateTimePicker";
import PilihSN from "@/components/PilihSN";
import PanelAksesoris from "@/features/booking/components/PanelAksesoris";

export default function ModalEditTransaksi({
  trx,
  invAwal,
  trxAwal,
  loading = "",
  setLoading = () => {},
  onClose = () => {},
  onSaved = () => {},
  onBatalkan = null,
}) {
  const { notify } = useNotify();
  const { filterTime, lewatJamTutup } = useJamOperasional();

  // Data pendukung: pakai kiriman halaman kalau ada, kalau tidak ambil sendiri.
  const [inv, setInv] = useState(invAwal || []);
  const [trxAll, setTrxAll] = useState(trxAwal || []);
  const [daftarMember, setDaftarMember] = useState([]);
  const [daftarPromo, setDaftarPromo] = useState([]);
  const diskonCustomLama = Math.max(0, Number(trx.diskon?.diskonCustom) || 0);
  const diskonTersimpanAda = Number(trx.diskon?.totalDiskon) > 0;
  const customNilaiAwal = String(trx.diskon?.diskonCustomNilai ?? diskonCustomLama);
  const customTipeAwal = trx.diskon?.diskonCustomTipe || "Rp";
  const memberDiskonId = trx.diskon?.memberId ? String(trx.diskon.memberId) : "";
  const [kodePromoInput, setKodePromoInput] = useState(trx.diskon?.kodePromo || "");

  const [kodePromoEdit, setKodePromoEdit] = useState(trx.diskon?.kodePromo || "");
  const [promoTerapkanUlang, setPromoTerapkanUlang] = useState(false);
  const [diskonCustomInput, setDiskonCustomInput] = useState(String(trx.diskon?.diskonCustomNilai ?? diskonCustomLama));
  const [diskonCustomTipe, setDiskonCustomTipe] = useState(trx.diskon?.diskonCustomTipe || "Rp");
  const [pilihSatu, setPilihSatu] = useState(trx.diskon?.pilihSatu || (trx.diskon?.diskonPromo > 0 ? "promo" : "member"));
  const [diskonCustomDirty, setDiskonCustomDirty] = useState(false);
  const [aturanDiskon, setAturanDiskon] = useState({
    stack: "terbesar",
    maksPersen: 100,
    minTransaksi: 0,
  });
  const [printilanDaftar, setPrintilanDaftar] = useState([]);
  const [printilanMode, setPrintilanMode] = useState("dicentang");
  const [daftarJaminan, setDaftarJaminan] = useState(DEFAULT_JAMINAN);

  // Nilai awal dibangun dari transaksi yang sedang dibuka.
  const [editForm, setEditForm] = useState(() => ({
    penyewa: trx.penyewa,
    hp_penyewa: trx.hp_penyewa,
    alamat_penyewa: trx.alamat_penyewa || "",
    jaminan_sewa: parseJaminan(trx.jaminan_sewa),
    waktu_ambil_rencana: trx.waktu_ambil_rencana
      ? new Date(trx.waktu_ambil_rencana)
      : null,
    waktu_kembali_rencana: trx.waktu_kembali_rencana
      ? new Date(trx.waktu_kembali_rencana)
      : null,
  }));
  const [editItems, setEditItems] = useState(() =>
    JSON.parse(JSON.stringify(trx.items || [])),
  );
  const [editSelectedId, setEditSelectedId] = useState("");
  const [editPrintilanTerpilih, setEditPrintilanTerpilih] = useState(
    () => trx.printilan?.terpilih || [],
  );
  const [editPrintilanCustom, setEditPrintilanCustom] = useState(
    () => trx.printilan?.custom || "",
  );
  const [editSnModal, setEditSnModal] = useState(null);
  const [editSnOptions, setEditSnOptions] = useState([]);
  const [editSnDipilih, setEditSnDipilih] = useState("");
  const [showEditSn, setShowEditSn] = useState(false);
  const [tabAktif, setTabAktif] = useState("penyewa");
  const [tambahTerbuka, setTambahTerbuka] = useState(false);
  const [promoFormTerbuka, setPromoFormTerbuka] = useState(false);
  const [promoErrorEdit, setPromoErrorEdit] = useState("");
  const [konfirmasiEdit, setKonfirmasiEdit] = useState(null);
  const snapshotAwal = useMemo(() => JSON.stringify({
    penyewa: trx.penyewa || "",
    hp_penyewa: hpNormal(trx.hp_penyewa || ""),
    alamat_penyewa: trx.alamat_penyewa || "",
    jaminan_sewa: parseJaminan(trx.jaminan_sewa).slice().sort(),
    waktu_ambil_rencana: trx.waktu_ambil_rencana ? new Date(trx.waktu_ambil_rencana).toISOString() : "",
    waktu_kembali_rencana: trx.waktu_kembali_rencana ? new Date(trx.waktu_kembali_rencana).toISOString() : "",
    items: trx.items || [],
    printilan: trx.printilan?.terpilih || [],
    printilanCustom: trx.printilan?.custom || "",
    diskon: {
      memberDiskonId: trx.diskon?.memberId ? String(trx.diskon.memberId) : "",
      kodePromoEdit: trx.diskon?.kodePromo || "",
      diskonCustomInput: customNilaiAwal,
      diskonCustomTipe: customTipeAwal,
      diaktifkan: diskonTersimpanAda,
    },
  }), [trx, diskonTersimpanAda, customNilaiAwal, customTipeAwal]);
  const adaPerubahan = useMemo(() => JSON.stringify({
    penyewa: editForm.penyewa || "",
    hp_penyewa: hpNormal(editForm.hp_penyewa || ""),
    alamat_penyewa: editForm.alamat_penyewa || "",
    jaminan_sewa: (editForm.jaminan_sewa || []).slice().sort(),
    waktu_ambil_rencana: editForm.waktu_ambil_rencana?.toISOString() || "",
    waktu_kembali_rencana: editForm.waktu_kembali_rencana?.toISOString() || "",
    items: editItems,
    printilan: editPrintilanTerpilih,
    printilanCustom: editPrintilanCustom,
    diskon: {
      memberDiskonId,
      kodePromoEdit,
      diskonCustomInput,
      diskonCustomTipe,
      diaktifkan: diskonTersimpanAda,
    },
  }) !== snapshotAwal, [editForm, editItems, editPrintilanTerpilih, editPrintilanCustom, memberDiskonId, kodePromoEdit, diskonCustomInput, diskonCustomTipe, diskonTersimpanAda, snapshotAwal]);
  const adaPembayaran =
    Number(trx.total_akhir || 0) <= 0 && Number(trx.diskon?.totalDiskon || 0) > 0 ||
    (trx.pembayaran?.riwayatBayar || []).some((bayar) => Number(bayar.jumlah) > 0);
  const memberDiskonTerpilih = daftarMember.find((member) => String(member.id) === memberDiskonId) || null;
  const promoTerpilih = daftarPromo.find((promo) => String(promo.kode || "").toUpperCase() === kodePromoEdit.toUpperCase()) || null;
  const promoBerubah = (trx.diskon?.kodePromo || "") !== (kodePromoEdit || "");

  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const [iv, tx, members, promos, stack, maks, min, pl, mode, dj] =
          await Promise.all([
            invAwal?.length ? invAwal : getInventory(),
            trxAwal?.length ? trxAwal : getTransactionsAktif(),
            getPelangganSuggestions(),
            getPromoCodes(),
            getSettingTenant("diskon_stack", "terbesar"),
            getSettingTenant("diskon_maks_persen", 100),
            getSettingTenant("promo_min_transaksi", 0),
            getSettingTenant("printilan_daftar", []),
            getSettingTenant("printilan_invoice_mode", "dicentang"),
            getSettingTenant("daftar_jaminan", DEFAULT_JAMINAN),
          ]);
        if (!aktif) return;
        setInv(iv || []);
        setTrxAll(tx || []);
        setDaftarMember(members || []);
        setDaftarPromo(promos || []);
        setAturanDiskon({
          stack,
          maksPersen: Number(maks) || 0,
          minTransaksi: Number(min) || 0,
        });
        setPrintilanDaftar(Array.isArray(pl) ? pl : []);
        setPrintilanMode(mode || "dicentang");
        const dasar = Array.isArray(dj) && dj.length ? dj : DEFAULT_JAMINAN;
        // "Tanpa Jaminan" selalu tersedia, walau tenant menyesuaikan daftar.
        setDaftarJaminan(
          dasar.includes(TANPA_JAMINAN) ? dasar : [...dasar, TANPA_JAMINAN],
        );
      } catch {
        /* data pendukung opsional: modal tetap bisa dibuka */
      }
    })();
    return () => {
      aktif = false;
    };
  }, [invAwal, trxAwal]);

  const indeks = useMemo(() => bangunIndeks(trxAll, inv), [trxAll, inv]);

  function snsBebasCepat(idBarang, mulaiISO, selesaiISO, kecualiId) {
    return snsBebasIdx(indeks, idBarang, mulaiISO, selesaiISO, kecualiId);
  }

  async function terapkanPromoEdit() {
    const kode = kodePromoInput.trim().toUpperCase();
    const promo = daftarPromo.find((item) => String(item.kode || "").toUpperCase() === kode);
    if (!promo) return setPromoErrorEdit("Kode promo tidak valid atau tidak ditemukan.");
    const validasi = await validasiPromo(promo.id);
    if (!validasi.ok) return setPromoErrorEdit(validasi.error || "Kode promo tidak valid atau sudah tidak berlaku.");
    const durasiEdit = hitungDurasi(editForm.waktu_ambil_rencana?.toISOString(), editForm.waktu_kembali_rencana?.toISOString());
    if (durasiEdit.error) return setPromoErrorEdit(durasiEdit.error);
    const biaya = (editItems || []).reduce((total, item) => total + hitungSubtotal(item, durasiEdit) * (Number(item.qty) || 0), 0);
    const now = Date.now();
    const dari = promo.berlaku_dari ? new Date(promo.berlaku_dari).getTime() : null;
    const sampai = promo.berlaku_sampai ? new Date(promo.berlaku_sampai).getTime() : null;
    const kuotaTersedia = promo.kuota == null || Number(promo.terpakai || 0) < Number(promo.kuota) || promo.kode === trx.diskon?.kodePromo;
    if ((dari && now < dari) || (sampai && now > sampai) || !kuotaTersedia || biaya < aturanDiskon.minTransaksi)
      return setPromoErrorEdit("Kode promo tidak valid atau tidak memenuhi syarat transaksi.");
    setPromoErrorEdit("");
    setPromoFormTerbuka(false);
    setKodePromoEdit(promo.kode);
    setKodePromoInput(promo.kode);
    setDiskonCustomDirty(true);
    setDiskonCustomInput("0");
    setPromoTerapkanUlang(true);
    setPilihSatu(null);
  }

  function hapusPromoEdit() {
    setKodePromoEdit("");
    setKodePromoInput("");
    setPromoTerapkanUlang(false);
    setPilihSatu(null);
    setPromoFormTerbuka(false);
    setPromoErrorEdit("");
  }

  function buildPrintilanSnapshot(terpilih, custom) {
    return {
      mode: printilanMode,
      daftar: printilanDaftar,
      terpilih,
      custom: String(custom || "").trim(),
    };
  }

  const opsiEdit = useMemo(() => {
    const mulaiE = editForm.waktu_ambil_rencana
      ? new Date(editForm.waktu_ambil_rencana).toISOString()
      : "";
    const selesaiE = editForm.waktu_kembali_rencana
      ? new Date(editForm.waktu_kembali_rencana).toISOString()
      : "";
    const pakaiPeriodeE = Boolean(mulaiE && selesaiE);
    const opts = [];
    const stockCacheEdit = new Map(
      inv.map((item) => [
        item.id,
        pakaiPeriodeE
          ? hitungStokIdx(indeks, item, mulaiE, selesaiE, trx?.id)
          : getStok(item, inv),
      ]),
    );
    const getEditStock = (item) => stockCacheEdit.get(item.id) ?? 0;
    ["satuan", "bundling"].forEach((jenis) => {
      const label = jenis === "satuan" ? "Alat Satuan" : "Paket Bundling";
      const items = inv.filter((i) => i.jenis === jenis);
      const tersedia = items.filter((i) => getEditStock(i) > 0);
      const habis = items.filter((i) => getEditStock(i) < 1);
      tersedia.forEach((item) => {
        opts.push({
          value: String(item.id),
          label: item.nama,
          badge: `Stok ${getEditStock(item)}`,
          tag: (item.tag || "").trim(),
          group: `${label} · ${(item.tag || "").trim() || "Tanpa Tag"}`,
        });
      });
      habis.forEach((item) => {
        opts.push({
          value: String(item.id),
          label: item.nama,
          badge: "Habis",
          tag: (item.tag || "").trim(),
          group: `${label} · ${(item.tag || "").trim() || "Tanpa Tag"}`,
          disabled: true,
        });
      });
    });
    return opts;
  }, [
    inv,
    indeks,
    editForm.waktu_ambil_rencana,
    editForm.waktu_kembali_rencana,
    trx.id,
  ]);

  function tambahEditItem() {
    if (!editSelectedId) return notify("Pilih barang dulu!", "error");
    const refBarang = inv.find((i) => i.id == editSelectedId);
    if (!refBarang) return notify("Barang tidak ditemukan!", "error");
    const mulaiISO = editForm.waktu_ambil_rencana
      ? new Date(editForm.waktu_ambil_rencana).toISOString()
      : "";
    const selesaiISO = editForm.waktu_kembali_rencana
      ? new Date(editForm.waktu_kembali_rencana).toISOString()
      : "";
    const stok =
      mulaiISO && selesaiISO
        ? bebasJumlahPerPeriode(inv, trxAll, refBarang, mulaiISO, selesaiISO, trx.id)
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

  function geserWaktuKembali(deltaJam) {
    const dasar = editForm.waktu_kembali_rencana || editForm.waktu_ambil_rencana || new Date();
    ubahEditWaktu({ waktu_kembali_rencana: new Date(new Date(dasar).getTime() + deltaJam * 3600000) });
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
    const mulaiISO = editForm.waktu_ambil_rencana
      ? new Date(editForm.waktu_ambil_rencana).toISOString()
      : "";
    const selesaiISO = editForm.waktu_kembali_rencana
      ? new Date(editForm.waktu_kembali_rencana).toISOString()
      : "";
    const entries = editItems
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => item?.ref?.jenis === "satuan")
      .map(({ item, idx }) => ({
        key: String(idx),
        nama: item.ref?.nama ?? "(barang tidak ditemukan)",
        butuh: item.qty || 1,
        bebas: snsBebasCepat(item.idBarang, mulaiISO, selesaiISO, trx.id),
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
      const mulaiISO = editForm.waktu_ambil_rencana
        ? new Date(editForm.waktu_ambil_rencana).toISOString()
        : "";
      const selesaiISO = editForm.waktu_kembali_rencana
        ? new Date(editForm.waktu_kembali_rencana).toISOString()
        : "";
      const snBebas =
        mulaiISO && selesaiISO
          ? snsBebasIdx(indeks, item.id, mulaiISO, selesaiISO, trx.id)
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

  async function ubahEditWaktu(patch) {
    const next = { ...editForm, ...patch };
    setEditForm(next);
    if (editSelectedId) await isiSnEdit(editSelectedId);
  }

  async function simpanEdit() {
    const t = trx;
    if (!t || !adaPerubahan) return;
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
if (!trx || typeof document === "undefined") return null;

  const subtotalEdit = editItems.reduce(
    (sum, item) => sum + (Number(item.subtotal) || 0),
    0,
  );
  const diskonCustomNilai = Math.max(0, Number(diskonCustomInput) || 0);
  const potonganCustom =
    diskonCustomTipe === "%"
      ? Math.round((subtotalEdit * Math.min(diskonCustomNilai, 100)) / 100)
      : Math.min(diskonCustomNilai, subtotalEdit);
  const potonganPromo = promoTerpilih
    ? Math.round((subtotalEdit * (Number(promoTerpilih.diskon_persen) || 0)) / 100)
    : Number(trx.diskon?.diskonPromo) || 0;
  const pembayaranTercatat = (trx.pembayaran?.riwayatBayar || []).reduce(
    (sum, bayar) => sum + (Number(bayar.jumlah) || 0),
    0,
  );
  const jamKembali = editForm.waktu_kembali_rencana
    ? new Date(editForm.waktu_kembali_rencana).toLocaleString("id-ID")
    : "Belum ada perubahan";

  return (
    <>
      {editSnModal && (
        <PilihSN
          subjudul="Pilih unit yang akan dimasukkan ke transaksi."
          labelUtama="Simpan"
          entries={editSnModal}
          onBatal={() => setEditSnModal(null)}
          onSimpan={simpanKunciSNEdit}
        />
      )}

      {konfirmasiEdit &&
        createPortal(
          <div
            onClick={() => !loading && setKonfirmasiEdit(null)}
            className="ui-v2 fixed inset-0 z-[10001] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-edit-title"
              onClick={(e) => e.stopPropagation()}
              className="ui-edit-booking"
            >
              <div className="ui-edit-booking__head">
                <div className="ui-edit-booking__who">
                  <span id="confirm-edit-title" className="ui-edit-booking__name">
                    Konfirmasi perubahan
                  </span>
                  <span className="ui-edit-booking__inv">{trx.no_invoice}</span>
                </div>
              </div>
              <div className="ui-edit-booking__cbody">
                {konfirmasiEdit.perubahan.map((grup, gi) => (
                  <div key={`${grup.grup}-${gi}`} className="ui-edit-booking__cgrp">
                    <div className="ui-edit-booking__cgt">{grup.grup}</div>
                    {grup.baris.map(([label, lama, baru], ri) => (
                      <div key={`${label}-${ri}`} className="ui-edit-booking__crow">
                        <span className="ui-edit-booking__ck">{label}</span>
                        <span className="ui-edit-booking__cv">
                          <s>{lama}</s> → <b>{baru}</b>
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
                <div className="ui-edit-booking__cnote">
                  Pembayaran tercatat {formatRupiah(pembayaranTercatat)} tidak berubah.
                  Perubahan dicatat di log aktivitas.
                </div>
              </div>
              <div className="ui-edit-booking__foot">
                <span />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(loading)}
                    onClick={() => setKonfirmasiEdit(null)}
                    className="ui-button ui-button--secondary"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(loading)}
                    onClick={konfirmasiSimpanEdit}
                    className="ui-button ui-button--primary"
                  >
                    {loading ? "Menyimpan..." : "Konfirmasi simpan"}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {createPortal(
        <div
          onClick={() => onClose()}
          className="ui-v2 fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-transaction-title"
            className="ui-edit-booking"
          >
            <div className="ui-edit-booking__head">
              <div className="ui-edit-booking__who">
                <span id="edit-transaction-title" className="ui-edit-booking__name">
                  {editForm.penyewa || trx.no_invoice}
                </span>
                <span className="ui-edit-booking__inv">{trx.no_invoice}</span>
                <span className="ui-edit-booking__st">{trx.status}</span>
              </div>
              <button
                type="button"
                onClick={() => onClose()}
                aria-label="Tutup"
                title="Tutup"
                className="ui-edit-booking__x"
              >
                &times;
              </button>
            </div>

            <div role="tablist" aria-label="Bagian edit booking" className="ui-edit-booking__tabs">
              {[
                ["penyewa", "Penyewa"],
                ["jadwal", "Jadwal"],
                ["barang", "Barang"],
                ["pembayaran", "Pembayaran"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tabAktif === id}
                  onClick={() => setTabAktif(id)}
                  className="ui-edit-booking__tab"
                >
                  {label}
                  {id === "barang" && (
                    <span className="ui-edit-booking__tab-n">{editItems.length}</span>
                  )}
                </button>
              ))}
            </div>

            {tabAktif === "penyewa" && (
              <div className="ui-edit-booking__pane">
                <div className="ui-edit-booking__grid">
                  <div className="ui-edit-booking__f">
                    <label className="ui-edit-booking__l" htmlFor="edit_penyewa_nama">
                      Nama
                    </label>
                    <input
                      id="edit_penyewa_nama"
                      className="ui-edit-booking__in"
                      value={editForm.penyewa}
                      onChange={(e) => setEditForm({ ...editForm, penyewa: e.target.value })}
                    />
                  </div>
                  <div className="ui-edit-booking__f">
                    <label className="ui-edit-booking__l">No. HP</label>
                    <InputHP
                      name="hp_penyewa"
                      ariaLabel="No. HP penyewa"
                      value={editForm.hp_penyewa || ""}
                      onChange={(hp_penyewa) => setEditForm({ ...editForm, hp_penyewa })}
                      daftarPembanding={daftarMember}
                      onPilihDuplikat={(orang) =>
                        setEditForm({
                          ...editForm,
                          penyewa: orang.nama,
                          hp_penyewa: hpNormal(orang.hp),
                          alamat_penyewa: orang.alamat || editForm.alamat_penyewa,
                        })
                      }
                    />
                  </div>
                  <div className="ui-edit-booking__f ui-edit-booking__full">
                    <label className="ui-edit-booking__l" htmlFor="edit_penyewa_alamat">
                      Alamat
                    </label>
                    <textarea
                      id="edit_penyewa_alamat"
                      rows={2}
                      className="ui-edit-booking__ta"
                      value={editForm.alamat_penyewa}
                      onChange={(e) => setEditForm({ ...editForm, alamat_penyewa: e.target.value })}
                    />
                  </div>
                  <div className="ui-edit-booking__f ui-edit-booking__full">
                    <span className="ui-edit-booking__l">Jaminan</span>
                    <div className="ui-edit-booking__chips">
                      {daftarJaminan.map((jaminan) => {
                        const arr = editForm.jaminan_sewa || [];
                        const aktif = arr.includes(jaminan);
                        const nonaktif =
                          jaminan !== TANPA_JAMINAN && arr.includes(TANPA_JAMINAN);
                        return (
                          <button
                            key={jaminan}
                            type="button"
                            aria-pressed={aktif}
                            disabled={nonaktif}
                            onClick={() =>
                              setEditForm({
                                ...editForm,
                                jaminan_sewa: toggleJaminan(arr, jaminan),
                              })
                            }
                            className="ui-edit-booking__chip disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {jaminan}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tabAktif === "jadwal" && (
              <div className="ui-edit-booking__pane">
                <div className="ui-edit-booking__grid">
                  <div className="ui-edit-booking__f">
                    <span className="ui-edit-booking__l">Waktu ambil</span>
                    <DateTimePicker
                      value={editForm.waktu_ambil_rencana}
                      onChange={(v) => ubahEditWaktu({ waktu_ambil_rencana: v })}
                      minDate={new Date()}
                      filterTime={filterTime}
                      showTime
                      placeholder="Pilih tgl & jam"
                    />
                  </div>
                  <div className="ui-edit-booking__f">
                    <span className="ui-edit-booking__l">Waktu kembali</span>
                    <DateTimePicker
                      value={editForm.waktu_kembali_rencana}
                      onChange={(v) => ubahEditWaktu({ waktu_kembali_rencana: v })}
                      minDate={editForm.waktu_ambil_rencana || new Date()}
                      showTime
                      placeholder="Pilih tgl & jam"
                    />
                  </div>
                </div>
                <div className="ui-edit-booking__adj">
                  <div className="ui-edit-booking__adj-h">
                    <span className="ui-edit-booking__l">Ubah waktu kembali</span>
                    <span className="ui-edit-booking__newtime">Kembali: {jamKembali}</span>
                  </div>
                  <div className="ui-edit-booking__quick">
                    {[6, 12, 24].map((jam) => (
                      <button
                        key={jam}
                        type="button"
                        className="ui-edit-booking__qbtn"
                        onClick={() => geserWaktuKembali(jam)}
                      >
                        +{jam} jam
                      </button>
                    ))}
                    <span className="ui-edit-booking__qsep" />
                    {[-6, -12].map((jam) => (
                      <button
                        key={jam}
                        type="button"
                        className="ui-edit-booking__qbtn ui-edit-booking__qbtn--minus"
                        onClick={() => geserWaktuKembali(jam)}
                      >
                        −{Math.abs(jam)} jam
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tabAktif === "barang" && (
              <div className="ui-edit-booking__pane">
                <table className="ui-edit-booking__tbl">
                  <thead>
                    <tr>
                      <th>Nama</th>
                      <th style={{ width: 64 }}>Qty</th>
                      <th>S/N</th>
                      <th className="ui-edit-booking__r" style={{ width: 56 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {editItems.length === 0 && (
                      <tr>
                        <td colSpan={4} className="ui-edit-booking__sn">
                          Belum ada barang.
                        </td>
                      </tr>
                    )}
                    {editItems.map((item, idx) => (
                      <tr key={idx}>
                        <td>{item.ref?.nama ?? "barang tidak ditemukan"}</td>
                        <td>
                          <input
                            className="ui-edit-booking__qty"
                            inputMode="numeric"
                            value={item.qty}
                            onChange={(e) => ubahQtyEdit(idx, e.target.value.replace(/\D/g, ""))}
                            aria-label={`Jumlah ${item.ref?.nama ?? "barang tidak ditemukan"}`}
                          />
                        </td>
                        <td className="ui-edit-booking__sn">
                          {item.ref.jenis === "satuan" ? (
                            <button
                              type="button"
                              onClick={() => kunciSNEdit()}
                              className="ui-edit-booking__sn-btn"
                              title="Klik untuk memilih S/N"
                            >
                              {item.sn || "Pilih S/N"}
                            </button>
                          ) : (item.assignedSNs || []).length === 0 ? (
                            <span>Paket Bundling</span>
                          ) : (
                            (item.assignedSNs || []).map((a, ai) => (
                              <div key={ai}>
                                <span className="font-semibold">{a.nama}:</span>{" "}
                                {(a.sns || []).join(", ")}
                              </div>
                            ))
                          )}
                        </td>
                        <td className="ui-edit-booking__r">
                          <button
                            type="button"
                            onClick={() => hapusEditItem(idx)}
                            className="ui-edit-booking__del"
                          >
                            Hapus
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {printilanDaftar.length > 0 && (
                  <div className="ui-edit-booking__f" style={{ marginTop: 14 }}>
                    <span className="ui-edit-booking__l">Aksesoris</span>
                    <div className="ui-edit-booking__checks">
                      {printilanDaftar.map((item) => (
                        <label key={item} className="ui-edit-booking__check">
                          <input
                            type="checkbox"
                            checked={editPrintilanTerpilih.includes(item)}
                            onChange={(e) =>
                              setEditPrintilanTerpilih(
                                e.target.checked
                                  ? [...editPrintilanTerpilih, item]
                                  : editPrintilanTerpilih.filter((x) => x !== item),
                              )
                            }
                          />
                          {item}
                        </label>
                      ))}
                    </div>
                    <input
                      type="text"
                      className="ui-edit-booking__in"
                      style={{ marginTop: 8 }}
                      value={editPrintilanCustom}
                      onChange={(e) => setEditPrintilanCustom(e.target.value)}
                      placeholder="Aksesoris lain (pisahkan dengan koma)..."
                    />
                  </div>
                )}

                <button
                  type="button"
                  aria-expanded={tambahTerbuka}
                  onClick={() => setTambahTerbuka((v) => !v)}
                  className="ui-edit-booking__add-t"
                >
                  <span aria-hidden="true" className="ui-edit-booking__add-caret">
                    &#9654;
                  </span>
                  Tambah barang
                </button>
                {tambahTerbuka && (
                  <div className="ui-edit-booking__add-b">
                    <SearchableSelect
                      options={opsiEdit}
                      value={editSelectedId}
                      onChange={async (v) => {
                        setEditSelectedId(v);
                        if (v) {
                          await isiSnEdit(v);
                          const qtyInp = document.getElementById("edit_qty_input");
                          if (qtyInp) {
                            qtyInp.style.display = "";
                            qtyInp.value = 1;
                          }
                        }
                      }}
                      placeholder="Pilih barang dari katalog"
                    />
                    <div className="ui-edit-booking__add-r">
                      <input
                        id="edit_qty_input"
                        type="text"
                        inputMode="numeric"
                        defaultValue={1}
                        placeholder="Qty"
                        className="ui-edit-booking__in"
                        onChange={(e) => {
                          e.target.value = e.target.value.replace(/\D/g, "");
                        }}
                      />
                      <button
                        type="button"
                        onClick={tambahEditItem}
                        className="ui-button ui-button--primary"
                      >
                        Tambahkan
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tabAktif === "pembayaran" && (
              <div className="ui-edit-booking__pane">
                <div className="ui-edit-booking__sum">
                  <div className="ui-edit-booking__srow">
                    <span className="ui-edit-booking__k">Subtotal</span>
                    <span className="ui-edit-booking__v">{formatRupiah(subtotalEdit)}</span>
                  </div>

                  {getFITUR().memberPromo && (
                    <>
                      <div className="ui-edit-booking__srow">
                        <span className="ui-edit-booking__k">Diskon</span>
                        <div className="ui-edit-booking__grp">
                          <select
                            value={diskonCustomTipe}
                            aria-label="Tipe diskon"
                            onChange={(e) => {
                              setDiskonCustomDirty(true);
                              setDiskonCustomTipe(e.target.value);
                            }}
                          >
                            <option value="Rp">Rp</option>
                            <option value="%">%</option>
                          </select>
                          <input
                            value={diskonCustomInput}
                            inputMode="numeric"
                            aria-label="Nilai diskon"
                            onChange={(e) => {
                              setDiskonCustomDirty(true);
                              setDiskonCustomInput(e.target.value.replace(/\D/g, ""));
                            }}
                          />
                        </div>
                      </div>
                      <div className="ui-edit-booking__srow ui-edit-booking__srow--hint">
                        <span className="ui-edit-booking__k"></span>
                        <span className="ui-edit-booking__hint">
                          {diskonCustomTipe === "%"
                            ? `${diskonCustomNilai}% = potongan ${formatRupiah(potonganCustom)}`
                            : `Potongan ${formatRupiah(potonganCustom)}`}
                        </span>
                      </div>

                      <div className="ui-edit-booking__promo">
                        {!kodePromoEdit && !promoFormTerbuka && (
                          <button
                            type="button"
                            onClick={() => {
                              setPromoErrorEdit("");
                              setPromoFormTerbuka(true);
                            }}
                            className="ui-edit-booking__promo-add"
                          >
                            + Tambah kode promo
                          </button>
                        )}
                        {promoFormTerbuka && !kodePromoEdit && (
                          <div className="ui-edit-booking__promo-form">
                            <input
                              className="ui-edit-booking__in"
                              value={kodePromoInput}
                              autoFocus
                              onChange={(e) => setKodePromoInput(e.target.value.toUpperCase())}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  terapkanPromoEdit();
                                }
                              }}
                              placeholder="Masukkan kode promo"
                            />
                            <button
                              type="button"
                              onClick={terapkanPromoEdit}
                              className="ui-edit-booking__qbtn"
                            >
                              Terapkan
                            </button>
                          </div>
                        )}
                        {promoErrorEdit && (
                          <div className="ui-edit-booking__promo-err">{promoErrorEdit}</div>
                        )}
                        {kodePromoEdit && (
                          <div className="ui-edit-booking__promo-chip">
                            <span>{kodePromoEdit}</span>
                            <span className="ui-edit-booking__promo-amt">
                              −{formatRupiah(potonganPromo)}
                            </span>
                            <button
                              type="button"
                              title="Lepas promo"
                              onClick={hapusPromoEdit}
                              className="ui-edit-booking__promo-x"
                            >
                              ✕
                            </button>
                          </div>
                        )}
                      </div>

                      {Number(trx.diskon?.diskonMember) > 0 && (
                        <div className="ui-edit-booking__srow ui-edit-booking__srow--diskon">
                          <span className="ui-edit-booking__k">
                            Diskon member
                            {trx.diskon?.memberNama ? ` · ${trx.diskon.memberNama}` : ""}
                            {trx.diskon?.memberPersen ? ` (${trx.diskon.memberPersen}%)` : ""}
                          </span>
                          <span className="ui-edit-booking__v">
                            −{formatRupiah(Number(trx.diskon?.diskonMember) || 0)}
                          </span>
                        </div>
                      )}

                      {aturanDiskon.stack === "satu" && memberDiskonTerpilih && promoTerpilih && (
                        <div className="ui-edit-booking__f" style={{ marginTop: 12 }}>
                          <span className="ui-edit-booking__l">Sumber diskon</span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              aria-pressed={pilihSatu === "member"}
                              onClick={() => setPilihSatu("member")}
                              className="ui-edit-booking__chip"
                            >
                              Pakai member
                            </button>
                            <button
                              type="button"
                              aria-pressed={pilihSatu === "promo"}
                              onClick={() => setPilihSatu("promo")}
                              className="ui-edit-booking__chip"
                            >
                              Pakai promo
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <div className="ui-edit-booking__srow ui-edit-booking__srow--total">
                    <span className="ui-edit-booking__k">Total</span>
                    <span className="ui-edit-booking__v">
                      {formatRupiah(trx.total_akhir || 0)}
                    </span>
                  </div>
                  <p className="ui-edit-booking__hint" style={{ marginTop: 12 }}>
                    Pembayaran tercatat {formatRupiah(pembayaranTercatat)} tidak berubah saat
                    mengedit. Total diperbarui setelah Simpan.
                  </p>
                </div>
              </div>
            )}

            <div className="ui-edit-booking__foot">
              <div>
                {onBatalkan && (
                  <button
                    type="button"
                    onClick={() => onBatalkan(trx)}
                    disabled={trx.status === "Disewa" || Boolean(loading)}
                    title={
                      trx.status === "Disewa"
                        ? "Barang sudah diambil. Gunakan Terima Kembali di board Status Sewa."
                        : ""
                    }
                    className={
                      trx.status === "Disewa" || loading
                        ? "ui-button ui-button--secondary"
                        : "ui-button ui-button--danger"
                    }
                  >
                    Batalkan
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onClose()}
                  className="ui-button ui-button--secondary"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={simpanEdit}
                  disabled={Boolean(loading) || !adaPerubahan}
                  className="ui-button ui-button--primary"
                >
                  {loading ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}