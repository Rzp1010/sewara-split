"use client";

import { formatTanggal } from "@/lib/format";
import { hitungPembayaran } from "@/features/transactions/lib/hitung";
import PencarianAdaptif from "@/components/ui/PencarianAdaptif";
import {
  kelasStatusBooking,
  kelasPembayaranBooking,
} from "@/features/booking/lib/tampilan";

export default function JadwalAktif({
  jadwalAktif,
  cariJadwal,
  setCariJadwal,
  onEdit,
  onInvoice,
}) {
  const { isCari, tampil, total } = jadwalAktif;
  return (
    <div className="ui-booking-scope ui-booking-schedule lg:sticky lg:top-6 lg:max-h-[calc(100vh-6rem)] lg:self-start">
      <div className="ui-booking-schedule__body">
        <div className="ui-booking-schedule__header">
          <div className="ui-booking-schedule__header-row">
            <h3 className="ui-booking-schedule__title whitespace-nowrap">Jadwal aktif <span className="ui-booking-schedule__count">{total}</span></h3>
            <PencarianAdaptif
              value={cariJadwal}
              onChange={setCariJadwal}
              placeholder="Cari penyewa"
            />
          </div>
        </div>
        <div className="ui-booking-schedule__list">
          {total === 0 ? (
            <div className="ui-booking-schedule__hint">
              Tidak ada jadwal aktif.
            </div>
          ) : (
            <>
              {tampil.map((t) => (
                <div key={t.id} className="ui-booking-schedule__row">
                  <div className="ui-booking-schedule__row-head">
                    <div className="ui-booking-schedule__identity">
                      <span className="ui-booking-schedule__name" title={t.penyewa}>{t.penyewa}</span>
                      <span className="ui-booking-schedule__separator" aria-hidden="true">•</span>
                      <span className="ui-booking-schedule__invoice">{t.no_invoice}</span>
                    </div>
                    <span className={`ui-booking-badge ${kelasStatusBooking[t.status] || "ui-booking-badge--neutral"}`}>
                      {t.status}
                    </span>
                  </div>
                  <div className={`ui-booking-schedule__time ${t.status === "Disewa" && t.waktu_kembali_rencana && new Date(t.waktu_kembali_rencana) < new Date() ? "ui-booking-schedule__time--late" : ""}`}>
                    {t.status === "Disewa" ? "Kembali" : "Ambil"}{" "}
                    <strong>{formatTanggal(t.status === "Disewa" ? t.waktu_kembali_rencana : t.waktu_ambil_rencana)}</strong>
                  </div>
                  <div className="ui-booking-schedule__items">
                    {(t.items || []).map((i, idx) => (
                      <div key={idx} className="ui-booking-schedule__item">
                        <span className="ui-booking-schedule__separator" aria-hidden="true">-</span>
                        <span className="min-w-0 truncate">{i.ref?.nama ?? "(barang tidak ditemukan)"}{i.ref?.jenis === "satuan" && i.sn ? ` [${i.sn}]` : ""}</span>
                        <span className="ui-booking-schedule__item-qty">{i.qty} unit</span>
                      </div>
                    ))}
                  </div>
                  {(() => {
                    const pay = hitungPembayaran(t);
                    return (
                      <div className="ui-booking-schedule__actions">
                        <span className={`ui-booking-schedule__payment ${kelasPembayaranBooking[pay.status] || "ui-booking-badge--neutral"}`}>
                          {pay.status === "Belum Bayar" ? "Belum bayar" : pay.label}
                        </span>
                        <div className="ui-booking-schedule__buttons">
                          <button
                            type="button"
                            onClick={() => onEdit(t)}
                            className="ui-button ui-button--secondary ui-booking-schedule__button"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onInvoice(t)}
                            className="ui-button ui-button--secondary ui-booking-schedule__button"
                          >
                            Invoice
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ))}
              {!isCari && total > 50 && (
                <div className="ui-booking-schedule__footer">
                  +{total - 50} jadwal lainnya — gunakan pencarian di atas
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
