"use client";

import { createPortal } from "react-dom";
import { opsiKondisi } from "@/lib/utils";
import { inisialSN, ringkasKondisi } from "@/app/dashboard/status/utils";
import { BTN_PORTAL, BTN_GHOST, BTN_PRIMARY, labelKondisi } from "@/app/dashboard/status/constants";

export default function ModalKondisiBarang({ modal, setModal, onSubmit, userRole }) {
  if (typeof document === "undefined") return null;
  return createPortal(
              <div
            className={`${BTN_PORTAL} ui-modal-overlay`}
          >
            <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg bg-[var(--bg-surface)] shadow-2xl">
              <div className="flex items-center justify-between border-b border-[var(--border-color)] p-6">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                    Kondisi Unit
                  </h2>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {modal.judul}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    modal.resolve(null);
                    setModal(null);
                  }}
                  className="border-0 bg-transparent text-[var(--text-secondary)] transition-colors hover:text-[var(--text-secondary)]"
                  aria-label="Tutup"
                >
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
              <div className="max-h-[60vh] flex-1 overflow-y-auto p-6">
                <p className="mb-6 text-sm text-[var(--text-secondary)]">
                  Catat kondisi tiap unit saat barang kembali.
                </p>
                <div className="space-y-4">
                  {modal.entries.map((e, i) => (
                    <div
                      key={`${e.idBarang}-${e.sn}`}
                      className="rounded-lg border border-[var(--border-color)] p-4 transition hover:bg-[var(--bg-subtle)]"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex flex-1 items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-100">
                            <span className="text-sm font-semibold text-indigo-600">
                              {inisialSN(e.sn)}
                            </span>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-[var(--text-secondary)]">
                              {e.nama}
                            </p>
                            <p className="text-xs text-[var(--text-secondary)]">
                              Serial: {e.sn}
                            </p>
                          </div>
                        </div>
                        <div className="w-32">
                          <select
                            value={e.kondisi}
                            onChange={(ev) => {
                              const entries = [...modal.entries];
                              entries[i] = { ...e, kondisi: ev.target.value };
                              setModal({ ...modal, entries });
                            }}
                            className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            {opsiKondisi(userRole).map((o) => (
                              <option key={o.value} value={o.value}>
                                {labelKondisi(o)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      {e.kondisi === "bermasalah" && (
                        <input
                          value={e.catatan}
                          onChange={(ev) => {
                            const entries = [...modal.entries];
                            entries[i] = { ...e, catatan: ev.target.value };
                            setModal({ ...modal, entries });
                          }}
                          placeholder="Catatan masalah (wajib)..."
                          className="mt-2 w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      )}
                    </div>
                  ))}
                </div>
                {(() => {
                  const r = ringkasKondisi(modal.entries);
                  return (
                    <div className="mt-6 rounded-lg border border-[var(--color-primary-soft,rgba(79,70,229,0.1))] bg-[var(--color-primary-soft,rgba(79,70,229,0.1))] p-4">
                      <p className="mb-3 text-xs font-semibold text-[var(--color-primary-soft-text,#4338ca)]">
                        Ringkasan Kondisi
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="text-center">
                          <p className="mb-1 text-xs text-indigo-700">Baik</p>
                          <p className="text-lg font-bold text-green-600">
                            {r.baik}
                          </p>
                        </div>
                        <div className="text-center">
                          <p className="mb-1 text-xs text-indigo-700">
                            Bermasalah
                          </p>
                          <p className="text-lg font-bold text-yellow-600">
                            {r.bermasalah}
                          </p>
                        </div>
                        <div className="text-center">
                          <p className="mb-1 text-xs text-indigo-700">
                            Maintenance
                          </p>
                          <p className="text-lg font-bold text-orange-600">
                            {r.maintenance}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="flex gap-3 border-t border-[var(--border-color)] bg-[var(--bg-subtle)] px-6 py-4">
                <button
                  type="button"
                  onClick={() => {
                    modal.resolve(null);
                    setModal(null);
                  }}
                  className={`${BTN_GHOST} flex-1`}
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={onSubmit}
                  className={`${BTN_PRIMARY} flex-1`}
                >
                  Lanjut Simpan
                </button>
              </div>
            </div>
          </div>,
    document.body,
  );
}
