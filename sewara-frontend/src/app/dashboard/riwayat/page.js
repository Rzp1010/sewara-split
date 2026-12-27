"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { getBlacklist } from "@/lib/db";
import { getTransactionsLaporan, getTransactionById, eksporBuktiBayar } from "@/features/transactions/api";
import dynamic from "next/dynamic";
import { formatRupiah } from "@/lib/format";
import { terBlacklist } from "@/lib/penyewa";
import { Button, EmptyState } from "@/components/ui";
import { useNotify } from "@/components/NotificationProvider";
import { ROLE_OWNER, ROLE_SUPERADMIN } from "@/lib/role";
import { api } from "@/lib/api-client";
import ModalBuktiBayar from "@/components/ModalBuktiBayar";
import BlacklistModal from "@/components/BlacklistModal";
import BannerBackupBukti from "@/components/BannerBackupBukti";
import LoadingOverlay from "@/components/LoadingOverlay";
import ErrorMuat from "@/components/ErrorMuat";

const BULAN_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

// YYYY-MM waktu LOKAL — jangan toISOString(): tanggal 1 dini hari WIB
// bergeser ke bulan sebelumnya di UTC.
function bulanLokal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function labelBulan(value) {
  const [y, m] = String(value || "").split("-");
  const idx = parseInt(m, 10) - 1;
  if (!y || idx < 0 || idx > 11) return value;
  return `${BULAN_ID[idx]} ${y}`;
}

const InvoiceView = dynamic(() => import("@/components/InvoiceView"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center gap-2 p-8">
      <div className="h-5 w-5 animate-spin rounded-full border-4 border-surface-card border-t-brand"></div>
      <span className="text-text-muted">Memuat invoice...</span>
    </div>
  ),
});

function RiwayatPageInner() {
  const { notify } = useNotify();
  const searchParams = useSearchParams();
  const [trx, setTrx] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gagal, setGagal] = useState(false);
  const [halaman, setHalaman] = useState(1);
  const perHalaman = 50;
  const [bulanEkspor, setBulanEkspor] = useState(() => bulanLokal(new Date()));
  const [bulanEkstra, setBulanEkstra] = useState(null);

  // Terima ?ekspor=YYYY-MM dari banner pengingat backup.
  useEffect(() => {
    const q = searchParams.get("ekspor");
    if (!q || !/^\d{4}-\d{2}$/.test(q)) return;
    setBulanEkspor(q);
    setBulanEkstra(q);
  }, [searchParams]);

  const muat = useCallback(async () => {
    setLoading(true);
    setGagal(false);
    try {
      // Preset laporan memuat hp_penyewa (preset ringkas tidak) untuk badge blacklist.
      const t = await getTransactionsLaporan();
      setTrx(t);
      setHalaman(1);
    } catch {
      setGagal(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  useEffect(() => {
    window.addEventListener("dataChanged", muat);
    return () => window.removeEventListener("dataChanged", muat);
  }, [muat]);

  const jmlHalaman = Math.max(1, Math.ceil(trx.length / perHalaman));
  const halamanAman = Math.min(halaman, jmlHalaman);
  const trxHal = trx.slice(
    (halamanAman - 1) * perHalaman,
    halamanAman * perHalaman,
  );

  async function bukaCetak(id) {
    try {
      const penuh = await getTransactionById(id);
      if (penuh) setDataCetak(penuh);
    } catch (e) {
      notify(`Gagal memuat invoice: ${e.message}`, "error");
    }
  }

  const [dataCetak, setDataCetak] = useState(null);

  const [userRole, setUserRole] = useState("");
  const [blacklist, setBlacklist] = useState([]);
  const [blTrx, setBlTrx] = useState(null);
  const bolehBlacklist = userRole === ROLE_OWNER || userRole === ROLE_SUPERADMIN;

  useEffect(() => {
    (async () => {
      try {
        const me = await api.auth.me();
        setUserRole(me?.user?.role || "");
      } catch {}
      const list = await getBlacklist();
      setBlacklist(Array.isArray(list) ? list : []);
    })();
  }, []);

  const sudahBlacklist = (t) =>
    !!terBlacklist(blacklist, { nama: t.penyewa, hp: t.hp_penyewa });

  async function bukaBlacklist(t) {
    try {
      const penuh = await getTransactionById(t.id);
      const d = penuh || t;
      setBlTrx({
        nama: d.penyewa || "",
        hp: d.hp_penyewa || "",
        alamat: d.alamat_penyewa || "",
        transaksiId: d.id,
        fotoJaminan: Array.isArray(d.foto_jaminan) ? d.foto_jaminan : [],
      });
    } catch (e) {
      notify(`Gagal memuat data blacklist: ${e.message}`, "error");
    }
  }

  const [buktiTrx, setBuktiTrx] = useState(null);
  const [loadingBuktiId, setLoadingBuktiId] = useState(null);

  async function bukaBukti(id) {
    if (loadingBuktiId === id) return;
    setLoadingBuktiId(id);
    try {
      const penuh = await getTransactionById(id);
      if (penuh) setBuktiTrx(penuh);
    } catch (e) {
      notify(`Gagal memuat bukti bayar: ${e.message}`, "error");
    } finally {
      setLoadingBuktiId(null);
    }
  }

  async function ekspor() {
    const hasil = await eksporBuktiBayar(bulanEkspor);
    if (!hasil.ok) notify(hasil.message, "error");
  }

  const pilihanBulan = (() => {
    const out = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push(bulanLokal(d));
    }
    // Bulan dari ?ekspor= bisa di luar 12 bulan terakhir — sisipkan agar
    // dropdown tetap bisa menampilkannya sebagai opsi terpilih.
    if (bulanEkstra && !out.includes(bulanEkstra)) out.unshift(bulanEkstra);
    return out;
  })();

  if (loading) return <LoadingOverlay />;
  if (gagal) return <ErrorMuat onRetry={muat} />;

  return (
    <div className="min-h-full bg-[var(--bg-body)] px-4 py-6 text-[var(--text-primary)] sm:px-6 lg:px-8">
      <BannerBackupBukti />
      <div className="mt-4 mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Riwayat Invoice
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Daftar transaksi yang sudah selesai.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-solid border-[var(--border-color)] bg-[var(--bg-body)] p-3 shadow-lg">
          <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
            Ekspor Bukti Bayar
          </span>
          <select
            value={bulanEkspor}
            onChange={(e) => setBulanEkspor(e.target.value)}
            className="rounded-md border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-blue-600"
          >
            {pilihanBulan.map((b) => (
              <option key={b} value={b}>
                {labelBulan(b)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={ekspor}
            className="rounded-lg bg-[#7181E0] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#5d6fcc]"
          >
            Ekspor
          </button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border-2 border-solid border-[var(--border-color)] bg-[var(--bg-body)] shadow-lg">
        <table className="w-full min-w-[640px] border-collapse whitespace-nowrap text-sm">
          <thead className="bg-[var(--bg-subtle)] text-xs font-bold uppercase tracking-wide text-[var(--text-primary)]">
            <tr>
              <th className="px-4 py-3 text-left">Invoice / Penyewa</th>
              <th className="px-4 py-3 text-left">Status Akhir</th>
              <th className="px-4 py-3 text-left">Total Biaya</th>
              <th className="px-4 py-3 text-left">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {trx.length === 0 && (
              <tr>
                <td colSpan={4}>
                  <EmptyState message="Belum ada transaksi." />
                </td>
              </tr>
            )}
            {trxHal.map((t) => (
              <tr key={t.id} className="hover:bg-[var(--bg-subtle)]">
                <td className="px-4 py-3">
                  <span className="text-xs text-[var(--text-primary)]">
                    {t.no_invoice}
                  </span>
                  <br />
                  <span className="font-bold">{t.penyewa}</span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${t.status === "Selesai" ? "bg-[var(--color-success-soft,#ecfdf5)] text-[var(--color-success-text,#047857)]" : t.status === "Belum Selesai" ? "bg-[var(--color-primary-soft,rgba(79,70,229,0.1))] text-[var(--color-primary-soft-text,#4338ca)]" : t.status === "Dibatalkan" ? "bg-[var(--color-danger-soft,#fef2f2)] text-[var(--color-danger-text,#dc2626)]" : "bg-[var(--color-warning-soft,#fffbeb)] text-[var(--color-warning-text,#b45309)]"}`}
                  >
                    {t.status || "Booking"}
                  </span>
                </td>
                <td className="px-4 py-3 font-bold">
                  {formatRupiah(t.total_akhir || 0)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => bukaBukti(t.id)}
                      disabled={loadingBuktiId === t.id}
                      className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {loadingBuktiId === t.id ? "Memuat..." : "Bukti"}
                    </button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => bukaCetak(t.id)}
                    >
                      Struk
                    </Button>
                    {bolehBlacklist &&
                      (sudahBlacklist(t) ? (
                        <span className="rounded-full bg-[var(--color-danger-soft,#fef2f2)] px-2 py-1 text-xs font-bold text-[var(--color-danger-text,#dc2626)]">
                          Ter-blacklist
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => bukaBlacklist(t)}
                          className="rounded-lg border-0 bg-[var(--bg-subtle)] px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                        >
                          Blacklist
                        </button>
                      ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {jmlHalaman > 1 && (
        <div className="flex items-center justify-center gap-3 mt-4">
          <button
            type="button"
            onClick={() => setHalaman((h) => Math.max(1, h - 1))}
            disabled={halamanAman <= 1}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            ‹ Sebelumnya
          </button>
          <span className="text-[13px] font-semibold">
            Halaman {halamanAman} / {jmlHalaman}
          </span>
          <button
            type="button"
            onClick={() => setHalaman((h) => Math.min(jmlHalaman, h + 1))}
            disabled={halamanAman >= jmlHalaman}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Berikutnya ›
          </button>
        </div>
      )}

      {/* Invoice Print */}
      {dataCetak && (
        <InvoiceView
          data={dataCetak}
          onClose={() => setDataCetak(null)}
        />
      )}

      {buktiTrx && (
        <ModalBuktiBayar
          transaksi={buktiTrx}
          onClose={() => setBuktiTrx(null)}
        />
      )}

      <BlacklistModal
        open={!!blTrx}
        prefill={blTrx}
        onClose={() => setBlTrx(null)}
        onDone={async () => {
          const list = await getBlacklist();
          setBlacklist(Array.isArray(list) ? list : []);
        }}
      />
    </div>
  );
}

export default function RiwayatPage() {
  return (
    <Suspense fallback={null}>
      <RiwayatPageInner />
    </Suspense>
  );
}
