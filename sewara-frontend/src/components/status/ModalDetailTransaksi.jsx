"use client";

import { createPortal } from "react-dom";
import { formatRupiah, formatTanggal, hitungPembayaran, formatJaminan } from "@/lib/utils";
import { ROLE_OWNER, ROLE_SUPERADMIN } from "@/lib/role";
import { statusBadge } from "@/app/dashboard/status/utils";
import { BTN_PORTAL, BTN_GHOST, LABEL_AKSI } from "@/app/dashboard/status/constants";

export default function ModalDetailTransaksi({
  trx,
  onClose,
  userRole,
  onEditBayar,
  onHapusBayar,
}) {
  if (typeof document === "undefined") return null;
  const t = trx;
  return createPortal(
    <div
                onClick={() => onClose()}
                className={`${BTN_PORTAL} ui-modal-overlay`}
              >
                <div
                  className="flex min-h-full items-center justify-center p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="relative flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border-2 border-solid border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl"
                  >
                    <div className="mb-4 flex items-center justify-between px-6 pt-6">
                      <h3 className="text-lg font-semibold">
                        Detail Transaksi
                      </h3>
                      <button
                        onClick={() => onClose()}
                        aria-label="Tutup"
                        className={`${BTN_GHOST} text-xl`}
                      >
                        &times;
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto px-6">
                      <div className="flex items-center gap-4 mb-3 bg-[var(--bg-subtle)] rounded-lg p-3">
                        <span className="font-semibold">{t.no_invoice}</span>
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ${statusBadge(t.status)}`}
                        >
                          {t.status}
                        </span>
                      </div>
                      <div
                        className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2"
                      >
                        <div className="bg-[var(--bg-subtle)] rounded-lg p-3">
                          <p className="font-semibold mb-2">
                            Identitas Penyewa
                          </p>
                          <p
                            className="text-[13px] text-[var(--text-primary)] mb-0 break-words"
                          >
                            Nama: <strong>{t.penyewa}</strong>
                          </p>
                          <p className="text-[13px] text-[var(--text-primary)] mb-0">
                            HP: {t.hp_penyewa || "-"}
                          </p>
                          <p
                            className="text-[13px] text-[var(--text-primary)] mb-0 break-words"
                          >
                            Alamat: {t.alamat_penyewa || "-"}
                          </p>
                          <p className="text-[13px] text-[var(--text-primary)] mb-0">
                            Jaminan: {formatJaminan(t.jaminan_sewa)}
                          </p>
                        </div>
                        <div className="bg-[var(--bg-subtle)] rounded-lg p-3">
                          <p className="font-semibold mb-2">Jadwal</p>
                          <p className="text-[13px] text-[var(--text-primary)] mb-0">
                            Ambil (rencana):{" "}
                            {formatTanggal(t.waktu_ambil_rencana)}
                          </p>
                          <p className="text-[13px] text-[var(--text-primary)] mb-0">
                            Kembali (rencana):{" "}
                            {formatTanggal(t.waktu_kembali_rencana)}
                          </p>
                          <p className="text-[13px] text-[var(--text-primary)] mb-0">
                            Ambil (aktual):{" "}
                            {formatTanggal(t.waktu_ambil_aktual)}
                          </p>
                          <p className="text-[13px] text-[var(--text-primary)] mb-0">
                            Kembali (aktual):{" "}
                            {formatTanggal(t.waktu_kembali_aktual)}
                          </p>
                          <p className="text-[13px] text-[var(--text-primary)] mb-0">
                            Durasi: {t.durasi_teks || "-"}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 rounded-xl border-2 border-solid border-[var(--border-color)] overflow-x-auto">
                        <p className="font-semibold mb-2 px-3 pt-3">Barang</p>
                        <table className="w-full min-w-[720px] border-collapse text-sm">
                          <thead className="bg-[var(--bg-subtle)] text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                            <tr>
                              <th className="px-4 py-3 text-left">
                                Nama Barang
                              </th>
                              <th className="px-4 py-3 text-center">Qty</th>
                              <th className="px-4 py-3 text-left">
                                S/N / Komponen
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {(t.items || []).map((i, idx) => (
                              <tr
                                key={idx}
                                className="bg-[var(--bg-surface)] even:bg-[var(--bg-subtle)]"
                              >
                                <td className="px-4 py-3 align-middle font-semibold">
                                  {i.ref?.nama ?? "(barang tidak ditemukan)"}
                                </td>
                                <td className="px-4 py-3 align-middle text-center text-[var(--text-primary)]">
                                  {i.qty}x
                                </td>
                                <td className="px-4 py-3 align-middle text-[var(--text-primary)]">
                                  {i.ref?.jenis === "satuan" ? (
                                    <span
                                      className="text-xs font-mono"
                                    >
                                      {i.sn}
                                    </span>
                                  ) : (
                                    <div className="flex flex-col gap-1">
                                      {(i.assignedSNs || []).map((a, ai) => (
                                        <div key={ai}>
                                          <span className="font-semibold">
                                            {a.nama}:
                                          </span>{" "}
                                          <span className="text-xs font-mono">
                                            {a.sns.join(", ")}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 mt-3 gap-3 bg-[var(--bg-subtle)] rounded-lg p-3">
                        <p
                          className="text-[13px] text-[var(--text-primary)] mb-0 break-words"
                        >
                          Biaya Dasar:{" "}
                          <strong>{formatRupiah(t.biaya || 0)}</strong>
                        </p>
                        <p
                          className="text-[13px] text-[var(--text-primary)] mb-0 break-words"
                        >
                          Denda: <strong>{formatRupiah(t.denda || 0)}</strong>
                        </p>
                        <p
                          className="text-[13px] font-bold mb-0 break-words"
                        >
                          Total: {formatRupiah(t.total_akhir || 0)}
                        </p>
                      </div>
                      {(() => {
                        const pay = hitungPembayaran(t);
                        const cls =
                          pay.status === "Lunas"
                            ? "bg-[var(--brand-success)] text-white"
                            : pay.status === "DP"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-[var(--brand-danger)] text-white";
                        return (
                          <div className="mt-3 bg-[var(--bg-subtle)] rounded-lg p-3">
                            <div className="flex items-center justify-between mb-2">
                              <p className="font-semibold mb-0">Pembayaran</p>
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}
                              >
                                {pay.label}
                              </span>
                            </div>
                            <div
                              className="flex-wrap gap-2 text-[13px] mb-2 min-w-0"
                            >
                              <p
                                className="text-[var(--text-primary)] mb-0 break-words"
                              >
                                Dibayar:{" "}
                                <strong className="text-[var(--brand-success)]">
                                  {formatRupiah(pay.dibayar)}
                                </strong>
                              </p>
                              <p
                                className="text-[var(--text-primary)] mb-0 break-words"
                              >
                                Sisa:{" "}
                                <strong className="text-red-600">
                                  {formatRupiah(pay.sisa)}
                                </strong>
                              </p>
                              {pay.kembalian > 0 && (
                                <p
                                  className="text-[var(--text-secondary)] mb-0 break-words"
                                >
                                  Kembalian:{" "}
                                  <strong className="text-[var(--brand-success)]">
                                    {formatRupiah(pay.kembalian)}
                                  </strong>
                                </p>
                              )}
                            </div>
                            <div className="flex flex-col gap-1">
                              {(t.pembayaran?.riwayatBayar || []).length ===
                                0 && (
                                <p
                                  className="text-xs text-[var(--text-secondary)] mb-0 italic"
                                >
                                  Belum ada pembayaran dicatat.
                                </p>
                              )}
                              {(t.pembayaran?.riwayatBayar || []).map(
                                (b, bi) => (
                                  <div
                                    key={bi}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                                  >
                                    <span className="break-words">
                                      <strong>{formatRupiah(b.jumlah)}</strong>{" "}
                                      • {b.metode}
                                    </span>
                                    <span
                                      className="text-[var(--text-secondary)] break-words"
                                    >
                                      {formatTanggal(b.tgl)}
                                      {b.catatan ? ` — ${b.catatan}` : ""}
                                    </span>
                                    {(userRole === ROLE_OWNER ||
                                      userRole === ROLE_SUPERADMIN) && (
                                      <span className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => onEditBayar(bi)}
                                          aria-label={`Edit pembayaran ${formatRupiah(b.jumlah)}`}
                                          className="ui-status-link"
                                        >
                                          Edit
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onHapusBayar(bi)}
                                          aria-label={`Hapus pembayaran ${formatRupiah(b.jumlah)}`}
                                          className="ui-status-link ui-status-link--danger"
                                        >
                                          Hapus
                                        </button>
                                      </span>
                                    )}
                                  </div>
                                ),
                              )}
                            </div>
                          </div>
                        );
                      })()}
                      <div className="mt-3 bg-[var(--bg-subtle)] rounded-lg p-3">
                        <p className="font-semibold mb-2">Riwayat Pelayan</p>
                        {(t.riwayatDilayani || []).length === 0 && (
                          <p
                            className="text-xs text-[var(--text-secondary)] mb-0 italic"
                          >
                            Belum ada riwayat.
                          </p>
                        )}
                        <div className="flex flex-col gap-1">
                          {(t.riwayatDilayani || []).map((r, ri) => (
                            <div
                              key={ri}
                              className="flex items-center justify-between gap-2 rounded-lg border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                            >
                              <span className="break-words">
                                <strong>{LABEL_AKSI[r.aksi] || r.aksi}</strong>{" "}
                                • {r.nama}
                              </span>
                              <span
                                className="text-[var(--text-secondary)] break-words"
                              >
                                {formatTanggal(r.tgl)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="flex justify-stretch gap-2 border-t border-[var(--border-color)] px-6 pb-6 pt-4">
                      <button
                        onClick={() => {
                          onClose();
                        }}
                        className={`${BTN_GHOST} w-full`}
                      >
                        Tutup
                      </button>
                    </div>
                  </div>
                </div>
              </div>,

    document.body,
  );
}
