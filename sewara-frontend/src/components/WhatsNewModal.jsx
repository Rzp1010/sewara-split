"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";

// Modal "Apa yang baru" — mengikuti prototipe: daftar pembaruan berbentuk
// accordion (judul diklik untuk membuka "Cara pakai" + "Detail yang berubah"),
// footer dengan centang "Jangan tampilkan lagi" + tombol "Mengerti".
//
// Sumber data = API (dikelola superadmin). Kontrol "Mengerti":
//   - tanpa centang -> tutup sementara (muncul lagi saat buka berikutnya)
//   - dengan centang -> onDismiss() menyimpan sidik, tidak muncul sampai
//     sidik berubah (ada pembaruan baru yang tayang).
export default function WhatsNewModal({ open, items = [], onClose, onDismiss }) {
  const [openId, setOpenId] = useState(null);
  const [jangan, setJangan] = useState(false);

  if (!open || !items.length) return null;

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      size="lg"
      title="Ada yang baru nih di Sewara"
      description={`${items.length} pembaruan terbaru`}
      contentClassName="!px-0"
      hideClose
      footer={
        <>
          <label className="mr-auto inline-flex cursor-pointer select-none items-center gap-2 text-[12.5px] text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={jangan}
              onChange={(e) => setJangan(e.target.checked)}
              className="h-[15px] w-[15px] cursor-pointer accent-[var(--text-primary)]"
            />
            Jangan tampilkan lagi
          </label>
          <button
            type="button"
            onClick={() => (jangan ? onDismiss() : onClose())}
            className="h-9 rounded-lg border-0 bg-[var(--text-primary)] px-4 text-[12.5px] font-semibold text-[var(--bg-surface)] transition-opacity hover:opacity-90"
          >
            Mengerti
          </button>
        </>
      }
    >
      <div className="px-2.5 pb-1.5">
        {items.map((it, i) => {
          const isOpen = openId === it.id;
          return (
            <div
              key={it.id || i}
              className="border-t border-solid border-[var(--border-color)] first:border-t-0"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? null : it.id)}
                className="flex w-full items-center gap-3 rounded-[10px] border-0 bg-transparent px-3 py-[15px] text-left transition-colors hover:bg-[var(--bg-subtle)]"
              >
                <span className="flex-1 text-[13.5px] font-semibold leading-snug text-[var(--text-primary)]">
                  {it.judul}
                </span>
                <span
                  className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-transform ${
                    isOpen ? "rotate-90 text-[var(--text-primary)]" : ""
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-3 w-3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </span>
              </button>
              {isOpen && (
                <div className="flex flex-col gap-3 pb-4 pl-[46px] pr-3 pt-0.5">
                  {it.cara_pakai && (
                    <div className="flex flex-col gap-1.5">
                      <div className="text-[10.5px] font-semibold uppercase tracking-[.4px] text-[var(--text-muted)]">
                        Cara pakai
                      </div>
                      <div className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                        {it.cara_pakai}
                      </div>
                    </div>
                  )}
                  {it.detail && (
                    <div className="flex flex-col gap-1.5">
                      <div className="text-[10.5px] font-semibold uppercase tracking-[.4px] text-[var(--text-muted)]">
                        Detail yang berubah
                      </div>
                      <div className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                        {it.detail}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
