"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getChatMessages, kirimChat, tandaiChatDibaca } from "@/features/transactions/api";
import { formatJam } from "@/features/status/lib/tampilan";
import { BTN_PRIMARY } from "@/features/status/lib/constants";

// Durasi animasi drawer; sinkron dengan duration-200 di bawah.
const MS_ANIM = 240;

// Panel chat internal per invoice. State + polling milik komponen ini;
// induk hanya tahu transaksi yang dibuka dan badge belum dibaca.
export default function ChatPanelTransaksi({ trx, onClose, onRead, belumDibaca = 0, userId }) {
  const [pesan, setPesan] = useState([]);
  const [isi, setIsi] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const [tampil, setTampil] = useState(false);
  const menutupRef = useRef(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Animasi masuk: geser dari kanan setelah frame pertama.
  useEffect(() => {
    const raf = requestAnimationFrame(() => setTampil(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Tutup: mainkan animasi keluar dulu, baru unmount.
  const tutup = useCallback(() => {
    if (menutupRef.current) return;
    menutupRef.current = true;
    setTampil(false);
    window.setTimeout(() => onCloseRef.current(), MS_ANIM);
  }, []);
  // Snapshot jumlah belum dibaca saat panel dibuka; badge induk langsung
  // dinolkan sesudah dibaca, jadi sekat tidak boleh ikut berubah.
  const [sekatDari] = useState(belumDibaca);

  let sekatIndex = -1;
  if (sekatDari > 0 && userId) {
    let jumlah = 0;
    for (let i = pesan.length - 1; i >= 0; i--) {
      if (pesan[i].authorId !== userId && ++jumlah === sekatDari) {
        sekatIndex = i;
        break;
      }
    }
  }

  // Poll 10 detik.
  useEffect(() => {
    let hidup = true;
    const muat = async () => {
      try {
        const data = await getChatMessages({ trxId: trx.id, limit: 200 });
        if (!hidup) return;
        // Gabung by id: pesan yang baru dikirim (belum masuk snapshot poll)
        // tidak terhapus saat respons poll telat datang.
        setPesan((prev) => {
          const ada = new Set(data.map((m) => m.id));
          const ekstra = prev.filter((m) => !ada.has(m.id));
          // ponytail: ekstra selalu pesan terbaru (kirim lokal); dgn >200 pesan
          // window bisa memotong yang lama. Naikkan limit kalau perlu.
          return ekstra.length ? [...data, ...ekstra] : data;
        });
        setError("");
      } catch (e) {
        if (hidup) setError(e.message || "Gagal memuat chat");
      } finally {
        if (hidup) setLoading(false);
      }
    };
    muat();
    const timer = setInterval(muat, 10000);
    return () => {
      hidup = false;
      clearInterval(timer);
    };
  }, [trx.id]);

  // Tandai baca saat panel dibuka DAN setiap pesan terbaru berubah, supaya
  // pesan yang masuk selagi panel terbuka ikut memadamkan badge induk.
  const lastId = pesan.length ? pesan[pesan.length - 1].id : null;
  useEffect(() => {
    tandaiChatDibaca({ trxId: trx.id })
      .then(() => onRead?.(trx.id))
      .catch(() => {});
  }, [trx.id, lastId, onRead]);

  useEffect(() => {
    const saatTombol = (e) => {
      if (e.key === "Escape") tutup();
    };
    document.addEventListener("keydown", saatTombol);
    return () => document.removeEventListener("keydown", saatTombol);
  }, [tutup]);

  // Pesan urut lama -> baru, jadi gulir selalu ke bawah setiap thread berubah.
  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [pesan]);

  const kirim = async (e) => {
    e.preventDefault();
    const teks = isi.trim();
    if (!teks || busy) return;
    setBusy(true);
    try {
      const baru = await kirimChat({ trxId: trx.id, pesan: teks });
      setIsi("");
      if (inputRef.current) inputRef.current.style.height = "";
      setError("");
      if (baru) setPesan((p) => (p.some((m) => m.id === baru.id) ? p : [...p, baru]));
    } catch (err) {
      setError(err.message || "Gagal mengirim pesan");
    } finally {
      setBusy(false);
    }
  };

  if (typeof document === "undefined") return null;
  return createPortal(
              <>
            <div
              onClick={() => tutup()}
              style={{ opacity: tampil ? 1 : 0 }}
              className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-sm transition-opacity duration-200 ease-out"
            />
            <aside
              role="dialog"
              aria-label={`Chat ${trx.no_invoice}`}
              style={{ transform: tampil ? "translateX(0)" : "translateX(100%)" }}
              className="ui-v2 fixed right-0 top-0 z-[9999] flex h-full w-full max-w-[380px] flex-col overflow-hidden border-l border-solid border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl transition-transform duration-200 ease-out"
            >
              <div className="flex items-start justify-between gap-2 border-b border-solid border-[var(--border-color)] px-4 py-3">
                <div className="min-w-0">
                  <p className="mb-0 font-mono text-[11px] text-[var(--text-secondary)]">
                    {trx.no_invoice}
                  </p>
                  <p className="mb-0 truncate text-sm font-bold text-[var(--text-primary)]">
                    {trx.penyewa}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => tutup()}
                  aria-label="Tutup chat"
                  className="h-7 w-7 shrink-0 rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                >
                  &times;
                </button>
              </div>
              <div ref={boxRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
                {loading && pesan.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    Memuat chat…
                  </p>
                ) : pesan.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">Belum ada pesan untuk invoice ini.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {pesan.map((m, index) => {
                      const sendiri = Boolean(userId) && m.authorId === userId;
                      return (
                        <div key={m.id}>
                          {sekatIndex >= 0 && index === sekatIndex && (
                            <div className="flex items-center gap-2 py-1 text-[10px] font-semibold text-[var(--color-danger-text)]">
                              <span className="h-px flex-1 bg-[var(--color-danger-soft)]" />
                              Belum dibaca
                              <span className="h-px flex-1 bg-[var(--color-danger-soft)]" />
                            </div>
                          )}
                        <div
                          key={m.id}
                          className={`flex flex-col ${sendiri ? "items-end" : "items-start"}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-lg px-3 py-2 text-[13px] text-[var(--text-primary)] ${
                              sendiri
                                ? "bg-[var(--color-primary-soft,#e0e7ff)]"
                                : "bg-[var(--bg-subtle)]"
                            }`}
                          >
                            <p className="mb-0 whitespace-pre-wrap break-words">
                              {m.pesan}
                            </p>
                          </div>
                          <span className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                            {m.authorNama || "-"} · {formatJam(m.createdAt)}
                          </span>
                        </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              {error && (
                <p className="mb-0 px-4 pb-2 text-xs text-[var(--color-danger-text,#dc2626)]">
                  {error}
                </p>
              )}
              <form
                onSubmit={kirim}
                className="flex items-end gap-2 border-t border-solid border-[var(--border-color)] px-4 py-3"
              >
                <textarea
                  ref={inputRef}
                  value={isi}
                  onChange={(e) => setIsi(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      kirim(e);
                    }
                  }}
                  onInput={(e) => {
                    // Auto-grow sampai max-h (96px) lalu scroll.
                    const el = e.currentTarget;
                    el.style.height = "auto";
                    el.style.height = Math.min(el.scrollHeight, 96) + "px";
                  }}
                  rows={1}
                  placeholder="Tulis catatan untuk CS lain…"
                  className="flex-1 resize-none overflow-y-auto rounded-lg border border-solid border-[var(--border-color)] bg-[var(--bg-body)] px-3 py-2 text-[13px] leading-snug text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-blue)]/40"
                />
                <button
                  type="submit"
                  disabled={busy || !isi.trim()}
                  aria-label="Kirim pesan"
                  title="Kirim pesan"
                  className={`${BTN_PRIMARY} ui-button--icon ui-button--control shrink-0`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M22 2 11 13" />
                    <path d="M22 2 15 22l-4-9-9-4 20-7Z" />
                  </svg>
                </button>
              </form>
            </aside>
          </>,
    document.body,
  );
}
