"use client";

import { formatRupiah } from "@/lib/format";
import { getFITUR } from "@/lib/features";

export default function BagianDiskon({
  hitungDiskon,
  kalkulasi,
  showPromoDiskon,
  setShowPromoDiskon,
  kodePromoInput,
  setKodePromoInput,
  terapkanPromo,
  promoDipilih,
  setPromoDipilih,
  setPilihSatu,
  diskonCustomInput,
  setDiskonCustomInput,
  diskonCustomTipe,
  setDiskonCustomTipe,
  aturanDiskon,
  memberDipilih,
  pilihSatu,
}) {
  return (
    <>
      {getFITUR().memberPromo && (
        <div className="mt-4">
          {(() => {
            const d = hitungDiskon(kalkulasi.biaya || 0);
            if (d.totalDiskon <= 0) return null;
            return (
              <div className="mb-4 text-13">
                {d.diskonMember > 0 && (
                  <div className="ui-booking-discount-row">
                    <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                      <span>
                        Diskon Member
                        {d.sumberDiskon?.startsWith("durasi") &&
                          ` (${d.sumberDiskon})`}
                      </span>
                      {d.persenEfektif > 0 && (
                        <span className="ui-booking-percent-badge">
                          {d.persenEfektif}%
                        </span>
                      )}
                    </span>
                    <span className="ui-booking-discount-value">
                      -{formatRupiah(d.diskonMember)}
                    </span>
                  </div>
                )}
                {d.diskonPromo > 0 && (
                  <div className="ui-booking-discount-row">
                    <span className="text-[var(--text-secondary)]">Diskon Promo</span>
                    <span className="ui-booking-discount-value">
                      -{formatRupiah(d.diskonPromo)}
                    </span>
                  </div>
                )}
                {d.diskonCustom > 0 && (
                  <div className="ui-booking-discount-row">
                    <span className="text-[var(--text-secondary)]">Discount Custom</span>
                    <span className="ui-booking-discount-value">
                      -{formatRupiah(d.diskonCustom)}
                    </span>
                  </div>
                )}
                <div
                  className="ui-booking-summary__discount-total"
                >
                  <span className="font-semibold text-base">
                    Total Setelah Diskon
                  </span>
                  <span className="font-bold text-xl text-[var(--color-success-text)]">
                    {formatRupiah(d.biayaAkhir)}
                  </span>
                </div>
              </div>
            );
          })()}
          <button
            type="button"
            onClick={() => setShowPromoDiskon((v) => !v)}
            className="ui-button ui-button--sm ui-button--ghost mt-2 px-0 underline-offset-2 hover:underline"
          >
            {showPromoDiskon ? "− Promo & Diskon" : "+ Promo & Diskon"}
          </button>
          {showPromoDiskon && (
            <>
              <div className="flex items-center gap-2 mt-3">
                <div className="flex-1 min-w-0">
                  <label className="ui-booking-label">
                    Kode Promo
                  </label>
                  <input
                    type="text"
                    value={kodePromoInput}
                    onChange={(e) =>
                      setKodePromoInput(e.target.value.toUpperCase())
                    }
                    placeholder="Masukkan kode promo"
                    className="ui-control"
                    autoComplete="off"
                  />
                </div>
                <button
                  type="button"
                  onClick={terapkanPromo}
                  className="ui-button ui-button--sm ui-button--primary ui-booking-button--inline"
                >
                  Terapkan
                </button>
                {promoDipilih && (
                  <button
                    type="button"
                    onClick={() => {
                      setPromoDipilih(null);
                      setPilihSatu(null);
                    }}
                    className="ui-button ui-button--sm ui-button--secondary ui-booking-button--inline"
                  >
                    Hapus
                  </button>
                )}
              </div>
              <div className="flex items-end gap-2 mt-3 flex-wrap">
                <div className="flex-1 min-w-0">
                  <label className="ui-booking-label">
                    Discount Custom
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={diskonCustomInput}
                    onChange={(e) =>
                      setDiskonCustomInput(
                        e.target.value.replace(/\D/g, ""),
                      )
                    }
                    placeholder="0"
                    className="ui-control"
                  />
                </div>
                <div className="shrink-0">
                  <label className="ui-booking-label">
                    Tipe
                  </label>
                  <select
                    value={diskonCustomTipe}
                    onChange={(e) => setDiskonCustomTipe(e.target.value)}
                    className="ui-booking-control ui-booking-control--type"
                  >
                    <option value="%">%</option>
                    <option value="Rp">Rp</option>
                  </select>
                </div>
              </div>
              {promoDipilih && (
                <p className="text-xs text-[var(--text-secondary)] mt-2 mb-0">
                  Promo{" "}
                  <span className="font-bold">{promoDipilih.kode}</span>{" "}
                  aktif: diskon {promoDipilih.diskon_persen}%.
                </p>
              )}
              {aturanDiskon.stack === "satu" &&
                memberDipilih &&
                promoDipilih && (
                  <div className="flex gap-2 flex-wrap mt-3">
                    <button
                      type="button"
                      onClick={() => setPilihSatu("member")}
                      aria-pressed={pilihSatu !== "promo"}
                      className="ui-chip"
                    >
                      Diskon Member
                    </button>
                    <button
                      type="button"
                      onClick={() => setPilihSatu("promo")}
                      aria-pressed={pilihSatu === "promo"}
                      className="ui-chip"
                    >
                      Diskon Promo
                    </button>
                  </div>
                )}
            </>
          )}
        </div>
      )}
    </>
  );
}
