"use client";

import { createPortal } from "react-dom";
import { formatRupiah, formatAngkaInput } from "@/lib/format";
import { hitungPembayaran } from "@/features/transactions/lib/hitung";
import BuktiDropzone from "@/components/BuktiDropzone";
import { BTN_PORTAL, BTN_GHOST, BTN_PRIMARY } from "@/features/status/lib/constants";

export default function ModalBayarTransaksi({
  trx,
  onClose,
  jumlah,
  setJumlah,
  metode,
  setMetode,
  catatan,
  setCatatan,
  bukti,
  setBukti,
  onSimpan,
}) {
  if (typeof document === "undefined") return null;
  const pay = hitungPembayaran(trx);
  const over = (parseFloat(jumlah) || 0) > pay.sisa;
  return createPortal(
              <div
                onClick={() => onClose()}
                className={`${BTN_PORTAL} ui-modal-overlay`}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 shadow-xl"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Catat Pembayaran</h3>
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
                      — {trx.penyewa}
                    </p>
                    <div
                      className="mb-4 grid grid-cols-3 gap-2 rounded-md bg-[var(--bg-inset)] p-3 text-center"
                    >
                      <div>
                        <p
                          className="text-[var(--text-secondary)] mb-0 text-[10px]"
                        >
                          Tagihan
                        </p>
                        <p className="text-[13px] font-bold mb-0">
                          {formatRupiah(pay.total)}
                        </p>
                      </div>
                      <div>
                        <p
                          className="text-[var(--text-secondary)] mb-0 text-[10px]"
                        >
                          Dibayar
                        </p>
                        <p
                          className="text-[13px] font-bold mb-0 text-[var(--brand-success)]"
                        >
                          {formatRupiah(pay.dibayar)}
                        </p>
                      </div>
                      <div>
                        <p
                          className="text-[var(--text-secondary)] mb-0 text-[10px]"
                        >
                          Sisa
                        </p>
                        <p className="text-[13px] font-bold text-red-600 mb-0">
                          {formatRupiah(pay.sisa)}
                        </p>
                      </div>
                    </div>
                    <label className="block text-sm font-medium">
                      Jumlah Bayar
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={formatAngkaInput(jumlah)}
                      onChange={(e) =>
                        setJumlah(e.target.value.replace(/\D/g, ""))
                      }
                      autoFocus
                      placeholder="0"
                      className="w-full rounded border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-lg font-bold mt-2"
                    />
                    <div
                      className="grid grid-cols-1 sm:grid-cols-2 mt-3 gap-3"
                    >
                      <div>
                        <label className="block text-sm font-medium">
                          Metode
                        </label>
                        <select
                          value={metode}
                          onChange={(e) => setMetode(e.target.value)}
                          className="ui-control mt-2"
                        >
                          <option>Tunai</option>
                          <option>Transfer</option>
                          <option>QRIS</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium">
                          Catatan
                        </label>
                        <input
                          value={catatan}
                          onChange={(e) => setCatatan(e.target.value)}
                          placeholder="opsional"
                          className="ui-control mt-2"
                        />
                      </div>
                    </div>
                    {over && (
                      <div
                        className="text-[13px] mt-3 rounded-md bg-[var(--color-success-soft)] p-3"
                      >
                        <p
                          className="font-bold mb-0 text-[var(--brand-success)]"
                        >
                          Kelebihan bayar:{" "}
                          {formatRupiah(
                            (parseFloat(jumlah) || 0) - pay.sisa,
                          )}
                        </p>
                        <p
                          className="text-xs mb-0 text-[var(--brand-success)]"
                        >
                          Kembalian diberikan ke penyewa.
                        </p>
                      </div>
                    )}
                    {(parseFloat(jumlah) || 0) > 0 && (
                    <div className="mt-3">
                      <label className="block text-sm font-medium mb-2">
                        Bukti Bayar (opsional)
                      </label>
                      <BuktiDropzone
                        value={bukti}
                        onChange={setBukti}
                        compact
                      />
                    </div>
                    )}
                    <div className="flex items-center gap-2 mt-4">
                      <button
                        onClick={() => onClose()}
                        className={`${BTN_GHOST} flex-1 min-w-0`}
                      >
                        Batal
                      </button>
                      <button
                        onClick={onSimpan}
                        className={`${BTN_PRIMARY} flex-1 min-w-0`}
                      >
                        Simpan Bayar
                      </button>
                    </div>
                  </div>
                </div>
              </div>,

    document.body,
  );
}
