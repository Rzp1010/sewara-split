"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { getInventory, getInventoryByIds, updateInventory, getTransactionsAktif, getTransactionsCari, getTransactionById, updateTransactions, tambahLogs, getNamaInvoice } from "@/lib/db";
import { useDebounce } from "use-debounce";
import dynamic from "next/dynamic";

import {
  formatTanggal,
  hitungPembayaran,
} from "@/lib/utils";
import { useNotify } from "@/components/NotificationProvider";
const InvoiceView = dynamic(() => import("@/components/InvoiceView"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center p-8">
      <div className="animate-spin"></div>
      <span className="text-[var(--text-secondary)]">Memuat invoice...</span>
    </div>
  ),
});
import LoadingOverlay from "@/components/LoadingOverlay";
import BatalBookingModal from "@/components/BatalBookingModal";
import FormBookingBaru from "@/components/booking/FormBookingBaru";
import ModalEditTransaksi from "@/components/booking/ModalEditTransaksi";

import { bangunIndeks, snsRujukLainIdx } from "@/lib/booking/helpers";

const kelasStatusBooking = {
  Booking: "ui-booking-badge--warning",
  Disewa: "ui-booking-badge--info",
  Mendekati: "ui-booking-badge--warning",
  Telat: "ui-booking-badge--danger",
  "Belum Selesai": "ui-booking-badge--danger",
  Selesai: "ui-booking-badge--success",
};

const kelasPembayaranBooking = {
  Lunas: "ui-booking-badge--success",
  DP: "ui-booking-badge--info",
  "Belum Bayar": "ui-booking-badge--danger",
};

export default function BookingPage() {
  const { notify, confirm, confirmChoice } = useNotify();
  const [inv, setInv] = useState([]);
  const [trx, setTrx] = useState([]);
  const [editModal, setEditModal] = useState(null);
  const [batalModal, setBatalModal] = useState(null); // transaksi yang akan dibatalkan
  const [cetakData, setCetakData] = useState(null);
  const [cariJadwal, setCariJadwal] = useState("");
  const [debouncedSearch] = useDebounce(cariJadwal, 300);
  const [hasilCariJadwal, setHasilCariJadwal] = useState([]);

  // Pencarian jadwal aktif (sidebar) — hasil dari backend, di-debounce 300ms.
  useEffect(() => {
    let aktif = true;
    const q = debouncedSearch.trim();
    if (!q) {
      queueMicrotask(() => {
        if (aktif) setHasilCariJadwal([]);
      });
      return () => {
        aktif = false;
      };
    }
    (async () => {
      try {
        const hasil = await getTransactionsCari(q, false);
        if (aktif) setHasilCariJadwal(hasil || []);
      } catch (err) {
        console.error("[Booking] Search error:", err);
        if (aktif) setHasilCariJadwal([]);
      }
    })();
    return () => {
      aktif = false;
    };
  }, [debouncedSearch]);
  const [loading, setLoading] = useState("");
  // true selama simpan booking: muat() dan listener dataChanged menahan diri,
  // jadi satu indikator loading menutup simpan + muat ulang data.
  const sedangSimpan = useRef(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const muat = useCallback(async () => {
    // Saat booking/faktur sedang disimpan, indikator milik pemanggil yang dipakai
    // supaya tidak muncul "Memuat data..." kedua setelah "Menyimpan booking...".
    if (!sedangSimpan.current) setLoading("Memuat data...");
    setIsIndexing(true);
    setLoadError(false);
    try {
      const [inventoryData, transactionData] = await Promise.all([
        getInventory(),
        getTransactionsAktif(),
      ]);
      setInv(inventoryData || []);
      setTrx(transactionData || []);
    } catch (err) {
      console.error("[Booking] Load error:", err);
      setLoadError(true);
      notify("Gagal memuat data booking", "error");
    } finally {
      setIsIndexing(false);
      if (!sedangSimpan.current) setLoading("");
    }
  }, [notify]);

  useEffect(() => {
    (async () => {
      await muat();
    })();
  }, [muat, refresh]);

  // Muat ulang saat data berubah dari halaman lain (booking disimpan/diubah/dibatalkan).
  useEffect(() => {
    const handler = () => {
      if (!sedangSimpan.current) setRefresh((r) => r + 1);
    };
    window.addEventListener("dataChanged", handler);
    return () => window.removeEventListener("dataChanged", handler);
  }, []);


  const refKolomKiri = useRef(null);
  const [tinggiJadwal, setTinggiJadwal] = useState(null);

  useEffect(() => {
    const hitung = () => {
      // Di layar kecil (<900px) kolom jadwal turun ke bawah — biarkan tinggi alami (tidak dikunci)
      if (window.innerWidth < 900) {
        setTinggiJadwal(null);
        return;
      }
      // scrollHeight = tinggi isi natural kolom form (bukan tinggi baris grid yang ikut stretch)
      if (refKolomKiri.current)
        setTinggiJadwal(refKolomKiri.current.scrollHeight);
    };
    hitung();
    window.addEventListener("resize", hitung);
    const h = () => setTimeout(hitung, 0);
    window.addEventListener("dataChanged", h);
    window.addEventListener("settingChanged", h);
    return () => {
      window.removeEventListener("resize", hitung);
      window.removeEventListener("dataChanged", h);
      window.removeEventListener("settingChanged", h);
    };
  }, []);


  // Daftar jadwal aktif sidebar — filter+sort per render mahal saat trx besar.
  const jadwalAktif = useMemo(() => {
    const daftarAktif = trx
      .filter(
        (t) =>
          t.status !== "Selesai" &&
          t.status !== "Dibatalkan" &&
          t.status !== "Belum Selesai",
      )
      .sort((a, b) =>
        (a.penyewa || "")
          .toLowerCase()
          .localeCompare((b.penyewa || "").toLowerCase()),
      );
    const isCari = cariJadwal.trim().length > 0;
    const query = cariJadwal.trim().toLowerCase();
    const tampil = isCari
      ? hasilCariJadwal
          .filter(
            (t) =>
              t.status !== "Selesai" &&
              t.status !== "Dibatalkan" &&
              t.status !== "Belum Selesai",
          )
          .sort((a, b) => {
            const aName = (a.penyewa || "").toLowerCase();
            const bName = (b.penyewa || "").toLowerCase();
            const aStarts = aName.startsWith(query);
            const bStarts = bName.startsWith(query);
            if (aStarts && !bStarts) return -1;
            if (!aStarts && bStarts) return 1;
            return aName.localeCompare(bName);
          })
          .slice(0, 50)
      : daftarAktif.slice(0, 50);
    const total = isCari ? tampil.length : daftarAktif.length;
    return { isCari, tampil, total };
  }, [trx, cariJadwal, hasilCariJadwal]);

  function bukaEditModal(t) {
    setEditModal(t);
  }

  async function batalkanBooking() {
    const t = editModal;
    if (!t) return;
    if (t.status === "Disewa")
      return notify(
        "Barang sudah diambil, tidak bisa dibatalkan. Gunakan Terima Kembali di board Status Sewa.",
        "error",
      );
    // Buka modal DP Hangus (bukan confirm browser)
    setBatalModal(t);
  }

  async function prosesBatalBooking({ dp_hangus, dp_hangus_aturan }) {
    const t = batalModal;
    if (!t) return;
    setBatalModal(null);
    setLoading("Membatalkan booking...");
    try {
      const idsInv = new Set();
      (t.items || []).forEach((item) => {
        idsInv.add(item.idBarang);
        (item.ref?.komponen || []).forEach((k) => idsInv.add(k.idBarang));
        (item.assignedSNs || []).forEach((a) => idsInv.add(a.idKomp));
      });
      const rawInv = await getInventoryByIds([...idsInv]);
      const trxAllSebelum = await getTransactionsAktif();
      let tempInv = JSON.parse(JSON.stringify(rawInv));
      const idx = bangunIndeks(trxAllSebelum, rawInv);
      const invDiubah = new Set();

      for (let item of t.items) {
        if (item.ref?.jenis === "satuan") {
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

      const namaPelayan = (await getNamaInvoice()) || "-";
      const log = {
        id: Date.now(),
        waktu: new Date().toISOString(),
        aktivitas: "Dibatalkan",
        detail: "-",
        catatan: "-",
        pelayan: namaPelayan,
        trx_info: `${t.penyewa} • ${t.no_invoice}`,
      };
      const trxBaru = {
        ...t,
        status: "Dibatalkan",
        waktu_kembali_aktual: new Date().toISOString(),
        dp_hangus: dp_hangus || 0,
        dp_hangus_aturan: dp_hangus_aturan || null,
        riwayatDilayani: [
          ...(t.riwayatDilayani || []),
          {
            aksi: "batalkan",
            nama: namaPelayan,
            tgl: new Date().toISOString(),
          },
        ],
      };
      const invUpdate = tempInv.filter((i) => invDiubah.has(i.id));
      if (!(await updateTransactions([trxBaru])))
        return notify("Gagal membatalkan booking. Silakan coba lagi.", "error");
      if (!(await updateInventory(invUpdate)))
        return notify(
          "Booking dibatalkan, tapi gagal mengembalikan stok. Cek inventaris!",
          "error",
        );
      if (!(await tambahLogs([log])))
        return notify("Booking dibatalkan, tapi gagal mencatat log.", "error");
      setEditModal(null);
      setRefresh((r) => r + 1);
      notify(`Booking ${t.no_invoice} dibatalkan.`);
    } finally {
      setLoading("");
    }
  }

  return (
    <div className="ui-v2">
      {loadError && (
        <div className="ui-booking-alert ui-booking-alert--danger flex-wrap items-center justify-between">
          <span>Gagal memuat data booking. Periksa koneksi lalu muat ulang.</span>
          <button
            type="button"
            onClick={() => setRefresh((r) => r + 1)}
            className="ui-button ui-button--sm ui-button--danger"
          >
            Muat ulang
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div ref={refKolomKiri} className="lg:col-span-3">
          <FormBookingBaru
            mode="page"
            daftarAktif={trx}
            katalog={inv}
            notify={notify}
            confirmChoice={confirmChoice}
            onSukses={() => setRefresh((r) => r + 1)}
          />
        </div>

        <div
          className="ui-booking-schedule lg:col-span-2"
          style={{ minHeight: 0, height: tinggiJadwal || undefined }}
        >
          <div className="ui-booking-schedule__body">
            <div className="ui-booking-schedule__header">
              <div className="ui-booking-schedule__header-row">
                <h3 className="ui-booking-schedule__title">Jadwal aktif <span className="ui-booking-schedule__count">{jadwalAktif.total}</span></h3>
                <input
                value={cariJadwal}
                onChange={(e) => setCariJadwal(e.target.value)}
                placeholder="Cari penyewa"
                aria-label="Cari jadwal aktif berdasarkan penyewa"
                className="ui-control ui-booking-schedule__search"
              />
              </div>
            </div>
            <div className="ui-booking-schedule__list">
              {(() => {
                const { isCari, tampil, total } = jadwalAktif;
                if (total === 0) {
                  return (
                    <div className="ui-booking-schedule__hint">
                      Tidak ada jadwal aktif.
                    </div>
                  );
                }
                return (
                  <>
                    {tampil.map((t) => (
                      <div
                        key={t.id}
                        className="ui-booking-schedule__row"
                      >
                        <div className="ui-booking-schedule__row-head">
                          <div className="ui-booking-schedule__identity">
                            <span className="ui-booking-schedule__name" title={t.penyewa}>{t.penyewa}</span>
                            <span className="ui-booking-schedule__separator" aria-hidden="true">•</span>
                            <span className="ui-booking-schedule__invoice">{t.no_invoice}</span>
                          </div>
                          <span className={`ui-booking-badge ${kelasStatusBooking[t.status] || "ui-booking-badge--neutral"}`}>
                            {t.status}
                          </span>
                        </div>
                        <div className={`ui-booking-schedule__time ${t.status === "Disewa" && t.waktu_kembali_rencana && new Date(t.waktu_kembali_rencana) < new Date() ? "ui-booking-schedule__time--late" : ""}`}>
                          {t.status === "Disewa" ? "Kembali" : "Ambil"}{" "}
                          <strong>{formatTanggal(t.status === "Disewa" ? t.waktu_kembali_rencana : t.waktu_ambil_rencana)}</strong>
                        </div>
                        <div className="ui-booking-schedule__items">
                          {(t.items || []).map((i, idx) => (
                            <div key={idx} className="ui-booking-schedule__item">
                              <span className="ui-booking-schedule__separator" aria-hidden="true">-</span>
                              <span className="min-w-0 truncate">{i.ref?.nama ?? "(barang tidak ditemukan)"}{i.ref?.jenis === "satuan" && i.sn ? ` [${i.sn}]` : ""}</span>
                              <span className="ui-booking-schedule__item-qty">{i.qty} unit</span>
                            </div>
                          ))}
                        </div>
                        {(() => {
                          const pay = hitungPembayaran(t);
                          return (
                            <div className="ui-booking-schedule__actions">
                              <span className={`ui-booking-schedule__payment ${kelasPembayaranBooking[pay.status] || "ui-booking-badge--neutral"}`}>
                                {pay.status === "Belum Bayar" ? "Belum bayar" : pay.label}
                              </span>
                              <div className="ui-booking-schedule__buttons">
                                <button
                                  type="button"
                                  onClick={() => bukaEditModal(t)}
                                  className="ui-button ui-button--secondary ui-booking-schedule__button"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const penuh = await getTransactionById(t.id);
                                    if (penuh) setCetakData(penuh);
                                  }}
                                  className="ui-button ui-button--secondary ui-booking-schedule__button"
                                >
                                  Invoice
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    ))}
                    {!isCari && total > 50 && (
                      <div className="ui-booking-schedule__footer">
                        +{total - 50} jadwal lainnya — gunakan pencarian di atas
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      </div>

      {editModal && (
        <ModalEditTransaksi
          key={editModal.id}
          trx={editModal}
          invAwal={inv}
          trxAwal={trx}
          loading={loading}
          setLoading={setLoading}
          onClose={() => setEditModal(null)}
          onSaved={() => setRefresh((r) => r + 1)}
          onBatalkan={batalkanBooking}
        />
      )}

      {cetakData && (
        <InvoiceView data={cetakData} onClose={() => setCetakData(null)} />
      )}
      {batalModal && (
        <BatalBookingModal
          transaction={batalModal}
          onConfirm={prosesBatalBooking}
          onClose={() => setBatalModal(null)}
        />
      )}
      {loading && (
        <LoadingOverlay
          teks={loading}
          subteks="Mohon tunggu, jangan tutup halaman ini..."
        />
      )}
    </div>
  );
}
