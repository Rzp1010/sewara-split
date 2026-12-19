"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { getInventory, getInventoryByIds, updateInventory, pakaiPromo, tambahLogs, getNamaInvoice } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { getTransactionsAktif, updateTransactions, tambahTransactions, getLastDbError, buatIDUnik, uploadBuktiBayar } from "@/features/transactions/api";

import { formatAngkaInput, hpNormal } from "@/lib/utils";
import { bebasJumlahPerPeriode } from "@/features/inventory/lib/sn";
import { getFITUR } from "@/lib/features";
import BuktiDropzone from "@/components/BuktiDropzone";
import LoadingOverlay from "@/components/LoadingOverlay";
import PilihSN from "@/components/PilihSN";
import PanelAksesoris from "@/features/booking/components/PanelAksesoris";
import BagianIdentitas from "@/features/booking/components/BagianIdentitas";
import BagianWaktu from "@/features/booking/components/BagianWaktu";
import BagianKeranjang from "@/features/booking/components/BagianKeranjang";
import BagianDiskon from "@/features/booking/components/BagianDiskon";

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

  function gantiHpPenyewa(hp) {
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
          <BagianIdentitas
            mode={mode}
            blacklistHit={blacklistHit}
            blacklistArr={blacklistArr}
            namaPenyewa={namaPenyewa}
            gantiNamaPenyewa={gantiNamaPenyewa}
            hp_penyewa={hp_penyewa}
            gantiHpPenyewa={gantiHpPenyewa}
            alamat_penyewa={alamat_penyewa}
            setAlamatPenyewa={setAlamatPenyewa}
            showSaran={showSaran}
            setShowSaran={setShowSaran}
            saranMember={saranMember}
            pilihMemberSaran={pilihMemberSaran}
            memberDipilih={memberDipilih}
            setMemberDipilih={setMemberDipilih}
            setPilihSatu={setPilihSatu}
            daftarJaminan={daftarJaminan}
            jaminanTerpilih={jaminanTerpilih}
            setJaminanTerpilih={setJaminanTerpilih}
          />
          <BagianWaktu
            ambilWaktu={ambilWaktu}
            gantiAmbil={gantiAmbil}
            filterTime={filterTime}
            durasiCepat={durasiCepat}
            isiDurasi={isiDurasi}
            selectedDurasi={selectedDurasi}
            pilihCustom={pilihCustom}
            showCustom={showCustom}
            kembaliWaktu={kembaliWaktu}
            gantiKembali={gantiKembali}
            lewatJamTutup={lewatJamTutup}
          />
        </section>

        <section className="border-b border-[var(--border-color)] py-5">
          <BagianKeranjang
            opsiKatalog={opsiKatalog}
            selectedProductId={selectedProductId}
            setSelectedProductId={setSelectedProductId}
            pilihKatalog={pilihKatalog}
            setCustomItemOpen={setCustomItemOpen}
            tambahKeKeranjang={tambahKeKeranjang}
            cart={cart}
            kunciSNKeranjang={kunciSNKeranjang}
            ubahQtyKeranjang={ubahQtyKeranjang}
            hapusDariKeranjang={hapusDariKeranjang}
            customItemOpen={customItemOpen}
            tambahItemCustom={tambahItemCustom}
            customItemName={customItemName}
            setCustomItemName={setCustomItemName}
            customItemPrice={customItemPrice}
            setCustomItemPrice={setCustomItemPrice}
            kalkulasi={kalkulasi}
            hitungDiskon={hitungDiskon}
          />
          <BagianDiskon
            hitungDiskon={hitungDiskon}
            kalkulasi={kalkulasi}
            showPromoDiskon={showPromoDiskon}
            setShowPromoDiskon={setShowPromoDiskon}
            kodePromoInput={kodePromoInput}
            setKodePromoInput={setKodePromoInput}
            terapkanPromo={terapkanPromo}
            promoDipilih={promoDipilih}
            setPromoDipilih={setPromoDipilih}
            setPilihSatu={setPilihSatu}
            diskonCustomInput={diskonCustomInput}
            setDiskonCustomInput={setDiskonCustomInput}
            diskonCustomTipe={diskonCustomTipe}
            setDiskonCustomTipe={setDiskonCustomTipe}
            aturanDiskon={aturanDiskon}
            memberDipilih={memberDipilih}
            pilihSatu={pilihSatu}
          />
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
        <section className="py-5">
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
