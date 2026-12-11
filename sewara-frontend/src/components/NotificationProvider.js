"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
} from "react";
import { createPortal } from "react-dom";

const NotificationContext = createContext();

export function useNotify() {
  return useContext(NotificationContext);
}

// Isi ikon dialog konfirmasi (24x24, stroke 2, digambar di lingkaran 44px).
// Call site memilih lewat options.icon; default "peringatan".
const ICO = {
  serahkan: (
    <>
      <path d="M4 12h12M12 6l6 6-6 6" />
      <path d="M20 4v16" />
    </>
  ),
  terima: <path d="M5 12l5 5 9-10" />,
  perpanjang: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  batalkan: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M5.6 5.6l12.8 12.8" />
    </>
  ),
  hapus: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  export: <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />,
  peringatan: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4M12 16h.01" />
    </>
  ),
  blacklist: <path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" />,
  keluar: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
  gabung: (
    <>
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M6 9v6" />
      <path d="M18 9a6 6 0 0 0-6-6" />
      <path d="M18 9v6" />
    </>
  ),
};

export default function NotificationProvider({ children }) {
  const [toast, setToast] = useState(null);
  const [confirmData, setConfirmData] = useState(null);

  const notify = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    const handler = (e) => notify(e.detail || "Gagal menyimpan data.", "error");
    window.addEventListener("dataError", handler);
    return () => window.removeEventListener("dataError", handler);
  }, [notify]);

  // options.icon = kunci ICO (lihat peta di atas); options.icon kosong -> "peringatan".
  const confirmAsync = useCallback((message, options = {}) => {
    return new Promise((resolve) => {
      setConfirmData({
        message,
        icon: options.icon,
        onYes: () => {
          setConfirmData(null);
          resolve(true);
        },
        onNo: () => {
          setConfirmData(null);
          resolve(false);
        },
      });
    });
  }, []);

  const confirmChoice = useCallback((message, choices, options = {}) => {
    return new Promise((resolve) => {
      setConfirmData({
        message,
        choices,
        icon: options.icon,
        onChoice: (value) => {
          setConfirmData(null);
          resolve(value);
        },
        onNo: () => {
          setConfirmData(null);
          resolve(null);
        },
      });
    });
  }, []);

  const toastVariants = {
    success:
      "bg-[var(--color-success-soft)] border-[var(--color-success)] text-[var(--color-success-text)]",
    error:
      "bg-[var(--color-danger-soft)] border-[var(--color-danger)] text-[var(--color-danger-text)]",
    info:
      "bg-[var(--color-info-soft)] border-[var(--color-info)] text-[var(--color-info-text)]",
    warning:
      "bg-[var(--color-warning-soft)] border-[var(--color-warning)] text-[var(--color-warning-text)]",
  };

  // Gaya tombol dialog sesuai prototipe: tinggi 36px, sudut 8px, teks 13px.
  const btnBase =
    "inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg px-[18px] text-[13px] font-semibold transition-colors";
  const btnPrimary = `${btnBase} bg-[var(--text-primary)] text-[var(--bg-surface)] hover:opacity-90`;
  const btnSecondary = `${btnBase} border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]`;
  const btnDanger = `${btnBase} bg-[var(--color-danger)] text-white hover:opacity-90`;
  const btnGhost =
    "inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg px-1.5 text-[13px] font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]";

  // Pilih kelas tombol per entri choices: variant > bg (warisan) > primary.
  const kelasPilihan = (c) =>
    c.variant === "secondary"
      ? btnSecondary
      : c.variant === "danger"
        ? btnDanger
        : c.bg
          ? `${btnBase} ${c.bg}`
          : btnPrimary;

  return (
    <NotificationContext.Provider
      value={{ notify, confirm: confirmAsync, confirmChoice }}
    >
      {children}

      {/* Toast & popup dikirim lewat portal ke <body> — menutupi SELURUH viewport
          (termasuk navbar/sidebar), tidak terjebak stacking context halaman */}
      {typeof document !== "undefined" &&
        createPortal(
          <>
            {toast && (
              <div
                onClick={() => setToast(null)}
                className={`fixed top-4 right-4 z-[10000] flex w-[calc(100vw-2rem)] max-w-[380px] flex-col gap-2 break-words cursor-pointer rounded-md border px-[18px] py-3 text-[13.5px] font-bold shadow-lg animate-[rpToastIn_0.3s_ease-out_both] ${toastVariants[toast.type] || toastVariants.success}`}
              >
                {toast.message}
              </div>
            )}
            {confirmData && (
              <div
                onClick={confirmData.onNo}
                className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  role="dialog"
                  aria-modal="true"
                  className="flex max-h-[90vh] w-full max-w-[440px] flex-col items-center rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-7 pb-5 text-center shadow-2xl animate-[rpModalPop_0.25s_cubic-bezier(0.22,1,0.36,1)_both]"
                >
                  <span className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="h-5 w-5"
                    >
                      {ICO[confirmData.icon] || ICO.peringatan}
                    </svg>
                  </span>
                  <p className="whitespace-pre-line text-base font-bold leading-snug text-[var(--text-primary)]">
                    {confirmData.message}
                  </p>
                  <div className="mt-6 flex w-full items-center justify-end gap-2">
                    <button onClick={confirmData.onNo} className={btnGhost}>
                      Batal
                    </button>
                    {confirmData.choices ? (
                      confirmData.choices.map((c, i) => (
                        <button
                          key={i}
                          onClick={() => confirmData.onChoice(c.value)}
                          className={kelasPilihan(c)}
                        >
                          {c.label}
                        </button>
                      ))
                    ) : (
                      <button onClick={confirmData.onYes} className={btnPrimary}>
                        Ya
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>,
          document.body,
        )}
    </NotificationContext.Provider>
  );
}
