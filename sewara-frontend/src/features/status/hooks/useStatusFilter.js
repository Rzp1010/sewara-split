"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSetting } from "@/lib/settings";
import { getFITUR } from "@/lib/features";
import { STATUS_CONFIG } from "@/features/status/lib/constants";
import { useStatusData } from "@/features/status/hooks/useStatusData";

const FILTER_KEY = "status-filter-settings";

// State filter + turunan board Status Sewa (data, filter, urutan, kolom).
export function useStatusFilter({
  refresh,
  cachedTransactions,
  refetchTransactions,
}) {
  const [rentangKunci, setRentangKunci] = useState("7_hari");
  const [kustomMulai, setKustomMulai] = useState("");
  const [kustomAkhir, setKustomAkhir] = useState("");
  const [cariQ, setCariQ] = useState("");
  const [filterWaktuAmbil, setFilterWaktuAmbil] = useState("semua");
  const [urutkan, setUrutkan] = useState("ambil_terdekat");
  const [sembunyikanRiwayat, setSembunyikanRiwayat] = useState(false);

  const {
    trx,
    selesai,
    belumSelesai,
    loadingAktif,
    setLoadingAktif,
    rentang: rentangKanban,
  } = useStatusData({
    refresh,
    rentangKunci,
    kustomMulai,
    kustomAkhir,
    cachedTransactions,
    refetchTransactions,
  });

  const filterSettingsLoaded = useRef(false);

  useEffect(() => {
    let tersimpan = null;
    try {
      tersimpan = JSON.parse(window.localStorage.getItem(FILTER_KEY) || "null");
    } catch (error) {
      console.warn("Gagal memuat filter status sewa", error);
    }
    // Terapkan hidrasi + tandai loaded dalam satu tick yang sama supaya efek
    // simpan di bawah tidak menulis default sebelum nilai tersimpan dipulihkan.
    const timer = setTimeout(() => {
      if (tersimpan && typeof tersimpan === "object") {
        if (["hari_ini", "3_hari", "7_hari", "30_hari", "semua", "kustom"].includes(tersimpan.rentangKunci)) setRentangKunci(tersimpan.rentangKunci);
        if (typeof tersimpan.kustomMulai === "string") setKustomMulai(tersimpan.kustomMulai);
        if (typeof tersimpan.kustomAkhir === "string") setKustomAkhir(tersimpan.kustomAkhir);
        if (["semua", "sudah", "belum"].includes(tersimpan.filterWaktuAmbil)) setFilterWaktuAmbil(tersimpan.filterWaktuAmbil);
        if (["ambil_terdekat", "ambil_terjauh", "nama_az", "nama_za"].includes(tersimpan.sortKunci)) setUrutkan(tersimpan.sortKunci);
        if (typeof tersimpan.sembunyikanRiwayat === "boolean") setSembunyikanRiwayat(tersimpan.sembunyikanRiwayat);
        if (typeof tersimpan.cariQ === "string") setCariQ(tersimpan.cariQ);
      }
      filterSettingsLoaded.current = true;
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!filterSettingsLoaded.current) return;
    window.localStorage.setItem(
      FILTER_KEY,
      JSON.stringify({
        rentangKunci,
        kustomMulai,
        kustomAkhir,
        filterWaktuAmbil,
        sortKunci: urutkan,
        sembunyikanRiwayat,
        cariQ,
      }),
    );
  }, [
    rentangKunci,
    kustomMulai,
    kustomAkhir,
    filterWaktuAmbil,
    urutkan,
    sembunyikanRiwayat,
    cariQ,
  ]);

  function toggleSembunyikanRiwayat() {
    setSembunyikanRiwayat((val) => !val);
  }

  const batasJam = parseInt(getSetting("notif_jam", "2"));
  // now ikut siklus data (trx) — klasifikasi mendekati/telat segar tiap muatAktif.
  const now = useMemo(
    () => new Date(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trx],
  );

  const queryKanban = cariQ.trim().toLowerCase();
  const cocokDenganRentang = (t) => {
    if (!rentangKanban) return true;
    if (!t.waktu_ambil_rencana) return false;
    const waktuAmbil = new Date(t.waktu_ambil_rencana).getTime();
    // Kartu aktif yang waktu ambilnya sudah terlewat (masih berjalan/terlambat)
    // selalu tampil, tidak boleh disembunyikan filter periode.
    if (
      (t.status === "Booking" || t.status === "Disewa") &&
      !Number.isNaN(waktuAmbil) &&
      waktuAmbil <= now.getTime()
    )
      return true;
    const mulai = rentangKanban.mulai?.getTime();
    const akhir = rentangKanban.akhir?.getTime();
    return (!mulai || waktuAmbil >= mulai) && (!akhir || waktuAmbil <= akhir);
  };
  const cocokDenganCari = (t) => {
    if (!queryKanban) return true;
    const fields = [t.penyewa, t.no_invoice, t.hp_penyewa, t.alamat_penyewa];
    const namaItems = (t.items || []).flatMap((item) => [item?.nama, item?.ref?.nama]);
    return [...fields, ...namaItems].some((nilai) =>
      String(nilai || "").toLowerCase().includes(queryKanban),
    );
  };

  const isMendekati = useCallback(
    (t) =>
      t.status === "Disewa" &&
      t.waktu_kembali_rencana &&
      new Date(t.waktu_kembali_rencana) - now > 0 &&
      new Date(t.waktu_kembali_rencana) - now <= batasJam * 3600000,
    [now, batasJam],
  );
  const isTelat = useCallback(
    (t) =>
      t.status === "Disewa" &&
      t.waktu_kembali_rencana &&
      new Date(t.waktu_kembali_rencana) < now,
    [now],
  );

  const trxAktifFilter = useMemo(
    () =>
      trx.filter((t) => {
        if (t.status !== "Booking" && t.status !== "Disewa") return false;
        if (!cocokDenganRentang(t) || !cocokDenganCari(t)) return false;
        if (filterWaktuAmbil === "semua") return true;
        const waktuAmbil = t.waktu_ambil_rencana
          ? new Date(t.waktu_ambil_rencana).getTime()
          : null;
        if (waktuAmbil == null || Number.isNaN(waktuAmbil))
          return filterWaktuAmbil === "belum";
        const sudahWaktunya = waktuAmbil <= now.getTime();
        return filterWaktuAmbil === "sudah" ? sudahWaktunya : !sudahWaktunya;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trx, queryKanban, rentangKanban, filterWaktuAmbil, now],
  );

  const selesaiFilter = useMemo(
    () => selesai.filter(cocokDenganCari),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selesai, queryKanban],
  );
  const belumSelesaiFilter = useMemo(
    () => belumSelesai.filter(cocokDenganCari),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [belumSelesai, queryKanban],
  );

  const trxAktifTerurut = useMemo(
    () =>
      [...trxAktifFilter].sort((a, b) => {
        if (queryKanban) {
          const namaA = String(a.penyewa || "")
            .trim()
            .toLowerCase();
          const namaB = String(b.penyewa || "")
            .trim()
            .toLowerCase();
          const mulaiA = namaA.startsWith(queryKanban) ? 0 : 1;
          const mulaiB = namaB.startsWith(queryKanban) ? 0 : 1;
          if (mulaiA !== mulaiB) return mulaiA - mulaiB;
        }
        if (urutkan === "nama_az" || urutkan === "nama_za") {
          const hasil = String(a.penyewa || "").localeCompare(
            String(b.penyewa || ""),
            "id",
            { sensitivity: "base" },
          );
          return urutkan === "nama_az" ? hasil : -hasil;
        }
        const waktuA = a.waktu_ambil_rencana
          ? new Date(a.waktu_ambil_rencana).getTime()
          : Number.MAX_SAFE_INTEGER;
        const waktuB = b.waktu_ambil_rencana
          ? new Date(b.waktu_ambil_rencana).getTime()
          : Number.MAX_SAFE_INTEGER;
        return urutkan === "ambil_terjauh" ? waktuB - waktuA : waktuA - waktuB;
      }),
    [trxAktifFilter, queryKanban, urutkan],
  );

  const boardBaru = getFITUR().boardBelumSelesai;

  const kolomSumber = useMemo(
    () => ({
      Selesai: selesaiFilter,
      "Belum Selesai": belumSelesaiFilter,
      aktif: trxAktifTerurut,
    }),
    [selesaiFilter, belumSelesaiFilter, trxAktifTerurut],
  );

  const columns = useMemo(
    () => [
      {
        status: "Booking",
        label: "Booking",
        ...STATUS_CONFIG.Booking,
        count: trxAktifFilter.filter((t) => t.status === "Booking").length,
      },
      {
        status: "Disewa",
        label: "Disewa",
        ...STATUS_CONFIG.Disewa,
        count: trxAktifFilter.filter(
          (t) => t.status === "Disewa" && !isMendekati(t) && !isTelat(t),
        ).length,
        filter: (t) => t.status === "Disewa" && !isMendekati(t) && !isTelat(t),
      },
      {
        status: "Mendekati",
        label: "Mendekati",
        ...STATUS_CONFIG.Mendekati,
        count: trxAktifFilter.filter(isMendekati).length,
        filter: isMendekati,
      },
      {
        status: "Telat",
        label: "Telat",
        ...STATUS_CONFIG.Telat,
        count: trxAktifFilter.filter(isTelat).length,
        filter: isTelat,
      },
      ...(boardBaru
        ? [
            {
              status: "Belum Selesai",
              label: "Belum Selesai",
              ...STATUS_CONFIG["Belum Selesai"],
              count: belumSelesaiFilter.length,
              filter: (t) => t.status === "Belum Selesai",
            },
          ]
        : []),
      ...(sembunyikanRiwayat
        ? []
        : [
            {
              status: "Selesai",
              label: "Selesai",
              ...STATUS_CONFIG.Selesai,
              count: selesaiFilter.length,
              filter: (t) => t.status === "Selesai",
            },
          ]),
    ],
    [
      trxAktifFilter,
      isMendekati,
      isTelat,
      boardBaru,
      belumSelesaiFilter,
      selesaiFilter,
      sembunyikanRiwayat,
    ],
  );

  return {
    rentangKunci,
    setRentangKunci,
    kustomMulai,
    setKustomMulai,
    kustomAkhir,
    setKustomAkhir,
    cariQ,
    setCariQ,
    filterWaktuAmbil,
    setFilterWaktuAmbil,
    urutkan,
    setUrutkan,
    sembunyikanRiwayat,
    toggleSembunyikanRiwayat,
    trx,
    loadingAktif,
    setLoadingAktif,
    kolomSumber,
    columns,
  };
}