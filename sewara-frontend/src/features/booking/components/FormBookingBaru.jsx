"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { getInventory, getInventoryByIds, updateInventory, pakaiPromo, tambahLogs, getNamaInvoice } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { getTransactionsAktif, updateTransactions, tambahTransactions, getLastDbError, buatIDUnik, uploadBuktiBayar } from "@/features/transactions/api";

import {
  formatAngkaInput,
  formatRupiah,
  kondisiUnit,
  catatanUnit,
  terBlacklist,
  hpNormal,
} from "@/lib/utils";
import { bebasJumlahPerPeriode } from "@/features/inventory/lib/sn";
import { getFITUR } from "@/lib/features";
import BuktiDropzone from "@/components/BuktiDropzone";
import SearchableSelect from "@/components/SearchableSelect";
import DateTimePicker from "@/components/DateTimePicker";
import LoadingOverlay from "@/components/LoadingOverlay";
import PilihSN from "@/components/PilihSN";
import PanelJaminan from "@/features/booking/components/PanelJaminan";
import PanelAksesoris from "@/features/booking/components/PanelAksesoris";
import InputHP from "@/components/ui/InputHP";
import { Modal } from "@/components/ui/Modal";

import { toggleJaminan } from "@/features/booking/lib/jaminan";
import {
  bangunIndeks,
  snsTerpakaiIdx,
  hitungStokIdx,
  batasAmbilMundur,
} from "@/features/booking/lib/stok";
import { useJamOperasional } from "@/features/booking/hooks/useJamOperasional";
import { useStokBooking } from "@/features/booking/hooks/useStokBooking";
import { useBlacklistPenyewa } from "@/features/booking/hooks/useBlacklistPenyewa";
import { useJaminanAksesoris } from "@/features/booking/hooks/useJaminanAksesoris";
import { useMemberPromoData } from "@/features/booking/hooks/useMemberPromoData";
import { useWaktuBooking } from "@/features/booking/hooks/useWaktuBooking";
import { useKeranjangBooking } from "@/features/booking/hooks/useKeranjangBooking";
import { useDiskonBooking } from "@/features/booking/hooks/useDiskonBooking";
import {
  cariBookingSama,
  susunTransaksiBooking,
  susunMergeTarget,
} from "@/features/booking/lib/susun";


export default function FormBookingBaru({ mode = "page", daftarAktif = [], katalog = null, notify = () => {}, confirmChoice = async () => null, onSukses, onTutup }) {
  const { filterTime, lewatJamTutup } = useJamOperasional();
  const [invFetched, setInvFetched] = useState([]);
  const inv = useMemo(() => katalog !== null ? (katalog || []) : invFetched, [katalog, invFetched]);
  const trx = daftarAktif;
  const [dpJumlah, setDpJumlah] = useState("");
  const [dpMetode, setDpMetode] = useState("Tunai");
  const [buktiFile, setBuktiFile] = useState(null);
  const {
    printilanDaftar,
    printilanMode,
    printilanTerpilih,
    setPrintilanTerpilih,
    printilanCustom,
    setPrintilanCustom,
    daftarJaminan,
    jaminanTerpilih,
    setJaminanTerpilih,
  } = useJaminanAksesoris();
  const [loading, setLoading] = useState("");
  const prefillTerpakai = useRef(false);
  const keranjangRef = useRef({});

  const { daftarMember, daftarPromo, aturanDiskon } = useMemberPromoData();

  // Identitas penyewa (controlled) + autocomplete member
  const [namaPenyewa, setNamaPenyewa] = useState("");
  const [hp_penyewa, setHpPenyewa] = useState("");
  const [alamat_penyewa, setAlamatPenyewa] = useState("");
  const [saranMember, setSaranMember] = useState([]);
  const [showSaran, setShowSaran] = useState(false);
  const { blacklistHit, blacklistArr } = useBlacklistPenyewa({
    namaPenyewa,
    hp_penyewa,
  });

  const {
    ambilWaktu,
    setAmbilWaktu,
    kembaliWaktu,
    setKembaliWaktu,
    showCustom,
    setShowCustom,
    selectedDurasi,
    setSelectedDurasi,
    durasiCepat,
    isiDurasi,
    pilihCustom,
    gantiAmbil,
    gantiKembali,
  } = useWaktuBooking({ notify, keranjangRef });

  const {
    indeks,
    mulaiISO,
    selesaiISO,
    pakaiPeriode,
    snsBebasCepat,
    hitungStokBebas,
    getCachedStock,
    opsiKatalog,
    snsTerpakaiCepat,
  } = useStokBooking({ inv, trx, ambilWaktu, kembaliWaktu });

  const {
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
  } = useKeranjangBooking({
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
  });

  // Handler useWaktuBooking memanggil keranjang lewat ref (dipanggil saat event).
  useEffect(() => {
    keranjangRef.current = { cartRef, hitungTotal, revalidasiKeranjang };
  });

  const {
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
  } = useDiskonBooking({ daftarPromo, aturanDiskon, kalkulasi, notify });

  // Handoff gantt → booking: item dari Tracking Alat dititipkan lewat sessionStorage.
  // Ref item sudah membawa objek inventory utuh, jadi tidak perlu tunggu katalog.
  useEffect(() => {
    if (typeof window === "undefined" || prefillTerpakai.current) return;
    prefillTerpakai.current = true;
    (async () => {
      try {
        const raw = sessionStorage.getItem("rentalpro_booking_prefill");
        if (!raw) return;
        sessionStorage.removeItem("rentalpro_booking_prefill");
        const data = JSON.parse(raw);
        const ambilISO = typeof data?.ambilISO === "string" ? data.ambilISO : "";
        const kembaliISO =
          typeof data?.kembaliISO === "string" ? data.kembaliISO : "";
        const items = Array.isArray(data?.items) ? data.items : [];
        const a = new Date(ambilISO);
        const k = new Date(kembaliISO);
        if (
          !ambilISO ||
          !kembaliISO ||
          items.length === 0 ||
          Number.isNaN(a.getTime()) ||
          Number.isNaN(k.getTime())
        )
          return;
        setAmbilWaktu(a);
        setKembaliWaktu(k);
        setShowCustom(true);
        cartRef.current = items;
        setCart(items);
      } catch (e) {
        notify("Prefill booking gagal dibaca: " + e.message, "error");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (katalog === null) getInventory().then((data) => setInvFetched(data || [])).catch(() => notify("Gagal memuat data booking", "error"));
  }, [katalog, notify]);

  // ---- Autocomplete member di kolom nama penyewa ----
  function gantiNamaPenyewa(v) {
    setNamaPenyewa(v);
    const cocokMember = daftarMember.find(
      (m) =>
        m.sumber === "member" &&
        m.status === "aktif" &&
        String(m.nama || "").trim().toLowerCase() === v.trim().toLowerCase() &&
        hpNormal(m.hp) &&
        hpNormal(m.hp) === hpNormal(hp_penyewa),
    );
    if (cocokMember) {
      setMemberDipilih(cocokMember);
      setPilihSatu(null);
    } else if (
      memberDipilih &&
      (v.trim().toLowerCase() !== memberDipilih.nama.trim().toLowerCase() ||
        hpNormal(hp_penyewa) !== hpNormal(memberDipilih.hp))
    ) {
      setMemberDipilih(null);
      setPilihSatu(null);
    }
    if (!getFITUR().memberPromo) return;
    const q = v.trim().toLowerCase();
    if (!q) {
      setSaranMember([]);
      setShowSaran(false);
      return;
    }
    const cocok = daftarMember
      .filter(
        (m) =>
          (m.sumber === "history" || m.status === "aktif") &&
          m.nama &&
          m.nama.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        const aName = a.nama.toLowerCase();
        const bName = b.nama.toLowerCase();
        const aStarts = aName.startsWith(q);
        const bStarts = bName.startsWith(q);
        if (aStarts && !bStarts) return -1;
        if (!aStarts && bStarts) return 1;
        return aName.localeCompare(bName);
      })
      .slice(0, 8);
    setSaranMember(cocok);
    setShowSaran(cocok.length > 0);
  }

  function pilihMemberSaran(m) {
    setNamaPenyewa(m.nama || "");
    setHpPenyewa(m.hp || "");
    setAlamatPenyewa(m.alamat || "");
    setMemberDipilih(m.sumber === "member" && m.status === "aktif" ? m : null);
    setPilihSatu(null);
    setSaranMember([]);
    setShowSaran(false);
  }

  function buildPrintilanSnapshot(
    terpilih = printilanTerpilih,
    custom = printilanCustom,
  ) {
    return {
      mode: printilanMode,
      daftar: printilanDaftar,
      terpilih,
      custom: custom.trim(),
    };
  }

  function resetFormBooking() {
    setNamaPenyewa("");
    setHpPenyewa("");
    setAlamatPenyewa("");
    setSaranMember([]);
    setShowSaran(false);
    setMemberDipilih(null);
    setAmbilWaktu(null);
    setKembaliWaktu(null);
    setSelectedProductId("");
    setSnDipilih("");
    setSnOptions([]);
    setDpJumlah("");
    setBuktiFile(null);
    setKodePromoInput("");
    setDiskonCustomInput("");
    setDiskonCustomTipe("%");
    setShowPromoDiskon(false);
    setCart([]);
    setPrintilanTerpilih([]);
    setPrintilanCustom("");
    setKalkulasi({ error: "Pilih waktu", biaya: 0, durasi_teks: "-" });
  }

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


  return (
    <div className={`${mode === "modal" ? "ui-v2 ui-booking-scope booking-modal-form" : "ui-booking-scope"} ${mode === "modal" ? "min-h-0 w-full" : "w-full"}`}>
      {mode === "page" && <h2 className="mb-5 text-xl font-bold tracking-tight text-[var(--text-primary)]">Buat booking</h2>}
      <div className={`w-full overflow-hidden bg-[var(--bg-surface)] px-4 md:px-6 ${mode === "modal" ? "mx-auto max-w-[600px] rounded-[14px]" : "rounded-[14px] border border-[var(--border-color)]"}`}>
          <section className="border-b border-[var(--border-color)] py-5">
            {blacklistHit && (
              <div className="ui-booking-alert ui-booking-alert--danger">
                <svg
                  className="mt-0.5 h-5 w-5 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <line x1="9" y1="9" x2="15" y2="15" />
                  <line x1="15" y1="9" x2="9" y2="15" />
                </svg>
                <span>
                  <strong>Penyewa ter-blacklist.</strong>{" "}
                  {blacklistHit.alasan
                    ? `Alasan: ${blacklistHit.alasan}.`
                    : "Penyewa ini pernah bermasalah."}{" "}
                  Booking tetap bisa dilanjutkan, hati-hati.
                </span>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="ui-booking-label">
                  Penyewa
                </label>
                <div className="relative">
                  <input
                    id="nama_penyewa"
                    className="ui-control"
                    value={namaPenyewa}
                    onChange={(e) => gantiNamaPenyewa(e.target.value)}
                    onBlur={() => setTimeout(() => setShowSaran(false), 150)}
                    autoComplete="off"
                    placeholder="Ketik nama..."
                  />
                  {getFITUR().memberPromo &&
                    showSaran &&
                    saranMember.length > 0 && (
                      <div className="ui-booking-popover">
                        {saranMember.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => pilihMemberSaran(m)}
                            className="ui-booking-list-option"
                          >
                            <span className="flex min-w-0 flex-col items-start gap-0.5">
                              <span className="font-bold">{m.nama}</span>
                              <span className="flex flex-wrap gap-1">
                                {m.sumber === "member" && (
                                  <span className="ui-booking-badge ui-booking-badge--success">
                                    Member
                                  </span>
                                )}
                                {terBlacklist(blacklistArr, { nama: m.nama, hp: m.hp }) && (
                                  <span className="ui-booking-badge ui-booking-badge--danger">
                                    Blacklist
                                  </span>
                                )}
                              </span>
                            </span>
                            <span className="text-xs text-[var(--text-secondary)]">
                              {m.hp || "-"}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                </div>
                {getFITUR().memberPromo && memberDipilih && (
                  <div className="flex items-center gap-2 mt-2">
                    <span
                      className={`ui-booking-badge ${memberDipilih.sumber === "history" ? "ui-booking-badge--info" : "ui-booking-badge--success"}`}
                    >
                      {memberDipilih.sumber === "member" && "Member: "}
                      {memberDipilih.nama}
                      {Number(memberDipilih.diskon_persen) > 0
                        ? ` • ${memberDipilih.diskon_persen}%`
                        : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMemberDipilih(null);
                        setPilihSatu(null);
                      }}
                      className="ui-button ui-button--icon ui-button--control ui-button--ghost shrink-0"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
              <div>
                <label className="ui-booking-label">
                  No. HP
                </label>
                <InputHP
                  name="hp_penyewa"
                  ariaLabel="No. HP penyewa"
                  value={hp_penyewa}
                  onChange={(hp) => {
                    setHpPenyewa(hp);
                    const cocok = daftarMember.find(
                      (m) =>
                        m.sumber === "member" &&
                        m.status === "aktif" &&
                        String(m.nama || "").trim().toLowerCase() === namaPenyewa.trim().toLowerCase() &&
                        hpNormal(m.hp) && hpNormal(m.hp) === hpNormal(hp),
                    );
                    setMemberDipilih(cocok || null);
                    if (!cocok) setPilihSatu(null);
                  }}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4">
              <PanelJaminan
                scope={mode === "page" ? "booking" : "shared"}
                daftar={daftarJaminan}
                terpilih={jaminanTerpilih}
                onToggle={(o) => setJaminanTerpilih((p) => toggleJaminan(p, o))}
              />
              <div className="md:col-span-2">
                <label className="ui-booking-label">
                  Alamat
                </label>
                <textarea
                  id="alamat_penyewa"
                  rows={2}
                  value={alamat_penyewa}
                  onChange={(e) => setAlamatPenyewa(e.target.value)}
                  className="ui-control min-h-[60px] h-auto resize-y py-2.5 text-left"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="ui-booking-label">
                  Waktu Ambil
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <DateTimePicker
                      value={ambilWaktu}
                      onChange={gantiAmbil}
                      minDate={new Date()}
                      filterTime={filterTime}
                      showTime
                      placeholder="Pilih tgl & jam ambil"
                      inputClassName="ui-control"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      const m = now.getMinutes();
                      // snap 30 menit: 00-14 -> :00, 15-44 -> :30, 45-59 -> jam berikutnya
                      const rounded = Math.round(m / 30) * 30;
                      now.setMinutes(rounded, 0, 0);
                      if (
                        getSetting("jam_mode", "buka_tutup") === "buka_tutup"
                      ) {
                        const buka =
                          parseInt(getSetting("jam_buka", "6"), 10) || 6;
                        const tutup =
                          parseInt(getSetting("jam_tutup", "22"), 10) || 22;
                        if (now.getHours() < buka) now.setHours(buka, 0, 0, 0);
                        if (now.getHours() > tutup)
                          now.setHours(tutup, 0, 0, 0);
                      }
                      gantiAmbil(now);
                    }}
                    className="ui-button ui-button--control ui-button--secondary shrink-0"
                  >
                    Sekarang
                  </button>
                </div>
              </div>
              <div>
                <label className="ui-booking-label">
                  Durasi Sewa
                </label>
                <div className="flex flex-wrap gap-2">
                  {durasiCepat.map((d) => (
                    <button
                      key={d.jam}
                      type="button"
                      onClick={() => isiDurasi(d.jam)}
                      aria-pressed={selectedDurasi === d.jam}
                      className="ui-chip"
                    >
                      {d.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={pilihCustom}
                    aria-pressed={showCustom}
                    className="ui-chip"
                  >
                    Custom
                  </button>
                </div>
              </div>
            </div>
            {showCustom && (
              <div className="grid grid-cols-1 sm:grid-cols-2 mt-4">
                <div className="col-span-full">
                  <label className="ui-booking-label">
                    Waktu Kembali (Manual)
                  </label>
                  <DateTimePicker
                    value={kembaliWaktu}
                    onChange={gantiKembali}
                    minDate={ambilWaktu || new Date()}
                    showTime
                    placeholder="Pilih tgl & jam kembali"
                    inputClassName="ui-control"
                  />
                </div>
              </div>
            )}
            {kembaliWaktu && lewatJamTutup(kembaliWaktu) && (
              <div className="ui-booking-alert ui-booking-alert--warning mt-3">
                <svg
                  className="mt-0.5 h-4 w-4 shrink-0"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>
                  Waktu kembali melewati jam operasional (tutup{" "}
                  {parseInt(getSetting("jam_tutup", "22"), 10) || 22}.00).
                  Booking tetap bisa disimpan.
                </span>
              </div>
            )}
          </section>

          <section className="border-b border-[var(--border-color)] py-5">
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto] items-end gap-3 mb-3">
              <div className="flex-[3] min-w-0">
                <label className="ui-booking-label">
                  Produk
                </label>
                <SearchableSelect
                  options={opsiKatalog}
                  value={selectedProductId}
                  onChange={(v) => {
                    setSelectedProductId(v);
                    pilihKatalog(v);
                  }}
                  placeholder="-- Pilih Katalog --"
                  triggerClassName="ui-control min-h-0"
                />
              </div>
              <button
                type="button"
                onClick={() => setCustomItemOpen(true)}
                className="ui-button ui-button--control ui-button--icon ui-button--secondary ui-booking-button--icon text-lg font-medium"
                aria-label="Tambah item custom"
                title="Tambah item custom"
              >
                +
              </button>
              <button
                type="button"
                onClick={tambahKeKeranjang}
                className="ui-button ui-button--control ui-button--secondary"
              >
                Masukkan
              </button>
            </div>

            <div className="ui-booking-scope__table-wrap">
              <table className="ui-booking-scope__table">
                <colgroup>
                  <col style={{ width: "30%" }} />
                  <col style={{ width: "20%" }} />
                  <col style={{ width: "10%" }} />
                  <col style={{ width: "15%" }} />
                  <col style={{ width: "15%" }} />
                  <col style={{ width: "10%" }} />
                </colgroup>
                <thead className="">
                  <tr className="">
                    <th className="text-left">
                      Produk
                    </th>
                    <th className="text-left">
                      S/N
                    </th>
                    <th className="text-center">
                      Qty
                    </th>
                    <th className="text-right">
                      Harga
                    </th>
                    <th className="text-right">
                      Total
                    </th>
                    <th className="py-2.5 px-3 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"></th>
                  </tr>
                </thead>
                <tbody>
                  {cart.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="ui-booking-scope__table-empty"
                      >
                        Keranjang kosong.
                      </td>
                    </tr>
                  )}
                  {cart.map((c, idx) => (
                    <tr
                      key={idx}
                      className=""
                    >
                      <td className="font-semibold truncate">
                        {c.ref.nama}
                      </td>
                      <td className="max-w-[16rem] break-words whitespace-normal text-[var(--ui-blue)]">
                        {!c.custom && c.ref.jenis === "satuan" ? (
                          <>
                            <button
                              type="button"
                              onClick={() => kunciSNKeranjang()}
                              className="inline-block max-w-full truncate align-bottom text-xs text-[var(--ui-blue)] underline decoration-dotted hover:text-[var(--ui-ink)]"
                              title="Klik untuk memilih S/N"
                            >
                              {c.sn ? c.sn : "Pilih S/N"}
                            </button>
                            {(c.sn || "")
                              .split(", ")
                              .filter(Boolean)
                              .map((s) => {
                                const cat = catatanUnit(c.ref, s);
                                if (kondisiUnit(c.ref, s) !== "bermasalah")
                                  return null;
                                return (
                                  <div
                                    key={s}
                                    className="text-[10px] text-orange-600"
                                    style={{ whiteSpace: "normal" }}
                                  >
                                    ⚠ Bermasalah{cat ? `: ${cat}` : ""}
                                  </div>
                                );
                              })}
                          </>
                        ) : c.custom ? (
                          "Custom"
                        ) : (c.assignedSNs || []).length > 0 ? (
                          <div className="flex flex-col gap-0.5">
                            {c.assignedSNs.map((a, ai) => (
                              <div key={ai} className="text-[11px] leading-tight">
                                <span className="font-semibold">{a.nama}:</span>{" "}
                                <span
                                  style={{
                                    fontFamily: "ui-monospace, monospace",
                                  }}
                                >
                                  {(a.sns || []).join(", ")}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (c.ref.komponen || []).length > 0 ? (
                          <div className="flex flex-col gap-0.5">
                            {(c.ref.komponen || []).map((k, ki) => (
                              <div
                                key={ki}
                                className="text-[11px] leading-tight text-[var(--text-secondary)]"
                              >
                                {k.qty}x {k.nama}
                              </div>
                            ))}
                          </div>
                        ) : (
                          "Paket Bundling"
                        )}
                      </td>
                      <td className="text-center">
                        <input type="text" inputMode="numeric" value={c.qty} onChange={(e) => ubahQtyKeranjang(idx, e.target.value.replace(/\D/g, ""))} disabled={c.custom} className="ui-booking-control ui-booking-control--compact" aria-label={`Jumlah ${c.ref.nama}`} />
                      </td>
                      <td className="text-right text-[var(--text-primary)]">
                        {formatRupiah(c.hargaSatuan || 0)}
                      </td>
                      <td className="text-right font-semibold">
                        {formatRupiah(c.subtotal || 0)}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => hapusDariKeranjang(idx)}
                          className="ui-button ui-button--sm ui-button--danger"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Modal
              isOpen={customItemOpen}
              onClose={() => setCustomItemOpen(false)}
              title="Item Custom"
              size="sm"
              className="ui-v2"
              footer={
                <>
                  <button type="button" onClick={() => setCustomItemOpen(false)} className="ui-button ui-button--ghost ui-booking-button--modal-footer">Batal</button>
                  <button type="button" onClick={tambahItemCustom} className="ui-button ui-button--primary ui-booking-button--modal-footer">Simpan</button>
                </>
              }
            >
              <div className="space-y-4">
                <div>
                  <label className="ui-booking-label" htmlFor="custom-item-name">Nama barang</label>
                  <input id="custom-item-name" autoFocus value={customItemName} onChange={(e) => setCustomItemName(e.target.value)} className="ui-booking-control" maxLength={120} />
                </div>
                <div>
                  <label className="ui-booking-label" htmlFor="custom-item-price">Harga</label>
                  <input id="custom-item-price" inputMode="numeric" value={customItemPrice} onChange={(e) => setCustomItemPrice(e.target.value.replace(/\D/g, ""))} className="ui-booking-control" placeholder="0" />
                </div>
              </div>
            </Modal>
            <div className="ui-booking-summary">
              <div>
                <p className="ui-booking-summary__label mb-0">Durasi:</p>
                <p className="text-lg font-bold mb-0">
                  {kalkulasi.durasi_teks}
                </p>
              </div>
              <div className="text-right">
                <p className="ui-booking-summary__label mb-0">Total Biaya</p>
                <p className="ui-booking-summary__total mb-0">
                  {formatRupiah(hitungDiskon(kalkulasi.biaya || 0).biayaAkhir)}
                </p>
              </div>
            </div>

            {getFITUR().memberPromo && (
              <div className="mt-4">
                {(() => {
                  const d = hitungDiskon(kalkulasi.biaya || 0);
                  if (d.totalDiskon <= 0) return null;
                  return (
                    <div className="mb-4 text-13">
                      {d.diskonMember > 0 && (
                        <div className="ui-booking-discount-row">
                          <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                            <span>
                              Diskon Member
                              {d.sumberDiskon?.startsWith("durasi") &&
                                ` (${d.sumberDiskon})`}
                            </span>
                            {d.persenEfektif > 0 && (
                              <span className="ui-booking-percent-badge">
                                {d.persenEfektif}%
                              </span>
                            )}
                          </span>
                          <span className="ui-booking-discount-value">
                            -{formatRupiah(d.diskonMember)}
                          </span>
                        </div>
                      )}
                      {d.diskonPromo > 0 && (
                        <div className="ui-booking-discount-row">
                          <span className="text-[var(--text-secondary)]">Diskon Promo</span>
                          <span className="ui-booking-discount-value">
                            -{formatRupiah(d.diskonPromo)}
                          </span>
                        </div>
                      )}
                      {d.diskonCustom > 0 && (
                        <div className="ui-booking-discount-row">
                          <span className="text-[var(--text-secondary)]">Discount Custom</span>
                          <span className="ui-booking-discount-value">
                            -{formatRupiah(d.diskonCustom)}
                          </span>
                        </div>
                      )}
                      <div
                        className="ui-booking-summary__discount-total"
                      >
                        <span className="font-semibold text-base">
                          Total Setelah Diskon
                        </span>
                        <span className="font-bold text-xl text-[var(--color-success-text)]">
                          {formatRupiah(d.biayaAkhir)}
                        </span>
                      </div>
                    </div>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => setShowPromoDiskon((v) => !v)}
                  className="ui-button ui-button--sm ui-button--ghost mt-2 px-0 underline-offset-2 hover:underline"
                >
                  {showPromoDiskon ? "− Promo & Diskon" : "+ Promo & Diskon"}
                </button>
                {showPromoDiskon && (
                  <>
                    <div className="flex items-center gap-2 mt-3">
                      <div className="flex-1 min-w-0">
                        <label className="ui-booking-label">
                          Kode Promo
                        </label>
                        <input
                          type="text"
                          value={kodePromoInput}
                          onChange={(e) =>
                            setKodePromoInput(e.target.value.toUpperCase())
                          }
                          placeholder="Masukkan kode promo"
                          className="ui-control"
                          autoComplete="off"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={terapkanPromo}
                        className="ui-button ui-button--sm ui-button--primary ui-booking-button--inline"
                      >
                        Terapkan
                      </button>
                      {promoDipilih && (
                        <button
                          type="button"
                          onClick={() => {
                            setPromoDipilih(null);
                            setPilihSatu(null);
                          }}
                          className="ui-button ui-button--sm ui-button--secondary ui-booking-button--inline"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                    <div className="flex items-end gap-2 mt-3 flex-wrap">
                      <div className="flex-1 min-w-0">
                        <label className="ui-booking-label">
                          Discount Custom
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={diskonCustomInput}
                          onChange={(e) =>
                            setDiskonCustomInput(
                              e.target.value.replace(/\D/g, ""),
                            )
                          }
                          placeholder="0"
                          className="ui-control"
                        />
                      </div>
                      <div className="shrink-0">
                        <label className="ui-booking-label">
                          Tipe
                        </label>
                        <select
                          value={diskonCustomTipe}
                          onChange={(e) => setDiskonCustomTipe(e.target.value)}
                          className="ui-booking-control ui-booking-control--type"
                        >
                          <option value="%">%</option>
                          <option value="Rp">Rp</option>
                        </select>
                      </div>
                    </div>
                    {promoDipilih && (
                      <p className="text-xs text-[var(--text-secondary)] mt-2 mb-0">
                        Promo{" "}
                        <span className="font-bold">{promoDipilih.kode}</span>{" "}
                        aktif: diskon {promoDipilih.diskon_persen}%.
                      </p>
                    )}
                    {aturanDiskon.stack === "satu" &&
                      memberDipilih &&
                      promoDipilih && (
                        <div className="flex gap-2 flex-wrap mt-3">
                          <button
                            type="button"
                            onClick={() => setPilihSatu("member")}
                            aria-pressed={pilihSatu !== "promo"}
                            className="ui-chip"
                          >
                            Diskon Member
                          </button>
                          <button
                            type="button"
                            onClick={() => setPilihSatu("promo")}
                            aria-pressed={pilihSatu === "promo"}
                            className="ui-chip"
                          >
                            Diskon Promo
                          </button>
                        </div>
                      )}
                  </>
                )}
              </div>
            )}
          </section>

          <section className="border-b border-[var(--border-color)] py-5">
          <PanelAksesoris
            varian="form"
            scope={mode === "page" ? "booking" : "shared"}
            daftar={printilanDaftar}
            terpilih={printilanTerpilih}
            custom={printilanCustom}
            onToggle={(item, dicentang) =>
              setPrintilanTerpilih(
                dicentang
                  ? [...printilanTerpilih, item]
                  : printilanTerpilih.filter((x) => x !== item),
              )
            }
            onChangeCustom={setPrintilanCustom}
          />

          </section>
          <section
            className="py-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
              <div>
                <label className="ui-booking-label">
                  Jumlah DP
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={formatAngkaInput(dpJumlah)}
                  onChange={(e) =>
                    setDpJumlah(e.target.value.replace(/\D/g, ""))
                  }
                  placeholder="0"
                  className="ui-control"
                />
              </div>
              <div>
                <label className="ui-booking-label">
                  Metode Bayar
                </label>
                <div className="flex gap-2 flex-wrap">
                  {["Tunai", "Transfer", "QRIS"].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDpMetode(m)}
                      aria-pressed={dpMetode === m}
                      className="ui-chip"
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {parseFloat(dpJumlah) > 0 && (
              <div className="mt-3">
                <label className="ui-booking-label">
                  Bukti Pembayaran (Opsional)
                </label>
                <BuktiDropzone value={buktiFile} onChange={setBuktiFile} />
              </div>
            )}
            <p className="mt-3 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
              {getSetting("aturan_dp", "bebas") === "wajib"
                ? "Aturan DP aktif: wajib diisi sebelum booking disimpan."
                : "Booking tanpa DP tidak terkunci — bisa diambil penyewa lain yang DP lebih cepat."}
            </p>
          </section>
          <div className="flex items-center justify-end gap-2 border-t border-[var(--border-color)] py-3.5">
            {mode === "modal" && (
              <button
                type="button"
                onClick={onTutup}
                className="ui-button ui-button--ghost"
              >
                Batal
              </button>
            )}
            <button
              type="button"
              onClick={buatBooking}
              disabled={Boolean(loading)}
              className="ui-button ui-button--primary"
            >
              Buat booking
            </button>
          </div>

            {snKeranjang && (
        <PilihSN
          subjudul="Pilih unit yang akan dimasukkan ke keranjang."
          labelUtama="Masukkan"
          entries={snKeranjang}
          onBatal={() => setSnKeranjang(null)}
          onSimpan={simpanKunciSNKeranjang}
        />
      )}
      {loading && (
        <LoadingOverlay
          teks={loading}
          subteks="Mohon tunggu, jangan tutup halaman ini..."
        />
      )}
      </div>
    </div>
  );
}
