"use client";

// State + handler modal edit transaksi (dipindah verbatim dari ModalEditTransaksi).
import { useEffect, useMemo, useState } from "react";
import { getInventory } from "@/lib/db";
import { getTransactionsAktif } from "@/features/transactions/api";
import { hpNormal } from "@/lib/penyewa";
import { parseJaminan } from "@/features/booking/lib/jaminan";
import { validasiPromo } from "@/features/booking/api";
import { hitungDurasi, hitungSubtotal } from "@/features/transactions/lib/hitung";
import { useNotify } from "@/components/NotificationProvider";
import { useJamOperasional } from "@/features/booking/hooks/useJamOperasional";
import { useStokBooking } from "@/features/booking/hooks/useStokBooking";
import { useMemberPromoData } from "@/features/booking/hooks/useMemberPromoData";
import { useJaminanAksesoris } from "@/features/booking/hooks/useJaminanAksesoris";
import { useEditItems } from "@/features/booking/hooks/useEditItems";
import { useSimpanEdit } from "@/features/booking/hooks/useSimpanEdit";

export function useEditTransaksi({
  trx,
  invAwal,
  trxAwal,
  setLoading,
  onClose,
  onSaved,
}) {
  const { notify } = useNotify();
  const { filterTime, lewatJamTutup } = useJamOperasional();

  // Data pendukung: pakai kiriman halaman kalau ada, kalau tidak ambil sendiri.
  const [inv, setInv] = useState(invAwal || []);
  const [trxAll, setTrxAll] = useState(trxAwal || []);
  const { daftarMember, daftarPromo, aturanDiskon } = useMemberPromoData();
  const { printilanDaftar, printilanMode, daftarJaminan } = useJaminanAksesoris();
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
  const [editPrintilanTerpilih, setEditPrintilanTerpilih] = useState(
    () => trx.printilan?.terpilih || [],
  );
  const [editPrintilanCustom, setEditPrintilanCustom] = useState(
    () => trx.printilan?.custom || "",
  );
  const [tabAktif, setTabAktif] = useState("penyewa");
  const [tambahTerbuka, setTambahTerbuka] = useState(false);
  const [promoFormTerbuka, setPromoFormTerbuka] = useState(false);
  const [promoErrorEdit, setPromoErrorEdit] = useState("");
  const [konfirmasiEdit, setKonfirmasiEdit] = useState(null);

  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const [iv, tx] = await Promise.all([
          invAwal?.length ? invAwal : getInventory(),
          trxAwal?.length ? trxAwal : getTransactionsAktif(),
        ]);
        if (!aktif) return;
        setInv(iv || []);
        setTrxAll(tx || []);
      } catch {
        /* data pendukung opsional: modal tetap bisa dibuka */
      }
    })();
    return () => {
      aktif = false;
    };
  }, [invAwal, trxAwal]);

  const {
    mulaiISO,
    selesaiISO,
    snsBebasCepat,
    opsiKatalog: opsiEdit,
  } = useStokBooking({
    inv,
    trx: trxAll,
    ambilWaktu: editForm.waktu_ambil_rencana,
    kembaliWaktu: editForm.waktu_kembali_rencana,
    kecualiId: trx?.id,
  });

  const {
    editItems,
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
  } = useEditItems({
    inv,
    trxAll,
    trx,
    editForm,
    mulaiISO,
    selesaiISO,
    snsBebasCepat,
    notify,
  });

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

  async function ubahEditWaktu(patch) {
    const next = { ...editForm, ...patch };
    setEditForm(next);
    if (editSelectedId) await isiSnEdit(editSelectedId);
  }

  function geserWaktuKembali(deltaJam) {
    const dasar = editForm.waktu_kembali_rencana || editForm.waktu_ambil_rencana || new Date();
    ubahEditWaktu({ waktu_kembali_rencana: new Date(new Date(dasar).getTime() + deltaJam * 3600000) });
  }

  const { simpanEdit, konfirmasiSimpanEdit } = useSimpanEdit({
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
  });

  return {
    filterTime,
    lewatJamTutup,
    daftarMember,
    printilanDaftar,
    daftarJaminan,
    kodePromoInput,
    setKodePromoInput,
    kodePromoEdit,
    promoTerpilih,
    promoFormTerbuka,
    setPromoFormTerbuka,
    promoErrorEdit,
    setPromoErrorEdit,
    diskonCustomInput,
    setDiskonCustomInput,
    diskonCustomTipe,
    setDiskonCustomTipe,
    setDiskonCustomDirty,
    pilihSatu,
    setPilihSatu,
    memberDiskonTerpilih,
    aturanDiskon,
    editForm,
    setEditForm,
    editItems,
    editSelectedId,
    setEditSelectedId,
    editPrintilanTerpilih,
    setEditPrintilanTerpilih,
    editPrintilanCustom,
    setEditPrintilanCustom,
    editSnModal,
    setEditSnModal,
    tabAktif,
    setTabAktif,
    tambahTerbuka,
    setTambahTerbuka,
    konfirmasiEdit,
    setKonfirmasiEdit,
    opsiEdit,
    adaPerubahan,
    tambahEditItem,
    hapusEditItem,
    ubahQtyEdit,
    kunciSNEdit,
    simpanKunciSNEdit,
    isiSnEdit,
    ubahEditWaktu,
    geserWaktuKembali,
    terapkanPromoEdit,
    hapusPromoEdit,
    simpanEdit,
    konfirmasiSimpanEdit,
  };
}
