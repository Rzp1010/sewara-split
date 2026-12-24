"use client";

import SearchableSelect from "@/components/SearchableSelect";
import { Modal } from "@/components/ui/Modal";
import { formatRupiah } from "@/lib/format";
import { kondisiUnit, catatanUnit } from "@/features/transactions/lib/kondisi";

export default function BagianKeranjang({
  opsiKatalog,
  selectedProductId,
  setSelectedProductId,
  pilihKatalog,
  setCustomItemOpen,
  tambahKeKeranjang,
  cart,
  kunciSNKeranjang,
  ubahQtyKeranjang,
  hapusDariKeranjang,
  customItemOpen,
  tambahItemCustom,
  customItemName,
  setCustomItemName,
  customItemPrice,
  setCustomItemPrice,
  kalkulasi,
  hitungDiskon,
}) {
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto] items-end gap-3 mb-3">
        <div className="flex-[3] min-w-0">
          <label className="ui-booking-label">
            Produk
          </label>
          <SearchableSelect
            options={opsiKatalog}
            value={selectedProductId}
            onChange={(v) => {
              setSelectedProductId(v);
              pilihKatalog(v);
            }}
            placeholder="-- Pilih Katalog --"
            triggerClassName="ui-control min-h-0"
          />
        </div>
        <button
          type="button"
          onClick={() => setCustomItemOpen(true)}
          className="ui-button ui-button--control ui-button--icon ui-button--secondary ui-booking-button--icon text-lg font-medium"
          aria-label="Tambah item custom"
          title="Tambah item custom"
        >
          +
        </button>
        <button
          type="button"
          onClick={tambahKeKeranjang}
          className="ui-button ui-button--control ui-button--secondary"
        >
          Masukkan
        </button>
      </div>

      <div className="ui-booking-scope__table-wrap">
        <table className="ui-booking-scope__table">
          <colgroup>
            <col style={{ width: "30%" }} />
            <col style={{ width: "20%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "15%" }} />
            <col style={{ width: "15%" }} />
            <col style={{ width: "10%" }} />
          </colgroup>
          <thead className="">
            <tr className="">
              <th className="text-left">
                Produk
              </th>
              <th className="text-left">
                S/N
              </th>
              <th className="text-center">
                Qty
              </th>
              <th className="text-right">
                Harga
              </th>
              <th className="text-right">
                Total
              </th>
              <th className="py-2.5 px-3 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"></th>
            </tr>
          </thead>
          <tbody>
            {cart.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="ui-booking-scope__table-empty"
                >
                  Keranjang kosong.
                </td>
              </tr>
            )}
            {cart.map((c, idx) => (
              <tr
                key={idx}
                className=""
              >
                <td className="font-semibold truncate">
                  {c.ref.nama}
                </td>
                <td className="max-w-[16rem] break-words whitespace-normal text-[var(--ui-blue)]">
                  {!c.custom && c.ref.jenis === "satuan" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => kunciSNKeranjang()}
                        className="inline-block max-w-full truncate align-bottom text-xs text-[var(--ui-blue)] underline decoration-dotted hover:text-[var(--ui-ink)]"
                        title="Klik untuk memilih S/N"
                      >
                        {c.sn ? c.sn : "Pilih S/N"}
                      </button>
                      {(c.sn || "")
                        .split(", ")
                        .filter(Boolean)
                        .map((s) => {
                          const cat = catatanUnit(c.ref, s);
                          if (kondisiUnit(c.ref, s) !== "bermasalah")
                            return null;
                          return (
                            <div
                              key={s}
                              className="text-[10px] text-orange-600"
                              style={{ whiteSpace: "normal" }}
                            >
                              ⚠ Bermasalah{cat ? `: ${cat}` : ""}
                            </div>
                          );
                        })}
                    </>
                  ) : c.custom ? (
                    "Custom"
                  ) : (c.assignedSNs || []).length > 0 ? (
                    <div className="flex flex-col gap-0.5">
                      {c.assignedSNs.map((a, ai) => (
                        <div key={ai} className="text-[11px] leading-tight">
                          <span className="font-semibold">{a.nama}:</span>{" "}
                          <span
                            style={{
                              fontFamily: "ui-monospace, monospace",
                            }}
                          >
                            {(a.sns || []).join(", ")}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (c.ref.komponen || []).length > 0 ? (
                    <div className="flex flex-col gap-0.5">
                      {(c.ref.komponen || []).map((k, ki) => (
                        <div
                          key={ki}
                          className="text-[11px] leading-tight text-[var(--text-secondary)]"
                        >
                          {k.qty}x {k.nama}
                        </div>
                      ))}
                    </div>
                  ) : (
                    "Paket Bundling"
                  )}
                </td>
                <td className="text-center">
                  <input type="text" inputMode="numeric" value={c.qty} onChange={(e) => ubahQtyKeranjang(idx, e.target.value.replace(/\D/g, ""))} disabled={c.custom} className="ui-booking-control ui-booking-control--compact" aria-label={`Jumlah ${c.ref.nama}`} />
                </td>
                <td className="text-right text-[var(--text-primary)]">
                  {formatRupiah(c.hargaSatuan || 0)}
                </td>
                <td className="text-right font-semibold">
                  {formatRupiah(c.subtotal || 0)}
                </td>
                <td className="text-right">
                  <button
                    type="button"
                    onClick={() => hapusDariKeranjang(idx)}
                    className="ui-button ui-button--sm ui-button--danger"
                  >
                    Hapus
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={customItemOpen}
        onClose={() => setCustomItemOpen(false)}
        title="Item Custom"
        size="sm"
        className="ui-v2"
        footer={
          <>
            <button type="button" onClick={() => setCustomItemOpen(false)} className="ui-button ui-button--ghost ui-booking-button--modal-footer">Batal</button>
            <button type="button" onClick={tambahItemCustom} className="ui-button ui-button--primary ui-booking-button--modal-footer">Simpan</button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="ui-booking-label" htmlFor="custom-item-name">Nama barang</label>
            <input id="custom-item-name" autoFocus value={customItemName} onChange={(e) => setCustomItemName(e.target.value)} className="ui-booking-control" maxLength={120} />
          </div>
          <div>
            <label className="ui-booking-label" htmlFor="custom-item-price">Harga</label>
            <input id="custom-item-price" inputMode="numeric" value={customItemPrice} onChange={(e) => setCustomItemPrice(e.target.value.replace(/\D/g, ""))} className="ui-booking-control" placeholder="0" />
          </div>
        </div>
      </Modal>
      <div className="ui-booking-summary">
        <div>
          <p className="ui-booking-summary__label mb-0">Durasi:</p>
          <p className="text-lg font-bold mb-0">
            {kalkulasi.durasi_teks}
          </p>
        </div>
        <div className="text-right">
          <p className="ui-booking-summary__label mb-0">Total Biaya</p>
          <p className="ui-booking-summary__total mb-0">
            {formatRupiah(hitungDiskon(kalkulasi.biaya || 0).biayaAkhir)}
          </p>
        </div>
      </div>
    </>
  );
}
