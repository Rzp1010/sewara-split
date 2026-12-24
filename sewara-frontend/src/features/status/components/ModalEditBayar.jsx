"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { urlBuktiBayar } from "@/features/transactions/api";
import { formatAngkaInput, formatTanggal } from "@/lib/format";
import BuktiDropzone from "@/components/BuktiDropzone";
import { BTN_PORTAL, BTN_GHOST, BTN_PRIMARY } from "@/features/status/lib/constants";

export default function ModalEditBayar({ trx, entri, onClose, onSimpan }) {
  const [jumlah, setJumlah] = useState(String(entri.jumlah || ""));
  const [metode, setMetode] = useState(entri.metode || "Tunai");
  const [catatan, setCatatan] = useState(entri.catatan || "");
  const [buktiBaru, setBuktiBaru] = useState(null);
  const [hapusBukti, setHapusBukti] = useState(false);
  // Diturunkan, bukan state: preview bukti lama hanya URL dari path entri.
  const buktiLama = entri.bukti ? urlBuktiBayar(entri.bukti) : null;

  const simpan = () =>
    onSimpan({ jumlah, metode, catatan, buktiBaru, hapusBukti });

  if (typeof document === "undefined") return null;
  return createPortal(
                  <div
                onClick={() => onClose()}
                className={`${BTN_PORTAL} ui-modal-overlay`}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative flex max-h-[90vh] w-full max-w-sm flex-col overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 shadow-xl"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Edit Pembayaran</h3>
                    <button
                      onClick={() => onClose()}
                      aria-label="Tutup"
                      className="text-xl"
                    >
                      &times;
                    </button>
                  </div>
                  <div className="p-6">
                    <p className="text-[13px] text-[var(--text-secondary)] mb-3">
                      Invoice:{" "}
                      <strong className="font-mono">
                        {trx.no_invoice}
                      </strong>{" "}
                      — {trx.penyewa} • dicatat {formatTanggal(entri.tgl)}
                    </p>
                    <label className="block text-sm font-medium">Jumlah</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={formatAngkaInput(jumlah)}
                      onChange={(e) =>
                        setJumlah(e.target.value.replace(/\D/g, ""))
                      }
                      className="w-full rounded border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-lg font-bold"
                      autoFocus
                    />
                    <label className="block text-sm font-medium mt-3">
                      Metode
                    </label>
                    <select
                      value={metode}
                      onChange={(e) => setMetode(e.target.value)}
                      className="ui-control"
                    >
                      <option>Tunai</option>
                      <option>Transfer</option>
                      <option>QRIS</option>
                    </select>
                    <label className="block text-sm font-medium mt-3">
                      Catatan
                    </label>
                    <input
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      placeholder="opsional"
                      className="ui-control"
                    />
                    <label className="block text-sm font-medium mt-3 mb-2">
                      Bukti Bayar
                    </label>
                    {hapusBukti && (
                      <p className="text-xs text-[var(--text-secondary)] mb-2">
                        Bukti akan dihapus.{" "}
                        <button
                          type="button"
                          onClick={() => setHapusBukti(false)}
                          className="ui-status-link text-xs"
                        >
                          Batal hapus
                        </button>
                      </p>
                    )}
                    {!hapusBukti && !buktiLama && entri.bukti && (
                      <p className="text-xs text-[var(--text-secondary)] mb-2">Memuat pratinjau...</p>
                    )}
                    <BuktiDropzone
                      value={buktiBaru}
                      onChange={(f) => {
                        setBuktiBaru(f);
                        setHapusBukti(false);
                      }}
                      compact
                      previewUrl={
                        !hapusBukti ? buktiLama : null
                      }
                      onHapusPreview={() => {
                        setHapusBukti(true);
                        setBuktiBaru(null);
                      }}
                    />
                    <div className="flex items-center gap-2 mt-4">
                      <button
                        onClick={() => onClose()}
                        className={`${BTN_GHOST} flex-1 min-w-0`}
                      >
                        Batal
                      </button>
                      <button
                        onClick={simpan}
                        className={`${BTN_PRIMARY} flex-1 min-w-0`}
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                </div>
              </div>,
    document.body,
  );
}
