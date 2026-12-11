"use client";

import { createPortal } from "react-dom";
import { BTN_PORTAL, BTN_GHOST, BTN_PRIMARY } from "@/app/dashboard/status/constants";

// Modal lengkapi pengembalian: tandai barang "Kurang" yang kini sudah kembali.
export default function ModalLengkapiKurang({ modal, setModal, onSubmit }) {
  if (typeof document === "undefined") return null;
  const toggle = (i) => {
    const entries = [...modal.entries];
    entries[i] = { ...entries[i], balik: !entries[i].balik };
    setModal({ ...modal, entries });
  };
  const jumlah = modal.entries.filter((e) => e.balik).length;
  const tutup = () => {
    modal.resolve(null);
    setModal(null);
  };
  return createPortal(
    <div className={`${BTN_PORTAL} ui-modal-overlay`}>
      <div className="relative flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-lg bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-color)] p-6">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Lengkapi Barang Kurang
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{modal.judul}</p>
          </div>
          <button
            type="button"
            onClick={tutup}
            className="border-0 bg-transparent text-[var(--text-secondary)] transition-colors hover:text-[var(--text-secondary)]"
            aria-label="Tutup"
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="max-h-[60vh] flex-1 overflow-y-auto p-6">
          <p className="mb-4 text-sm text-[var(--text-secondary)]">
            Tandai barang yang sekarang sudah kembali.
          </p>
          <div className="space-y-2">
            {modal.entries.map((e, i) => (
              <label
                key={`${e.idBarang}-${e.sn}-${e.nama}-${i}`}
                className="flex cursor-pointer items-center gap-3 rounded-lg border border-[var(--border-color)] p-3 transition hover:bg-[var(--bg-subtle)]"
              >
                <input
                  type="checkbox"
                  checked={!!e.balik}
                  onChange={() => toggle(i)}
                  className="h-4 w-4"
                />
                <span className="text-sm text-[var(--text-primary)]">{e.nama}</span>
                <span className="text-xs text-[var(--text-secondary)]">
                  {e.aksesoris ? "Aksesoris" : `S/N ${e.sn}`}
                  {e.status === "hilang" ? " · ditandai hilang" : ""}
                </span>
              </label>
            ))}
          </div>
        </div>
        <div className="flex gap-3 border-t border-[var(--border-color)] bg-[var(--bg-subtle)] px-6 py-4">
          <button type="button" onClick={tutup} className={`${BTN_GHOST} flex-1`}>
            Batal
          </button>
          <button
            type="button"
            onClick={onSubmit}
            disabled={jumlah === 0}
            className={`${BTN_PRIMARY} flex-1 disabled:opacity-50`}
          >
            Kembalikan ({jumlah})
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
