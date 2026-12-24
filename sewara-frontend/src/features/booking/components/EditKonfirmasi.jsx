"use client";

import { createPortal } from "react-dom";
import { formatRupiah } from "@/lib/format";

export default function EditKonfirmasi({
  konfirmasiEdit,
  setKonfirmasiEdit,
  loading,
  trx,
  pembayaranTercatat,
  konfirmasiSimpanEdit,
}) {
  return createPortal(
    <div
      onClick={() => !loading && setKonfirmasiEdit(null)}
      className="ui-v2 fixed inset-0 z-[10001] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-edit-title"
        onClick={(e) => e.stopPropagation()}
        className="ui-edit-booking"
      >
        <div className="ui-edit-booking__head">
          <div className="ui-edit-booking__who">
            <span id="confirm-edit-title" className="ui-edit-booking__name">
              Konfirmasi perubahan
            </span>
            <span className="ui-edit-booking__inv">{trx.no_invoice}</span>
          </div>
        </div>
        <div className="ui-edit-booking__cbody">
          {konfirmasiEdit.perubahan.map((grup, gi) => (
            <div key={`${grup.grup}-${gi}`} className="ui-edit-booking__cgrp">
              <div className="ui-edit-booking__cgt">{grup.grup}</div>
              {grup.baris.map(([label, lama, baru], ri) => (
                <div key={`${label}-${ri}`} className="ui-edit-booking__crow">
                  <span className="ui-edit-booking__ck">{label}</span>
                  <span className="ui-edit-booking__cv">
                    <s>{lama}</s> → <b>{baru}</b>
                  </span>
                </div>
              ))}
            </div>
          ))}
          <div className="ui-edit-booking__cnote">
            Pembayaran tercatat {formatRupiah(pembayaranTercatat)} tidak berubah.
            Perubahan dicatat di log aktivitas.
          </div>
        </div>
        <div className="ui-edit-booking__foot">
          <span />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={Boolean(loading)}
              onClick={() => setKonfirmasiEdit(null)}
              className="ui-button ui-button--secondary"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={Boolean(loading)}
              onClick={konfirmasiSimpanEdit}
              className="ui-button ui-button--primary"
            >
              {loading ? "Menyimpan..." : "Konfirmasi simpan"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
