"use client";

import { memo } from "react";
import { hitungPembayaran } from "@/features/transactions/lib/hitung";
import { formatJam } from "@/features/status/lib/tampilan";
import { kurangTrx } from "@/features/status/lib/transaksi";

const KartuTrx = memo(function KartuTrx({
  t,
  aksen,
  kolom,
  chatBelumDibaca = 0,
  onAmbil,
  onKembali,
  onBayar,
  onPerpanjang,
  onDetail,
  onEdit,
  onInvoice,
  onChat,
  onPaksaSelesai,
  onLengkapi,
  paksaSiap = false,
  onDragStart,
  onDragEnd,
}) {
  const pay = hitungPembayaran(t);
  const kurang = kurangTrx(t);
  const aktif = t.status === "Booking" || t.status === "Disewa";
  const tutupMenu = (e, aksi) => {
    e.stopPropagation();
    e.currentTarget.closest("details")?.removeAttribute("open");
    aksi();
  };
  const tagWarna = pay.status === "Lunas"
    ? "bg-[var(--color-success-soft)] text-[var(--color-success-text)]"
    : pay.status === "DP"
      ? "bg-[var(--color-info-soft)] text-[var(--color-info-text)]"
      : "bg-[var(--color-danger-soft)] text-[var(--color-danger-text)]";
  return (
    <div
      draggable={t.status !== "Selesai" && t.status !== "Belum Selesai"}
      onDragStart={(e) => onDragStart(e, t.id)}
      onDragEnd={(e) => onDragEnd(e, t.id)}
      onClick={() => onDetail(t)}
      className="ui-status-card relative mb-2 flex cursor-pointer flex-col gap-1 rounded-lg border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5 shadow-sm"
      style={{ "--aksen": aksen }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] text-[var(--text-secondary)]">{t.no_invoice}</span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${tagWarna}`}>{pay.label}</span>
      </div>
      <p className="mb-0 truncate text-[13px] font-bold text-[var(--text-primary)]">{t.penyewa}</p>
      <p className="mb-0 text-[11px] text-[var(--text-secondary)]">Ambil <b className="font-semibold text-[var(--text-primary)]">{formatJam(t.waktu_ambil_rencana)}</b></p>
      <p className={`mb-0 text-[11px] ${kolom === "Telat" ? "text-[var(--color-danger-text)]" : "text-[var(--text-secondary)]"}`}>Kembali {formatJam(t.waktu_kembali_rencana)} · {t.durasi_teks}</p>
      {kurang.length > 0 && (
        <p className="mb-0 text-[11px] font-semibold text-[var(--color-warning-text)]">
          Kurang {kurang.length} barang
        </p>
      )}
      <div className="mt-1 flex items-center justify-between gap-1.5">
        <button
          type="button"
          draggable={false}
          title="Chat internal"
          aria-label={`Chat internal, ${chatBelumDibaca} pesan belum dibaca`}
          onClick={(e) => {
            e.stopPropagation();
            onChat(t);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="ui-status-card__chip"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          {chatBelumDibaca > 0 && (
            <span className="rounded-full bg-[var(--color-danger-soft)] px-1.5 text-[var(--color-danger-text)]">
              {chatBelumDibaca}
            </span>
          )}
        </button>
        <div className="flex items-center gap-1.5">
          {t.status === "Booking" && <button type="button" onClick={(e) => { e.stopPropagation(); onAmbil(t.id); }} className="ui-status-card__action">Serahkan</button>}
          {t.status === "Disewa" && <button type="button" onClick={(e) => { e.stopPropagation(); onKembali(t.id); }} className="ui-status-card__action">Terima</button>}
        <details className="relative" data-menu>
          <summary className="ui-status-card__menu-btn" aria-label="Buka menu transaksi" onClick={(e) => e.stopPropagation()}>⋯</summary>
          <div onClick={(e) => e.stopPropagation()} className="absolute right-0 top-8 z-30 min-w-36 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-1 shadow-xl">
            <button type="button" onClick={(e) => tutupMenu(e, () => onDetail(t))} className="ui-status-menu__item">Detail</button>
            <button type="button" onClick={(e) => tutupMenu(e, () => onBayar(t))} className="ui-status-menu__item">Bayar</button>
            {paksaSiap && <button type="button" onClick={(e) => tutupMenu(e, () => onPaksaSelesai(t))} className="ui-status-menu__item">Paksa selesai</button>}
            {kurang.length > 0 && <button type="button" onClick={(e) => tutupMenu(e, () => onLengkapi(t.id))} className="ui-status-menu__item">Lengkapi kembali</button>}
            {t.status === "Disewa" && <button type="button" onClick={(e) => tutupMenu(e, () => onPerpanjang(t.id))} className="ui-status-menu__item">Perpanjang</button>}
            {aktif && <>
              <button type="button" onClick={(e) => tutupMenu(e, () => onEdit(t))} className="ui-status-menu__item">Edit booking</button>
              <button type="button" onClick={(e) => tutupMenu(e, () => onInvoice(t))} className="ui-status-menu__item">Invoice</button>
            </>}
          </div>
        </details>
        </div>
      </div>
    </div>
  );
});

export default KartuTrx;