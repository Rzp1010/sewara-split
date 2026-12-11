"use client";

import { useState, useEffect, useCallback, useRef, useMemo, Fragment } from "react";
import { getSetting, getInventory, updateInventory, getTransactions, getTransactionById, updateTransactions, paksaSelesaiTransaksi, tambahLogs, getNamaInvoice, uploadBuktiBayar } from "@/lib/db";
import { createPortal } from "react-dom";
import { api } from "@/lib/api-client";
import {
  formatRupiah,
  formatTanggal,
  hitungDurasi,
  geserWaktuKembaliRencana,
  idBarangItem,
  hitungUsulanPerpanjangan,
  tierDurasiBerikut,
  hitungSubtotal,
  hitungPembayaran,
  kondisiUnit,
  catatanUnit,
  snsDirujukLainnya,
  snsBebasPerPeriode,
} from "@/lib/utils";
import { pisahSN, snsKeluarSekarang } from "@/lib/booking/helpers";
import { useNotify } from "@/components/NotificationProvider";
import { useTransactionsAktif } from "@/hooks/useTransactions";
import { getFITUR } from "@/lib/features";
import { ROLE_OWNER, ROLE_SUPERADMIN } from "@/lib/role";
import DateTimePicker from "@/components/DateTimePicker";
import dynamic from "next/dynamic";
import ModalEditTransaksi from "@/components/booking/ModalEditTransaksi";
import FormBookingBaru from "@/components/booking/FormBookingBaru";
import { Modal } from "@/components/ui/Modal";
import ModalPerpanjang from "@/components/ModalPerpanjang";
import PencarianAdaptif from "@/components/ui/PencarianAdaptif";
import PilihSN from "@/components/PilihSN";

const InvoiceView = dynamic(() => import("@/components/InvoiceView"), {
  ssr: false,
});
const ModalDetailTransaksi = dynamic(
  () => import("@/components/status/ModalDetailTransaksi"),
  { ssr: false },
);
const ModalBayarTransaksi = dynamic(
  () => import("@/components/status/ModalBayarTransaksi"),
  { ssr: false },
);
const ModalKondisiBarang = dynamic(
  () => import("@/components/status/ModalKondisiBarang"),
  { ssr: false },
);
const ModalLengkapiKurang = dynamic(
  () => import("@/components/status/ModalLengkapiKurang"),
  { ssr: false },
);
const ModalEditBayar = dynamic(
  () => import("@/components/status/ModalEditBayar"),
  { ssr: false },
);
const ChatPanelTransaksi = dynamic(
  () => import("@/components/status/ChatPanelTransaksi"),
  { ssr: false },
);

import { STATUS_CONFIG, BTN_PRIMARY, BTN_GHOST, BTN_PORTAL, LABEL_AKSI } from "./constants";
import { fmtYMD, buatLog, formatJam, statusBadge, kurangTrx, aksesorisTrx } from "./utils";
import { useStatusData } from "./hooks/useStatusData";
import { useChatBadge } from "./hooks/useChatBadge";
import { useBoardScroll } from "./hooks/useBoardScroll";
import KartuTrx from "@/components/status/KartuTrx";

export default function StatusPage() {
  const { notify, confirm: konfirm, confirmChoice } = useNotify();
  const [refresh, setRefresh] = useState(0);
  const [bookingBaruOpen, setBookingBaruOpen] = useState(false);
  const { data: cachedTransactions, refetch: refetchTransactions } =
    useTransactionsAktif();
  const [dragId, setDragId] = useState(null);
  const [detailTrx, setDetailTrx] = useState(null);
  const [modalPerpanjang, setModalPerpanjang] = useState(null);
  const [editTrx, setEditTrx] = useState(null);
  const [cetakData, setCetakData] = useState(null);
  const [bayarTrx, setBayarTrx] = useState(null);
  const [bayarJumlah, setBayarJumlah] = useState("");
  const [bayarMetode, setBayarMetode] = useState("Tunai");
  const [bayarCatatan, setBayarCatatan] = useState("");
  const [bayarBukti, setBayarBukti] = useState(null);
  const [rentangKunci, setRentangKunci] = useState("7_hari");
  const [kustomMulai, setKustomMulai] = useState("");
  const [kustomAkhir, setKustomAkhir] = useState("");
  const [cariQ, setCariQ] = useState("");
  const [filterWaktuAmbil, setFilterWaktuAmbil] = useState("semua");
  const [urutkan, setUrutkan] = useState("ambil_terdekat");
  const [sembunyikanRiwayat, setSembunyikanRiwayat] = useState(false);
  const [toolbarPopover, setToolbarPopover] = useState(null);
  const toolbarRef = useRef(null);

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
  const { chatBadge, nolkanBadge } = useChatBadge();
  const { boardMode, boardRef, boardScrollState, scrollBoard } = useBoardScroll(
    {
      refresh,
      cariQ,
      rentangKunci,
      kustomMulai,
      kustomAkhir,
      sembunyikanRiwayat,
    },
  );
  useEffect(() => {
    const tutupPopover = (e) => {
      if (e.key === "Escape") setToolbarPopover(null);
      if (e.type === "pointerdown" && !toolbarRef.current?.contains(e.target)) setToolbarPopover(null);
    };
    document.addEventListener("keydown", tutupPopover);
    document.addEventListener("pointerdown", tutupPopover);
    return () => {
      document.removeEventListener("keydown", tutupPopover);
      document.removeEventListener("pointerdown", tutupPopover);
    };
  }, []);
  const filterSettingsLoaded = useRef(false);
  const filterSettingsKey = "status-filter-settings";

  // Menu kartu pakai <details>: klik di luar harus menutupnya (pointerdown
  // supaya ikut jalan di sentuh).
  useEffect(() => {
    const tutupMenuLuar = (e) => {
      document.querySelectorAll("details[data-menu][open]").forEach((d) => {
        if (!d.contains(e.target)) d.removeAttribute("open");
      });
    };
    document.addEventListener("pointerdown", tutupMenuLuar);
    return () => document.removeEventListener("pointerdown", tutupMenuLuar);
  }, []);

  useEffect(() => {
    try {
      const tersimpan = JSON.parse(
        window.localStorage.getItem(filterSettingsKey) || "null",
      );
      if (tersimpan && typeof tersimpan === "object") {
        if (["hari_ini", "7_hari", "30_hari", "semua", "kustom"].includes(tersimpan.rentangKunci)) setTimeout(() => setRentangKunci(tersimpan.rentangKunci), 0);
        if (typeof tersimpan.kustomMulai === "string") setTimeout(() => setKustomMulai(tersimpan.kustomMulai), 0);
        if (typeof tersimpan.kustomAkhir === "string") setTimeout(() => setKustomAkhir(tersimpan.kustomAkhir), 0);
        if (["semua", "sudah", "belum"].includes(tersimpan.filterWaktuAmbil)) setTimeout(() => setFilterWaktuAmbil(tersimpan.filterWaktuAmbil), 0);
        if (["ambil_terdekat", "ambil_terjauh", "nama_az", "nama_za"].includes(tersimpan.sortKunci)) setTimeout(() => setUrutkan(tersimpan.sortKunci), 0);
        if (typeof tersimpan.sembunyikanRiwayat === "boolean") setTimeout(() => setSembunyikanRiwayat(tersimpan.sembunyikanRiwayat), 0);
        if (typeof tersimpan.cariQ === "string") setTimeout(() => setCariQ(tersimpan.cariQ), 0);
      }
    } catch (error) {
      console.warn("Gagal memuat filter status sewa", error);
    }
    filterSettingsLoaded.current = true;
  }, []);

  useEffect(() => {
    if (!filterSettingsLoaded.current) return;
    window.localStorage.setItem(
      filterSettingsKey,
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

  const [userRole, setUserRole] = useState("");
  const [userId, setUserId] = useState("");
  // Chat internal: thread kartu + angka belum dibaca per transaksi.
  const [chatTrx, setChatTrx] = useState(null);
  const [kondisiModal, setKondisiModal] = useState(null);
  const [lengkapiModal, setLengkapiModal] = useState(null);
  const [snModal, setSnModal] = useState(null);
  const [editBayarIdx, setEditBayarIdx] = useState(null);
  const [submenuOpen, setSubmenuOpen] = useState(false);

  useEffect(() => {
    const updateSubmenuState = () => {
      const main = document.querySelector(".dashboard-main");
      setSubmenuOpen(
        Boolean(main?.classList.contains("dashboard-main-with-submenu")),
      );
    };
    updateSubmenuState();

    const observer = new MutationObserver(updateSubmenuState);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);
  function toggleSembunyikanRiwayat() {
    setSembunyikanRiwayat((val) => !val);
  }

  useEffect(() => {
    const handler = () => setRefresh((r) => r + 1);
    window.addEventListener("settingChanged", handler);
    // dataChanged now handled by useTransactions hook
    return () => {
      window.removeEventListener("settingChanged", handler);
    };
  }, []);

  useEffect(() => {
    let aktif = true;
    (async () => {
      let role = "";
      try {
        const me = await api.auth.me();
        role = me?.user?.role || "";
        if (aktif) setUserId(me?.user?.id || "");
      } catch {}
      if (aktif) setUserRole(role);
    })();
    return () => {
      aktif = false;
    };
  }, []);

  // Chat: angka belum dibaca per transaksi (badge kartu). Fail-soft kalau
  // endpoint belum ada di backend yang sedang dipakai.
  const bukaChat = (t) => setChatTrx(t);
  const onChatRead = nolkanBadge;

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

  // Cermin konstanta backend masaTungguPaksaSelesai (handlers_transactions.go): 30 hari.
  // Ubah keduanya bersamaan bila masa tunggu berubah.
  const MASA_TUNGGU_PAKSA_MS = 30 * 24 * 60 * 60 * 1000;
  // Tombol "Paksa selesai" hanya muncul saat owner/superadmin berhak DAN sudah siap:
  // status Belum Selesai + mengendap >= 30 hari sejak waktu_kembali_aktual.
  const siapPaksaSelesai = (t) =>
    (userRole === ROLE_OWNER || userRole === ROLE_SUPERADMIN) &&
    t.status === "Belum Selesai" &&
    t.waktu_kembali_aktual &&
    Date.now() - new Date(t.waktu_kembali_aktual).getTime() >= MASA_TUNGGU_PAKSA_MS;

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
              count: selesai.length,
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
      selesai,
      sembunyikanRiwayat,
    ],
  );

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
            { label: "Batalkan geser (pakai jadwal awal)", value: "batal" },
          ],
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
    if (
      !(await tambahLogs([
        buatLog(
          "Keluar (Disewa)",
          detailSnOut.join(", "),
          "-",
          trx.waktu_ambil_aktual,
          namaPelayan,
          `${trx.penyewa} • ${trx.no_invoice}`,
        ),
      ]))
    )
      return notify(
        "Status Disewa tersimpan, tapi gagal mencatat log.",
        "error",
      );
    setRefresh((r) => r + 1);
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
        trx.items = dipilih.items;
        trx.biaya = dipilih.biaya;
        trx.durasi_teks = dipilih.dur.durasi_teks;
        trx.waktu_kembali_rencana = dipilih.kembali;
        if (trx.total_akhir != null)
          trx.total_akhir = (trx.biaya || 0) + (trx.denda || 0);
        const namaPelayan = (await getNamaInvoice()) || "-";
        const bentrok = dipilih.bentrok;
        trx.riwayatDilayani = [
          ...(trx.riwayatDilayani || []),
          {
            aksi: "perpanjang",
            nama: namaPelayan,
            tgl: new Date().toISOString(),
            catatan: `${durasiLama} -> ${dipilih.dur.durasi_teks}, biaya ${formatRupiah(dipilih.biaya)}${bentrok ? `\nPERINGATAN: jadwal bentrok ${bentrok}` : ""}`,
          },
        ];
        trx.dilayani_oleh = namaPelayan;
        if (!(await updateTransactions([trx])))
          return notify("Gagal menyimpan perpanjangan. Silakan coba lagi.", "error");
        setModalPerpanjang(null);
        setRefresh((r) => r + 1);
        notify(
          `Sewa diperpanjang sampai ${formatTanggal(trx.waktu_kembali_rencana)}.\n${dipilih.dur.durasi_teks} — ${formatRupiah(dipilih.biaya)}${bentrok ? `\nPERINGATAN bentrok: ${bentrok}` : ""}`,
        );
      },
    });
  }

  async function prosesKembali(trxId) {
    const trx = await getTransactionById(trxId);
    if (!trx) return;
    const aktual = new Date();
    let denda = 0;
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
            { label: "Tanpa Denda", value: "tanpa" },
          ],
        );
        if (pilih === null) return;
        if (pilih === "tanpa") denda = 0;
      }
    }

    // Gerbang pengembalian: normal (semua kembali) atau ada barang kurang.
    const pintu = await confirmChoice(
      `Terima kembali dari ${trx.penyewa}?\nSemua barang sudah kembali?`,
      [
        { label: "Ya, semua", value: "semua" },
        { label: "Ada yang kurang", value: "kurang" },
      ],
    );
    if (!pintu) return;
    const modeKurang = pintu === "kurang";

    // Daftar transaksi penuh (dengan items) untuk cek S/N yang masih dipinjam
    // booking lain — getTransactionById di atas tidak cukup untuk ini.
    const t = await getTransactions();
    const inv = await getInventory();
    const invDiubah = new Set();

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

    // Hanya S/N berstatus "kembali" yang dibebaskan ke stok; "belum"/"hilang"
    // ditahan (tidak dikembalikan ke inventory.sns) agar tak bisa dibooking.
    const kurangSet = new Set(
      hasil
        .filter((e) => !e.aksesoris && e.status !== "kembali")
        .map((e) => `${e.idBarang}|${e.sn}`),
    );
    (trx.items || []).forEach((c) => {
      if (c.ref?.jenis === "satuan") {
        const db = inv.find((i) => i.id == c.idBarang);
        if (db) {
          const rujuk = snsDirujukLainnya(t, trx.id, c.idBarang);
          pisahSN(c.sn).forEach((s) => {
            if (kurangSet.has(`${c.idBarang}|${s}`)) return;
            if (!rujuk.has(s) && !db.sns.includes(s)) db.sns.push(s);
          });
          invDiubah.add(db.id);
        }
      } else {
        (c.assignedSNs || []).forEach((a) => {
          const db = inv.find((i) => i.id == a.idKomp);
          if (db) {
            const rujuk = snsDirujukLainnya(t, trx.id, a.idKomp);
            (a.sns || []).forEach((s) => {
              if (kurangSet.has(`${a.idKomp}|${s}`)) return;
              if (!rujuk.has(s) && !db.sns.includes(s)) db.sns.push(s);
            });
            invDiubah.add(db.id);
          }
        });
      }
    });
    // Kondisi hanya dicatat untuk unit yang kembali.
    hasil
      .filter((e) => !e.aksesoris && e.status === "kembali")
      .forEach((e) => {
        const db = inv.find((i) => i.id == e.idBarang);
        if (!db) return;
        db.kondisi_sn = { ...(db.kondisi_sn || {}) };
        if (e.kondisi === "baik") delete db.kondisi_sn[e.sn];
        else
          db.kondisi_sn[e.sn] = {
            kondisi: e.kondisi,
            catatan: e.catatan?.trim() || null,
          };
        invDiubah.add(db.id);
        logKondisi.push(
          `ubah kondisi: ${e.sn} → ${e.kondisi}${e.catatan?.trim() ? ` (${e.catatan.trim()})` : ""}`,
        );
      });
    const hasilKurang = hasil
      .filter((e) => e.status !== "kembali")
      .map((e) => ({
        aksesoris: !!e.aksesoris,
        idBarang: e.aksesoris ? null : e.idBarang,
        sn: e.aksesoris ? "" : e.sn,
        nama: e.nama,
        status: e.status,
      }));

    trx.waktu_kembali_aktual = aktual.toISOString();
    trx.denda = denda;
    trx.total_akhir = (trx.biaya || 0) + denda;
    const adaKurang = hasilKurang.length > 0;
    const statusBaru =
      adaKurang ||
      (getFITUR().boardBelumSelesai && hitungPembayaran(trx).status !== "Lunas")
        ? "Belum Selesai"
        : "Selesai";
    trx.status = statusBaru;
    trx.riwayatDilayani = [
      ...(trx.riwayatDilayani || []),
      adaKurang
        ? {
            aksi: "terima_kurang",
            nama: namaPelayan,
            tgl: new Date().toISOString(),
            kurang: hasilKurang,
          }
        : { aksi: "terima", nama: namaPelayan, tgl: new Date().toISOString() },
    ];
    trx.dilayani_oleh = namaPelayan;
    if (!(await updateTransactions([trx])))
      return notify("Gagal menyimpan status. Silakan coba lagi.", "error");
    if (!(await updateInventory(inv.filter((i) => invDiubah.has(i.id)))))
      return notify(
        "Status tersimpan, tapi gagal mengembalikan stok. Cek inventaris!",
        "error",
      );

    if (
      !(await tambahLogs([
        buatLog(
          adaKurang
            ? "Masuk (Barang Kurang)"
            : statusBaru === "Selesai"
              ? "Masuk (Selesai)"
              : "Masuk (Belum Selesai)",
          "-",
          `Denda: ${formatRupiah(denda)}`,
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
      ]))
    )
      return notify("Barang diterima, tapi gagal mencatat log.", "error");
    setRefresh((r) => r + 1);
    notify(
      adaKurang
        ? `Barang diterima sebagian.\n${hasilKurang.length} barang belum kembali — ditandai "Kurang" di board.`
        : `Barang sudah diterima.\nTotal: ${formatRupiah(trx.total_akhir)}`,
    );
    if (!adaKurang && hitungPembayaran(trx).status !== "Lunas") bukaBayar(trx);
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

    const inv = await getInventory();
    const t = await getTransactions();
    const invDiubah = new Set();
    balik
      .filter((e) => !e.aksesoris && e.idBarang != null)
      .forEach((e) => {
        const db = inv.find((i) => i.id == e.idBarang);
        if (!db) return;
        const rujuk = snsDirujukLainnya(t, trx.id, e.idBarang);
        if (!rujuk.has(e.sn) && !db.sns.includes(e.sn)) db.sns.push(e.sn);
        invDiubah.add(db.id);
      });

    const namaPelayan = (await getNamaInvoice()) || "-";
    trx.riwayatDilayani = [
      ...(trx.riwayatDilayani || []),
      {
        aksi: "lengkapi",
        nama: namaPelayan,
        tgl: new Date().toISOString(),
        kembali: balik.map((e) => ({
          aksesoris: !!e.aksesoris,
          idBarang: e.aksesoris ? null : e.idBarang,
          sn: e.aksesoris ? "" : e.sn,
          nama: e.nama,
        })),
      },
    ];
    const sisa = kurangTrx(trx);
    if (!sisa.length && hitungPembayaran(trx).status === "Lunas")
      trx.status = "Selesai";
    if (!(await updateTransactions([trx])))
      return notify("Gagal menyimpan. Silakan coba lagi.", "error");
    if (!(await updateInventory(inv.filter((i) => invDiubah.has(i.id)))))
      return notify(
        "Tersimpan, tapi gagal memperbarui stok. Cek inventaris!",
        "error",
      );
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
    setBayarTrx(null);
    setBayarJumlah("");
    setBayarCatatan("");
    setBayarBukti(null);
    setRefresh((r) => r + 1);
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
  }, []);

  const bukaDetail = useCallback(async (t) => {
    const lengkap = await getTransactionById(t.id);
    setDetailTrx(lengkap || t);
    setEditBayarIdx(null);
  }, []);

  const bukaEdit = useCallback(async (t) => {
    const lengkap = await getTransactionById(t.id);
    setEditTrx(lengkap || t);
  }, []);

  const bukaInvoice = useCallback(async (t) => {
    const lengkap = await getTransactionById(t.id);
    if (lengkap) setCetakData(lengkap);
  }, []);

  // Handler stabil untuk <KartuTrx> (memo): delegasi lewat ref supaya
  // identitas fungsi tidak berubah tiap render (memo tetap efektif).
  const aksiRef = useRef({});
  useEffect(() => {
    aksiRef.current = {
      prosesAmbil,
      prosesKembali,
      prosesPerpanjang,
      prosesPaksaSelesai,
      bukaChat,
    };
  });
  const onAmbil = useCallback((id) => aksiRef.current.prosesAmbil(id), []);
  const onKembali = useCallback((id) => aksiRef.current.prosesKembali(id), []);
  const onPerpanjang = useCallback(
    (id) => aksiRef.current.prosesPerpanjang(id),
    [],
  );
  const onChat = useCallback((t) => aksiRef.current.bukaChat(t), []);
  const onPaksaSelesai = useCallback(
    (t) => aksiRef.current.prosesPaksaSelesai(t),
    [],
  );

  const bukaEditBayar = (bi) => {
    setEditBayarIdx(bi);
  };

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
    if (!(await updateTransactions([trx])))
      return notify("Gagal menyimpan pembayaran. Silakan coba lagi.", "error");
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
    )
      return notify("Pembayaran tersimpan, tapi gagal mencatat log.", "error");
    setRefresh((r) => r + 1);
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
    await sinkronSetelahUbahBayar(
      trx,
      "Pembayaran diubah",
      `${formatRupiah(jumlah)} via ${form.metode}`,
    );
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
    await sinkronSetelahUbahBayar(
      trx,
      "Pembayaran dihapus",
      `${formatRupiah(b.jumlah)} via ${b.metode}`,
    );
    notify("Pembayaran dihapus.");
  }

  const handleDragStart = useCallback((e, id) => {
    setDragId(id);
    e.dataTransfer.setData("text/plain", id);
    e.currentTarget.style.opacity = "0.5";
  }, []);

  const handleDragEnd = useCallback((e) => {
    e.currentTarget.style.opacity = "";
    setDragId(null);
  }, []);

  function handleDragOver(e) {
    e.preventDefault();
    e.currentTarget.style.boxShadow = "0 0 0 3px rgba(113, 129, 224, 0.3)";
  }

  function handleDragLeave(e) {
    e.currentTarget.style.boxShadow = "";
  }

  async function handleDrop(e, targetStatus) {
    e.preventDefault();
    e.currentTarget.style.boxShadow = "";
    const id = parseInt(e.dataTransfer.getData("text/plain"));
    if (!id) return;

    const trx = await getTransactionById(id);
    if (!trx) return;

    const realStatus = trx.status;

    if (targetStatus === "Mendekati" || targetStatus === "Telat") {
      return notify(
        "Gunakan tombol aksi atau drag ke kolom Disewa/Belum Selesai/Selesai.",
        "info",
      );
    }

    if (realStatus === targetStatus) return;

    if (realStatus === "Booking" && targetStatus === "Disewa")
      return prosesAmbil(id);
    if (
      realStatus === "Disewa" &&
      (targetStatus === "Selesai" || targetStatus === "Belum Selesai")
    )
      return prosesKembali(id);
    if (realStatus === "Booking" && targetStatus === "Selesai")
      return notify("Tidak bisa langsung Selesai. Serahkan dulu.", "error");
    if (realStatus === "Booking" && targetStatus === "Belum Selesai")
      return notify(
        "Tidak bisa langsung Belum Selesai. Serahkan dulu.",
        "error",
      );
    if (realStatus === "Disewa" && targetStatus === "Booking")
      return notify("Tidak bisa kembali ke Booking.", "error");
    if (realStatus === "Belum Selesai")
      return notify("Transaksi belum lunas. Terima pembayaran dulu.", "error");
    if (realStatus === "Selesai")
      return notify("Transaksi sudah selesai.", "error");
  }

  return (
    <>
      <div className="ui-v2 min-h-full bg-[var(--bg-body)]">
        {modalPerpanjang && <ModalPerpanjang data={modalPerpanjang} onClose={() => setModalPerpanjang(null)} onConfirm={(opsi) => modalPerpanjang.terapkan(opsi)} />}
        <Modal isOpen={bookingBaruOpen} onClose={() => setBookingBaruOpen(false)} title="Booking baru" size="3xl" closeOnOverlay={false} maxHeight="min(760px, 90dvh)" className="booking-create-modal" contentClassName="px-0 py-0">
          <FormBookingBaru mode="modal" daftarAktif={trx} notify={notify} confirmChoice={confirmChoice} onSukses={() => { setBookingBaruOpen(false); setRefresh((r) => r + 1); }} onTutup={() => setBookingBaruOpen(false)} />
        </Modal>
        <div className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold">Status Sewa</h2>
            <div ref={toolbarRef} className="relative ml-auto">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <div className="flex items-center gap-1">
                {[
                  { id: "filter", label: "Filter", aktif: rentangKunci !== "7_hari" || filterWaktuAmbil !== "semua" || sembunyikanRiwayat, path: <path d="M4 6h16M7 12h10M10 18h4"/> },
                  { id: "sort", label: "Urutkan", aktif: urutkan !== "ambil_terdekat", path: <path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/> },
                ].map((item) => (
                  <button key={item.id} type="button" aria-label={item.label} aria-expanded={toolbarPopover === item.id} onClick={() => setToolbarPopover(toolbarPopover === item.id ? null : item.id)} className={`ui-status-tool${item.aktif || toolbarPopover === item.id ? " ui-status-tool--on" : ""}`}>
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{item.path}</svg>
                    {item.id === "filter" && item.aktif && <span className="ui-status-tool__dot" aria-hidden="true"/>}
                  </button>
                ))}
              </div>
              <PencarianAdaptif value={cariQ} onChange={setCariQ} placeholder="Cari penyewa, invoice, atau alat" />
              <button type="button" onClick={() => setBookingBaruOpen(true)} className={`${BTN_PRIMARY} max-sm:w-full`}>Booking</button>
            </div>
            {toolbarPopover && <div className="absolute right-0 top-10 z-[60] w-[min(22rem,calc(100vw-2rem))] max-h-[70vh] overflow-y-auto rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 shadow-xl">
              {toolbarPopover === "filter" && <div className="space-y-4">
                <section className="flex flex-col gap-1">
                  <p className="mb-1 text-xs font-semibold text-[var(--text-secondary)]">Rentang waktu</p>
                  {[{k:"hari_ini",label:"Hari ini"},{k:"3_hari",label:"3 Hari"},{k:"7_hari",label:"7 Hari"},{k:"30_hari",label:"30 Hari"},{k:"kustom",label:"Kustom"},{k:"semua",label:"Semua"}].map((o)=><Fragment key={o.k}><button type="button" aria-pressed={rentangKunci===o.k} onClick={()=>setRentangKunci(o.k)} className={`ui-status-chip ${rentangKunci===o.k?"ui-status-chip--on":""}`}><span>{o.label}</span>{rentangKunci===o.k&&<span aria-hidden="true">✓</span>}</button>{o.k==="kustom"&&rentangKunci==="kustom"&&<div className="mt-2 flex flex-wrap items-center gap-2"><div className="w-[150px] max-w-full"><DateTimePicker value={kustomMulai ? new Date(`${kustomMulai}T00:00:00`) : null} onChange={(d)=>setKustomMulai(fmtYMD(d))} showTime={false} placeholder="dd/mm/yyyy"/></div><span className="text-xs text-[var(--text-secondary)]">s.d.</span><div className="w-[150px] max-w-full"><DateTimePicker value={kustomAkhir ? new Date(`${kustomAkhir}T00:00:00`) : null} onChange={(d)=>setKustomAkhir(fmtYMD(d))} showTime={false} placeholder="dd/mm/yyyy"/></div></div>}</Fragment>)}
                </section>
                <section className="flex flex-col gap-1 border-t border-[var(--border-color)] pt-3">
                  <p className="mb-1 text-xs font-semibold text-[var(--text-secondary)]">Waktu ambil</p>
                  {[{v:"semua",label:"Semua waktu ambil"},{v:"belum",label:"Belum waktunya ambil"},{v:"sudah",label:"Sudah lewat waktu ambil"}].map((o)=><label key={o.v} className={`ui-status-chip ${filterWaktuAmbil===o.v?"ui-status-chip--on":""}`}><span className="flex min-w-0 items-center gap-2"><input className="sr-only" type="radio" name="waktu-ambil" checked={filterWaktuAmbil===o.v} onChange={()=>setFilterWaktuAmbil(o.v)}/>{o.label}</span>{filterWaktuAmbil===o.v&&<span aria-hidden="true">✓</span>}</label>)}
                </section>
                <section className="flex flex-col gap-1 border-t border-[var(--border-color)] pt-3">
                  <p className="mb-1 text-xs font-semibold text-[var(--text-secondary)]">Status selesai</p>
                  <label className={`ui-status-chip ${sembunyikanRiwayat?"ui-status-chip--on":""}`}><span className="flex min-w-0 items-center gap-2"><input className="sr-only" type="checkbox" checked={sembunyikanRiwayat} onChange={toggleSembunyikanRiwayat}/>Sembunyikan status selesai</span>{sembunyikanRiwayat&&<span aria-hidden="true">✓</span>}</label>
                </section>
              </div>}
              {toolbarPopover === "sort" && <div className="flex flex-col gap-1">{[{v:"ambil_terdekat",l:"Ambil terdekat"},{v:"ambil_terjauh",l:"Ambil terjauh"},{v:"nama_az",l:"Nama A-Z"},{v:"nama_za",l:"Nama Z-A"}].map(o=><button key={o.v} type="button" onClick={()=>setUrutkan(o.v)} className={`ui-status-chip ${urutkan===o.v?"ui-status-chip--on":""}`}>{o.l}</button>)}</div>}
              </div>}
            </div>
          </div>
        </div>

        <div className="ui-status-kanban-shell">
          <div
            ref={boardRef}
            className={`ui-status-kanban-board ${boardMode === "scroll" ? "ui-status-kanban-board--scroll" : "ui-status-kanban-board--stack"}`}
          >
            <div
              className={`ui-status-kanban-track ${boardMode === "scroll" ? "ui-status-kanban-track--scroll" : "ui-status-kanban-track--stack"}`}
            >
              {columns.map((col) => (
                <div
                  key={col.status}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, col.status)}
                  className={`ui-status-kanban-col ${boardMode === "scroll" ? "ui-status-kanban-col--scroll" : "ui-status-kanban-col--stack"}`}
                >
                  <div
                    onClick={(e) => {
                      e.preventDefault();
                    }}
                    className="ui-status-kanban-col__head text-[13px] font-bold"
                    onMouseDown={(e) => e.preventDefault()}
                    style={{ background: col.headerBg }}
                  >
                    {col.label}
                    <span className="ui-status-kanban-col__count">
                      {col.count}
                    </span>
                  </div>
                  <div className="flex flex-col gap-3">
                    {(() => {
                      const sumber =
                        col.status === "Selesai"
                          ? kolomSumber.Selesai
                          : col.status === "Belum Selesai"
                            ? kolomSumber["Belum Selesai"]
                            : kolomSumber.aktif;
                      const daftar = sumber.filter(
                        col.filter || ((t) => t.status === col.status),
                      );
                      if (daftar.length === 0)
                        return (
                          <p className="ui-status-kanban-col__empty text-center text-xs text-[var(--text-secondary)]">
                            Tidak ada transaksi
                          </p>
                        );
                      return daftar.map((t) => (
                        <KartuTrx
                          key={t.id}
                          t={t}
                          aksen={col.headerBg}
                          kolom={col.status}
                          chatBelumDibaca={chatBadge.perTrx?.[t.id] || 0}
                          onAmbil={onAmbil}
                          onKembali={onKembali}
                          onBayar={bukaBayar}
                          onPerpanjang={onPerpanjang}
                          onDetail={bukaDetail}
                          onEdit={bukaEdit}
                          onInvoice={bukaInvoice}
                          onChat={onChat}
                          onPaksaSelesai={onPaksaSelesai}
                          paksaSiap={siapPaksaSelesai(t)}
                          onLengkapi={prosesLengkapi}
                          onDragStart={handleDragStart}
                          onDragEnd={handleDragEnd}
                        />
                      ));
                    })()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {typeof document !== "undefined" &&
        boardMode === "scroll" &&
        typeof window !== "undefined" &&
        window.innerWidth > 1024 &&
        createPortal(
          <>
            <button
              type="button"
              onClick={() => scrollBoard(-360)}
              aria-label="Geser kanban ke kiri"
              title="Geser kanban ke kiri"
              disabled={boardScrollState.left}
              className={`${BTN_GHOST} ui-status-nav ui-status-nav--left${submenuOpen ? " ui-status-nav--left--shift" : ""}`}
            >
              <span aria-hidden="true">‹</span>
            </button>
            <button
              type="button"
              onClick={() => scrollBoard(360)}
              className={`${BTN_GHOST} ui-status-nav ui-status-nav--right`}
              aria-label="Geser kanban ke kanan"
              title="Geser kanban ke kanan"
              disabled={boardScrollState.right}
            >
              <span aria-hidden="true">›</span>
            </button>
          </>,
          document.body,
        )}

      {typeof document !== "undefined" && detailTrx && (
        <ModalDetailTransaksi
          trx={detailTrx}
          onClose={() => {
            setDetailTrx(null);
            setEditBayarIdx(null);
          }}
          userRole={userRole}
          onEditBayar={bukaEditBayar}
          onHapusBayar={hapusBayar}
        />
      )}

      {typeof document !== "undefined" && bayarTrx && (
        <ModalBayarTransaksi
          trx={bayarTrx}
          onClose={() => setBayarTrx(null)}
          jumlah={bayarJumlah}
          setJumlah={setBayarJumlah}
          metode={bayarMetode}
          setMetode={setBayarMetode}
          catatan={bayarCatatan}
          setCatatan={setBayarCatatan}
          bukti={bayarBukti}
          setBukti={setBayarBukti}
          onSimpan={catatBayar}
        />
      )}


      {snModal && (
        <PilihSN
          subjudul="Pilih unit yang diserahkan ke penyewa."
          labelUtama="Serahkan"
          entries={snModal.entries}
          onBatal={() => {
            snModal.resolve(null);
            setSnModal(null);
          }}
          onSimpan={(entries) => {
            snModal.resolve(entries);
            setSnModal(null);
          }}
        />
      )}

      {typeof document !== "undefined" && kondisiModal && (
        <ModalKondisiBarang
          modal={kondisiModal}
          setModal={setKondisiModal}
          onSubmit={submitKondisiModal}
          userRole={userRole}
        />
      )}

      {typeof document !== "undefined" && lengkapiModal && (
        <ModalLengkapiKurang
          modal={lengkapiModal}
          setModal={setLengkapiModal}
          onSubmit={() => {
            lengkapiModal.resolve(lengkapiModal.entries);
            setLengkapiModal(null);
          }}
        />
      )}

      {typeof document !== "undefined" && chatTrx && (
        <ChatPanelTransaksi
          key={chatTrx.id}
          trx={chatTrx}
          onClose={() => setChatTrx(null)}
          onRead={onChatRead}
          belumDibaca={chatBadge.perTrx?.[chatTrx.id] || 0}
          userId={userId}
        />
      )}

      {typeof document !== "undefined" &&
        editBayarIdx !== null &&
        detailTrx?.pembayaran?.riwayatBayar?.[editBayarIdx] && (
          <ModalEditBayar
            key={editBayarIdx}
            trx={detailTrx}
            entri={detailTrx.pembayaran.riwayatBayar[editBayarIdx]}
            onClose={() => setEditBayarIdx(null)}
            onSimpan={simpanEditBayar}
          />
        )}
    {editTrx && (
        <ModalEditTransaksi
          key={editTrx.id}
          trx={editTrx}
          trxAwal={trx}
          loading={loadingAktif}
          setLoading={(v) => setLoadingAktif(Boolean(v))}
          onClose={() => setEditTrx(null)}
          onSaved={() => setRefresh((r) => r + 1)}
        />
      )}
      {cetakData && (
        <InvoiceView data={cetakData} onClose={() => setCetakData(null)} />
      )}
    </>
  );
}