"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getTransactionById } from "@/features/transactions/api";
import DateTimePicker from "@/components/DateTimePicker";
import PencarianAdaptif from "@/components/ui/PencarianAdaptif";
import KartuTrx from "@/features/status/components/KartuTrx";
import { BTN_PRIMARY, BTN_GHOST } from "@/features/status/lib/constants";
import { fmtYMD } from "@/features/status/lib/tampilan";

// Toolbar + board kanban Status Sewa (kolom, kartu, drag, panah geser).
export default function BoardStatus({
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
  columns,
  kolomSumber,
  boardMode,
  boardRef,
  boardScrollState,
  scrollBoard,
  chatBadge,
  onBookingBaru,
  onAmbil,
  onKembali,
  onPerpanjang,
  onBayar,
  onDetail,
  onEdit,
  onInvoice,
  onChat,
  onPaksaSelesai,
  siapPaksaSelesai,
  onLengkapi,
  notify,
}) {
  const [toolbarPopover, setToolbarPopover] = useState(null);
  const toolbarRef = useRef(null);
  const [submenuOpen, setSubmenuOpen] = useState(false);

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

  const handleDragStart = useCallback((e, id) => {
    e.dataTransfer.setData("text/plain", id);
    e.currentTarget.style.opacity = "0.5";
  }, []);

  const handleDragEnd = useCallback((e) => {
    e.currentTarget.style.opacity = "";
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
      return onAmbil(id);
    if (
      realStatus === "Disewa" &&
      (targetStatus === "Selesai" || targetStatus === "Belum Selesai")
    )
      return onKembali(id);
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
            <button type="button" onClick={onBookingBaru} className={`${BTN_PRIMARY} max-sm:w-full`}>Booking</button>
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
                        onBayar={onBayar}
                        onPerpanjang={onPerpanjang}
                        onDetail={onDetail}
                        onEdit={onEdit}
                        onInvoice={onInvoice}
                        onChat={onChat}
                        onPaksaSelesai={onPaksaSelesai}
                        paksaSiap={siapPaksaSelesai(t)}
                        onLengkapi={onLengkapi}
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
    </>
  );
}