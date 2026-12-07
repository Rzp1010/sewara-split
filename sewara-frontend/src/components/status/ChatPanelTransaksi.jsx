"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getChatMessages, kirimChat, tandaiChatDibaca } from "@/lib/db";
import { formatJam } from "@/app/dashboard/status/utils";
import { BTN_PRIMARY } from "@/app/dashboard/status/constants";

// Panel chat internal per invoice. State + polling milik komponen ini;
// induk hanya tahu transaksi yang dibuka dan badge belum dibaca.
export default function ChatPanelTransaksi({ trx, onClose, onRead, belumDibaca = 0, userId }) {
  const [pesan, setPesan] = useState([]);
  const [isi, setIsi] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const boxRef = useRef(null);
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
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", saatTombol);
    return () => document.removeEventListener("keydown", saatTombol);
  }, [onClose]);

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
              onClick={() => onClose()}
              className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-sm"
            />
            <aside
              role="dialog"
              aria-label={`Chat ${trx.no_invoice}`}
              className="fixed right-0 top-0 z-[9999] flex h-full w-full max-w-[380px] flex-col overflow-hidden border-l border-solid border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl"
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
                  onClick={() => onClose()}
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
                  value={isi}
                  onChange={(e) => setIsi(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      kirim(e);
                    }
                  }}
                  rows={2}
                  placeholder="Tulis catatan untuk CS lain…"
                  className="flex-1 resize-none rounded-lg border border-solid border-[var(--border-color)] bg-[var(--bg-body)] px-3 py-2 text-[13px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-blue)]/40"
                />
                <button
                  type="submit"
                  disabled={busy || !isi.trim()}
                  className={`${BTN_PRIMARY} shrink-0`}
                >
                  {busy ? "…" : "Kirim"}
                </button>
              </form>
            </aside>
          </>,
    document.body,
  );
}
