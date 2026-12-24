"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { getInventory } from "@/lib/db";
import { getSetting } from "@/lib/settings";

import { formatAngkaInput } from "@/lib/format";
import { hpNormal } from "@/lib/penyewa";
import { getFITUR } from "@/lib/features";
import BuktiDropzone from "@/components/BuktiDropzone";
import LoadingOverlay from "@/components/LoadingOverlay";
import PilihSN from "@/components/PilihSN";
import PanelAksesoris from "@/features/booking/components/PanelAksesoris";
import BagianIdentitas from "@/features/booking/components/BagianIdentitas";
import BagianWaktu from "@/features/booking/components/BagianWaktu";
import BagianKeranjang from "@/features/booking/components/BagianKeranjang";
import BagianDiskon from "@/features/booking/components/BagianDiskon";

import { useJamOperasional } from "@/features/booking/hooks/useJamOperasional";
import { useStokBooking } from "@/features/booking/hooks/useStokBooking";
import { useBlacklistPenyewa } from "@/features/booking/hooks/useBlacklistPenyewa";
import { useJaminanAksesoris } from "@/features/booking/hooks/useJaminanAksesoris";
import { useMemberPromoData } from "@/features/booking/hooks/useMemberPromoData";
import { useWaktuBooking } from "@/features/booking/hooks/useWaktuBooking";
import { useKeranjangBooking } from "@/features/booking/hooks/useKeranjangBooking";
import { useDiskonBooking } from "@/features/booking/hooks/useDiskonBooking";
import { useSimpanBooking } from "@/features/booking/hooks/useSimpanBooking";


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

  const { buatBooking } = useSimpanBooking({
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
  });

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
