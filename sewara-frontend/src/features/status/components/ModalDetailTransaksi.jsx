"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatRupiah, formatTanggal, formatJaminan } from "@/lib/format";
import { hitungPembayaran } from "@/features/transactions/lib/hitung";
import { kondisiUnit } from "@/features/transactions/lib/kondisi";
import { getInventory } from "@/lib/db";
import { ROLE_OWNER, ROLE_SUPERADMIN } from "@/lib/role";
import { statusBadge } from "@/features/status/lib/tampilan";
import { aksesorisTrx, kurangTrx } from "@/features/status/lib/transaksi";
import { BTN_PRIMARY, LABEL_AKSI } from "@/features/status/lib/constants";

const BTN_SECONDARY = "ui-button ui-button--secondary";
// Durasi animasi drawer; harus sinkron dengan kelas duration-200 di bawah.
const MS_ANIM = 240;

// Tipe item = ref.jenis (snapshot booking). Aksesoris tak ber-ref, ditandai terpisah.
const TIPE_ITEM = { satuan: "Barang", bundling: "Paket", custom: "Custom" };
const STATUS_KURANG = { belum: "Belum kembali", hilang: "Hilang" };
const KONDISI_CHIP = {
  bermasalah: { label: "Bermasalah", cls: "bg-amber-100 text-amber-800" },
  maintenance: { label: "Maintenance", cls: "bg-orange-100 text-orange-800" },
};

const G2 = "grid grid-cols-2 gap-x-5 gap-y-3";

function Field({ label, value, full }) {
  return (
    <div className={full ? "col-span-2" : undefined}>
      <span className="block text-[11px] text-[var(--text-secondary)]">{label}</span>
      <span className="block break-words text-[13px] font-medium text-[var(--text-primary)]">
        {value}
      </span>
    </div>
  );
}

function Baris({ label, value, strong, danger }) {
  return (
    <div
      className={`flex justify-between py-1 text-[12.5px] ${
        strong
          ? "mt-1 border-t border-solid border-[var(--border-color)] pt-2 text-[14px] font-bold text-[var(--text-primary)]"
          : "text-[var(--text-secondary)]"
      }`}
    >
      <span>{label}</span>
      <span className={danger ? "text-[var(--brand-danger)]" : "font-semibold text-[var(--text-primary)]"}>
        {value}
      </span>
    </div>
  );
}

function KondisiChip({ kondisi }) {
  const c = KONDISI_CHIP[kondisi];
  if (!c) return null;
  return (
    <span className={`ml-1 inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${c.cls}`}>
      {c.label}
    </span>
  );
}

// Daftar S/N satu item + kondisi live per unit (baik = tanpa chip).
function DaftarSN({ item, cariInv }) {
  const jenis = item.ref?.jenis;
  if (jenis === "satuan") {
    const sns = String(item.sn || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!sns.length) return <span className="text-[var(--text-secondary)]">Belum dipilih</span>;
    return (
      <div className="flex flex-col gap-0.5">
        {sns.map((sn) => (
          <span key={sn} className="font-mono text-[12px] text-[var(--text-primary)]">
            {sn}
            <KondisiChip kondisi={kondisiUnit(cariInv(item.idBarang), sn)} />
          </span>
        ))}
      </div>
    );
  }
  if (jenis === "bundling") {
    const komp = item.assignedSNs || [];
    if (!komp.length) return <span className="text-[var(--text-secondary)]">Belum dipilih</span>;
    return (
      <div className="flex flex-col gap-1">
        {komp.map((a, ai) => (
          <div key={ai} className="text-[12px] text-[var(--text-primary)]">
            <span className="font-semibold">{a.nama}</span>{" "}
            {(a.sns || []).map((sn) => (
              <span key={sn} className="mr-1 font-mono">
                {sn}
                <KondisiChip kondisi={kondisiUnit(cariInv(a.idKomp), sn)} />
              </span>
            ))}
          </div>
        ))}
      </div>
    );
  }
  return <span className="text-[var(--text-secondary)]">-</span>;
}

function BarisJadwal({ label, rencana, aktual, telat }) {
  const lewat =
    telat && aktual && rencana && new Date(aktual).getTime() > new Date(rencana).getTime();
  return (
    <div className="grid grid-cols-[68px_1fr_1fr] gap-x-3 border-t border-solid border-[var(--border-color)] px-4 py-2 text-[12.5px]">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <span className="text-[var(--text-primary)]">{formatTanggal(rencana)}</span>
      <span className={lewat ? "font-semibold text-[var(--brand-danger)]" : "text-[var(--text-primary)]"}>
        {formatTanggal(aktual)}
      </span>
    </div>
  );
}

export default function ModalDetailTransaksi({
  trx,
  onClose,
  userRole,
  onEditBayar,
  onHapusBayar,
  onAmbil,
  onKembali,
  onBayar,
  onPerpanjang,
  onEdit,
  onInvoice,
  onPaksaSelesai,
  onLengkapi,
  paksaSiap = false,
}) {
  const [tab, setTab] = useState("bayar");
  const [inv, setInv] = useState(null);
  const [tampil, setTampil] = useState(false);
  const menutupRef = useRef(false);
  const aksiRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    let hidup = true;
    getInventory()
      .then((rows) => hidup && setInv(rows))
      .catch(() => {});
    return () => {
      hidup = false;
    };
  }, []);

  // Animasi masuk: geser dari kanan setelah frame pertama.
  useEffect(() => {
    const raf = requestAnimationFrame(() => setTampil(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Tutup: mainkan animasi keluar dulu, baru unmount, baru jalankan aksi
  // tertunda (aksi dari footer/menu). Tanpa aksi = sekadar menutup.
  const tutup = useCallback((aksi) => {
    if (menutupRef.current) return;
    menutupRef.current = true;
    aksiRef.current = aksi || null;
    setTampil(false);
    window.setTimeout(() => {
      onCloseRef.current();
      const a = aksiRef.current;
      aksiRef.current = null;
      if (a) a();
    }, MS_ANIM);
  }, []);

  const pilihMenu = (e, aksi) => {
    e.currentTarget.closest("details")?.removeAttribute("open");
    tutup(aksi);
  };

  useEffect(() => {
    const saatTombol = (e) => {
      if (e.key === "Escape") tutup();
    };
    document.addEventListener("keydown", saatTombol);
    return () => document.removeEventListener("keydown", saatTombol);
  }, [tutup]);

  if (typeof document === "undefined") return null;

  const t = trx;
  const cariInv = (id) => (inv || []).find((i) => i.id == id) || null;
  const items = t.items || [];
  const aksesoris = aksesorisTrx(t);
  const kurang = kurangTrx(t);
  const jumlahItem = items.length + (aksesoris.length ? 1 : 0);
  const diskon = t.diskon?.totalDiskon || 0;
  const biayaDasar = (t.biaya || 0) + diskon;
  const pay = hitungPembayaran(t);
  const owner = userRole === ROLE_OWNER || userRole === ROLE_SUPERADMIN;
  const riwayatBayar = t.pembayaran?.riwayatBayar || [];
  const logAktivitas = t.riwayatDilayani || [];

  const aktif = t.status === "Booking" || t.status === "Disewa";
  // Aksi utama footer, per status. Belum Selesai: Lengkapi kalau ada barang
  // kurang, Bayar kalau pembayaran belum lunas.
  const aksiFooter = [];
  if (t.status === "Booking") {
    aksiFooter.push({ label: "Invoice", cls: BTN_SECONDARY, run: () => onInvoice(t) });
    aksiFooter.push({ label: "Serahkan", cls: BTN_PRIMARY, run: () => onAmbil(t.id) });
  } else if (t.status === "Disewa") {
    aksiFooter.push({ label: "Invoice", cls: BTN_SECONDARY, run: () => onInvoice(t) });
    aksiFooter.push({ label: "Terima", cls: BTN_PRIMARY, run: () => onKembali(t.id) });
  } else if (t.status === "Belum Selesai") {
    if (kurang.length > 0)
      aksiFooter.push({ label: "Lengkapi", cls: BTN_PRIMARY, run: () => onLengkapi(t.id) });
    if (pay.status !== "Lunas")
      aksiFooter.push({
        label: "Bayar",
        cls: kurang.length > 0 ? BTN_SECONDARY : BTN_PRIMARY,
        run: () => onBayar(t),
      });
  }

  const tabBtn = (kunci, label) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === kunci}
      onClick={() => setTab(kunci)}
      className={`-mb-px border-b-2 px-0.5 py-2.5 text-[12.5px] font-semibold transition-colors ${
        tab === kunci
          ? "border-[var(--brand-link)] text-[var(--brand-link)]"
          : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      }`}
    >
      {label}
    </button>
  );

  return createPortal(
    <>
      <div
        onClick={() => tutup()}
        style={{ opacity: tampil ? 1 : 0 }}
        className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-sm transition-opacity duration-200 ease-out"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Detail transaksi"
        className="ui-v2 fixed inset-y-0 right-0 z-[9999] flex h-full w-full max-w-[640px] flex-col overflow-hidden border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl transition-transform duration-200 ease-out sm:inset-y-3 sm:right-3 sm:h-[calc(100%-1.5rem)] sm:rounded-2xl"
        style={{ transform: tampil ? "translateX(0)" : "translateX(100%)" }}
      >
        {/* Header statis: identitas + status + tutup */}
        <div className="flex items-start justify-between gap-3 border-b border-solid border-[var(--border-color)] px-5 py-3">
          <div className="min-w-0">
            <p className="mb-0 truncate text-sm font-bold text-[var(--text-primary)]">
              {t.penyewa}
            </p>
            <p className="mb-0 mt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
              {t.no_invoice}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {kurang.length > 0 && (
              <span className="inline-flex items-center rounded-md bg-[var(--brand-danger)] px-2 py-1 text-[11px] font-semibold text-white">
                Kurang {kurang.length}
              </span>
            )}
            <span
              className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ${statusBadge(t.status)}`}
            >
              {t.status}
            </span>
            <details className="relative">
              <summary className="ui-status-card__menu-btn" aria-label="Menu transaksi">
                ⋯
              </summary>
              <div className="absolute right-0 top-8 z-30 min-w-36 rounded-lg border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] p-1 shadow-xl">
                <button type="button" onClick={(e) => pilihMenu(e, () => onBayar(t))} className="ui-status-menu__item">
                  Bayar
                </button>
                {paksaSiap && (
                  <button type="button" onClick={(e) => pilihMenu(e, () => onPaksaSelesai(t))} className="ui-status-menu__item">
                    Paksa selesai
                  </button>
                )}
                {kurang.length > 0 && (
                  <button type="button" onClick={(e) => pilihMenu(e, () => onLengkapi(t.id))} className="ui-status-menu__item">
                    Lengkapi kembali
                  </button>
                )}
                {t.status === "Disewa" && (
                  <button type="button" onClick={(e) => pilihMenu(e, () => onPerpanjang(t.id))} className="ui-status-menu__item">
                    Perpanjang
                  </button>
                )}
                {aktif && (
                  <>
                    <button type="button" onClick={(e) => pilihMenu(e, () => onEdit(t))} className="ui-status-menu__item">
                      Edit booking
                    </button>
                    <button type="button" onClick={(e) => pilihMenu(e, () => onInvoice(t))} className="ui-status-menu__item">
                      Invoice
                    </button>
                  </>
                )}
              </div>
            </details>
          </div>
        </div>

        {/* Body bisa digulir */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className={G2}>
            <Field label="HP" value={t.hp_penyewa || "-"} />
            <Field label="Jaminan" value={formatJaminan(t.jaminan_sewa)} />
            <Field label="Alamat" value={t.alamat_penyewa || "-"} full />
          </div>

          {/* Jadwal rencana vs aktual */}
          <div className="mt-4 overflow-hidden rounded-xl border border-solid border-[var(--border-color)]">
            <div className="grid grid-cols-[68px_1fr_1fr] gap-x-3 bg-[var(--bg-subtle)] px-4 py-2 text-[11px] font-semibold text-[var(--text-secondary)]">
              <span />
              <span>Rencana</span>
              <span>Aktual</span>
            </div>
            <BarisJadwal label="Ambil" rencana={t.waktu_ambil_rencana} aktual={t.waktu_ambil_aktual} />
            <BarisJadwal
              label="Kembali"
              rencana={t.waktu_kembali_rencana}
              aktual={t.waktu_kembali_aktual}
              telat
            />
            <div className="grid grid-cols-[68px_1fr] gap-x-3 border-t border-solid border-[var(--border-color)] px-4 py-2 text-[12.5px]">
              <span className="text-[var(--text-secondary)]">Durasi</span>
              <span className="text-[var(--text-primary)]">{t.durasi_teks || "-"}</span>
            </div>
          </div>

          {/* Barang */}
          <div className="mt-5 flex items-center justify-between px-1">
            <span className="text-[12px] font-semibold text-[var(--text-secondary)]">Barang</span>
            <span className="text-[12px] text-[var(--text-secondary)]">{jumlahItem} item</span>
          </div>
          <div className="mt-2 overflow-hidden rounded-xl border border-solid border-[var(--border-color)]">
            <div className="grid grid-cols-[1.6fr_64px_1.6fr_36px] gap-x-3 bg-[var(--bg-subtle)] px-4 py-2 text-[11px] font-semibold text-[var(--text-secondary)]">
              <span>Nama barang</span>
              <span>Tipe</span>
              <span>S/N</span>
              <span className="text-right">Qty</span>
            </div>
            {items.map((i, idx) => (
              <div
                key={idx}
                className="grid grid-cols-[1.6fr_64px_1.6fr_36px] items-start gap-x-3 border-t border-solid border-[var(--border-color)] px-4 py-3 text-[13px]"
              >
                <span className="font-semibold text-[var(--text-primary)]">
                  {i.ref?.nama ?? i.nama ?? "(barang tidak ditemukan)"}
                </span>
                <span className="text-[var(--text-secondary)]">
                  {TIPE_ITEM[i.ref?.jenis] || i.ref?.jenis || "-"}
                </span>
                <DaftarSN item={i} cariInv={cariInv} />
                <span className="text-right text-[var(--text-secondary)]">{i.qty}x</span>
              </div>
            ))}
            {aksesoris.length > 0 && (
              <div className="grid grid-cols-[1.6fr_64px_1.6fr_36px] items-start gap-x-3 border-t border-solid border-[var(--border-color)] px-4 py-3 text-[13px]">
                <span className="font-semibold text-[var(--text-primary)]">Aksesoris</span>
                <span className="text-[var(--text-secondary)]">Aksesoris</span>
                <span className="break-words text-[var(--text-primary)]">{aksesoris.join(", ")}</span>
                <span className="text-right text-[var(--text-secondary)]">-</span>
              </div>
            )}
          </div>

          {/* Barang kurang */}
          {kurang.length > 0 && (
            <div className="mt-4 rounded-xl border border-solid border-[var(--brand-danger)] bg-[var(--color-danger-soft,rgba(220,38,38,0.08))] px-4 py-3">
              <p className="mb-2 text-[12px] font-semibold text-[var(--brand-danger)]">
                Barang kurang ({kurang.length})
              </p>
              <div className="flex flex-col gap-1">
                {kurang.map((x, i) => (
                  <div key={i} className="flex justify-between gap-3 text-[12.5px] text-[var(--text-primary)]">
                    <span className="break-words">
                      {x.nama}
                      {x.sn ? ` (${x.sn})` : ""}
                    </span>
                    <span className="shrink-0 text-[var(--text-secondary)]">
                      {STATUS_KURANG[x.status] || x.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Biaya: biaya sudah net diskon, jadi dasar = biaya + diskon */}
          <div className="mt-4 rounded-xl bg-[var(--bg-subtle)] px-4 py-3">
            <p className="mb-1 text-[11px] font-semibold text-[var(--text-secondary)]">Biaya</p>
            <Baris label="Biaya dasar" value={formatRupiah(biayaDasar)} />
            {diskon > 0 && <Baris label="Diskon" value={`− ${formatRupiah(diskon)}`} />}
            <Baris label="Denda keterlambatan" value={formatRupiah(t.denda || 0)} />
            <Baris label="Total" value={formatRupiah(t.total_akhir || 0)} strong />
          </div>

          {/* Tab: Pembayaran (ringkasan + riwayat) & Log Aktivitas */}
          <div role="tablist" className="mt-5 flex gap-5 border-b border-solid border-[var(--border-color)]">
            {tabBtn("bayar", "Pembayaran")}
            {tabBtn("log", "Log Aktivitas")}
          </div>

          {tab === "bayar" ? (
            <div role="tabpanel" className="pb-2">
              <div className="flex justify-between py-2.5 text-[13px]">
                <span className="text-[var(--text-secondary)]">Sudah dibayar</span>
                <span className="font-semibold text-[var(--brand-success)]">
                  {formatRupiah(pay.dibayar)}
                </span>
              </div>
              <div className="flex justify-between border-t border-solid border-[var(--border-color)] py-2.5 text-[13px]">
                <span className="text-[var(--text-secondary)]">Sisa</span>
                <span className="font-semibold text-[var(--brand-danger)]">
                  {formatRupiah(pay.sisa)}
                </span>
              </div>
              {pay.kembalian > 0 && (
                <div className="flex justify-between border-t border-solid border-[var(--border-color)] py-2.5 text-[13px]">
                  <span className="text-[var(--text-secondary)]">Kembalian</span>
                  <span className="font-semibold text-[var(--brand-success)]">
                    {formatRupiah(pay.kembalian)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-solid border-[var(--border-color)] py-2.5 text-[13px]">
                <span className="text-[var(--text-secondary)]">Status</span>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                    pay.status === "Lunas"
                      ? "bg-[var(--brand-success)] text-white"
                      : pay.status === "DP"
                        ? "bg-blue-100 text-blue-800"
                        : "bg-[var(--brand-danger)] text-white"
                  }`}
                >
                  {pay.label}
                </span>
              </div>

              {riwayatBayar.length === 0 ? (
                <p className="py-3 text-xs italic text-[var(--text-secondary)]">
                  Belum ada pembayaran dicatat.
                </p>
              ) : (
                riwayatBayar.map((b, bi) => (
                  <div
                    key={bi}
                    className="flex items-start justify-between gap-3 border-t border-solid border-[var(--border-color)] py-3"
                  >
                    <div className="min-w-0">
                      <p className="mb-0 text-[13px] font-medium text-[var(--text-primary)]">
                        {formatRupiah(b.jumlah)} • {b.metode}
                      </p>
                      <p className="mb-0 break-words text-[11.5px] text-[var(--text-secondary)]">
                        {formatTanggal(b.tgl)}
                        {b.catatan ? ` — ${b.catatan}` : ""}
                      </p>
                    </div>
                    {owner && (
                      <div className="flex shrink-0 gap-3">
                        <button
                          type="button"
                          onClick={() => onEditBayar(bi)}
                          aria-label={`Edit pembayaran ${formatRupiah(b.jumlah)}`}
                          className="ui-status-link"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onHapusBayar(bi)}
                          aria-label={`Hapus pembayaran ${formatRupiah(b.jumlah)}`}
                          className="ui-status-link ui-status-link--danger"
                        >
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div role="tabpanel" className="pb-2">
              {logAktivitas.length === 0 ? (
                <p className="py-3 text-xs italic text-[var(--text-secondary)]">
                  Belum ada aktivitas.
                </p>
              ) : (
                logAktivitas.map((r, ri) => (
                  <div
                    key={ri}
                    className="flex justify-between gap-3 border-t border-solid border-[var(--border-color)] py-3"
                  >
                    <div className="min-w-0">
                      <p className="mb-0 text-[13px] font-medium text-[var(--text-primary)]">
                        {LABEL_AKSI[r.aksi] || r.aksi}
                      </p>
                      <p className="mb-0 text-[11.5px] text-[var(--text-secondary)]">{r.nama}</p>
                    </div>
                    <span className="shrink-0 text-[11.5px] text-[var(--text-secondary)]">
                      {formatTanggal(r.tgl)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer: aksi utama per status (tutup via klik luar/Esc) */}
        {aksiFooter.length > 0 && (
          <div className="flex justify-end gap-2 border-t border-solid border-[var(--border-color)] px-5 py-3">
            {aksiFooter.map((a) => (
              <button key={a.label} type="button" onClick={() => tutup(a.run)} className={a.cls}>
                {a.label}
              </button>
            ))}
          </div>
        )}
      </aside>
    </>,
    document.body,
  );
}
