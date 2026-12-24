"use client";

import { formatRupiah } from "@/lib/format";
import { getFITUR } from "@/lib/features";

export default function EditTabPembayaran({
  trx,
  subtotalEdit,
  diskonCustomTipe,
  setDiskonCustomTipe,
  setDiskonCustomDirty,
  diskonCustomInput,
  setDiskonCustomInput,
  diskonCustomNilai,
  potonganCustom,
  kodePromoEdit,
  promoFormTerbuka,
  setPromoFormTerbuka,
  setPromoErrorEdit,
  kodePromoInput,
  setKodePromoInput,
  terapkanPromoEdit,
  promoErrorEdit,
  promoTerpilih,
  potonganPromo,
  hapusPromoEdit,
  memberDiskonTerpilih,
  aturanDiskon,
  pilihSatu,
  setPilihSatu,
  pembayaranTercatat,
}) {
  return (
    <div className="ui-edit-booking__pane">
      <div className="ui-edit-booking__sum">
        <div className="ui-edit-booking__srow">
          <span className="ui-edit-booking__k">Subtotal</span>
          <span className="ui-edit-booking__v">{formatRupiah(subtotalEdit)}</span>
        </div>

        {getFITUR().memberPromo && (
          <>
            <div className="ui-edit-booking__srow">
              <span className="ui-edit-booking__k">Diskon</span>
              <div className="ui-edit-booking__grp">
                <select
                  value={diskonCustomTipe}
                  aria-label="Tipe diskon"
                  onChange={(e) => {
                    setDiskonCustomDirty(true);
                    setDiskonCustomTipe(e.target.value);
                  }}
                >
                  <option value="Rp">Rp</option>
                  <option value="%">%</option>
                </select>
                <input
                  value={diskonCustomInput}
                  inputMode="numeric"
                  aria-label="Nilai diskon"
                  onChange={(e) => {
                    setDiskonCustomDirty(true);
                    setDiskonCustomInput(e.target.value.replace(/\D/g, ""));
                  }}
                />
              </div>
            </div>
            <div className="ui-edit-booking__srow ui-edit-booking__srow--hint">
              <span className="ui-edit-booking__k"></span>
              <span className="ui-edit-booking__hint">
                {diskonCustomTipe === "%"
                  ? `${diskonCustomNilai}% = potongan ${formatRupiah(potonganCustom)}`
                  : `Potongan ${formatRupiah(potonganCustom)}`}
              </span>
            </div>

            <div className="ui-edit-booking__promo">
              {!kodePromoEdit && !promoFormTerbuka && (
                <button
                  type="button"
                  onClick={() => {
                    setPromoErrorEdit("");
                    setPromoFormTerbuka(true);
                  }}
                  className="ui-edit-booking__promo-add"
                >
                  + Tambah kode promo
                </button>
              )}
              {promoFormTerbuka && !kodePromoEdit && (
                <div className="ui-edit-booking__promo-form">
                  <input
                    className="ui-edit-booking__in"
                    value={kodePromoInput}
                    autoFocus
                    onChange={(e) => setKodePromoInput(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        terapkanPromoEdit();
                      }
                    }}
                    placeholder="Masukkan kode promo"
                  />
                  <button
                    type="button"
                    onClick={terapkanPromoEdit}
                    className="ui-edit-booking__qbtn"
                  >
                    Terapkan
                  </button>
                </div>
              )}
              {promoErrorEdit && (
                <div className="ui-edit-booking__promo-err">{promoErrorEdit}</div>
              )}
              {kodePromoEdit && (
                <div className="ui-edit-booking__promo-chip">
                  <span>{kodePromoEdit}</span>
                  <span className="ui-edit-booking__promo-amt">
                    −{formatRupiah(potonganPromo)}
                  </span>
                  <button
                    type="button"
                    title="Lepas promo"
                    onClick={hapusPromoEdit}
                    className="ui-edit-booking__promo-x"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>

            {Number(trx.diskon?.diskonMember) > 0 && (
              <div className="ui-edit-booking__srow ui-edit-booking__srow--diskon">
                <span className="ui-edit-booking__k">
                  Diskon member
                  {trx.diskon?.memberNama ? ` · ${trx.diskon.memberNama}` : ""}
                  {trx.diskon?.memberPersen ? ` (${trx.diskon.memberPersen}%)` : ""}
                </span>
                <span className="ui-edit-booking__v">
                  −{formatRupiah(Number(trx.diskon?.diskonMember) || 0)}
                </span>
              </div>
            )}

            {aturanDiskon.stack === "satu" && memberDiskonTerpilih && promoTerpilih && (
              <div className="ui-edit-booking__f" style={{ marginTop: 12 }}>
                <span className="ui-edit-booking__l">Sumber diskon</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-pressed={pilihSatu === "member"}
                    onClick={() => setPilihSatu("member")}
                    className="ui-edit-booking__chip"
                  >
                    Pakai member
                  </button>
                  <button
                    type="button"
                    aria-pressed={pilihSatu === "promo"}
                    onClick={() => setPilihSatu("promo")}
                    className="ui-edit-booking__chip"
                  >
                    Pakai promo
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        <div className="ui-edit-booking__srow ui-edit-booking__srow--total">
          <span className="ui-edit-booking__k">Total</span>
          <span className="ui-edit-booking__v">
            {formatRupiah(trx.total_akhir || 0)}
          </span>
        </div>
        <p className="ui-edit-booking__hint" style={{ marginTop: 12 }}>
          Pembayaran tercatat {formatRupiah(pembayaranTercatat)} tidak berubah saat
          mengedit. Total diperbarui setelah Simpan.
        </p>
      </div>
    </div>
  );
}
