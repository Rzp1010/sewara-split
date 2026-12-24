"use client";

// Modal edit transaksi (dipakai halaman Booking; siap dipanggil halaman lain,
// mis. Status Sewa). State edit hidup di useEditTransaksi.
import { createPortal } from "react-dom";
import PilihSN from "@/components/PilihSN";
import { useEditTransaksi } from "@/features/booking/hooks/useEditTransaksi";
import EditTabPenyewa from "@/features/booking/components/EditTabPenyewa";
import EditTabJadwal from "@/features/booking/components/EditTabJadwal";
import EditTabBarang from "@/features/booking/components/EditTabBarang";
import EditTabPembayaran from "@/features/booking/components/EditTabPembayaran";
import EditKonfirmasi from "@/features/booking/components/EditKonfirmasi";

export default function ModalEditTransaksi({
  trx,
  invAwal,
  trxAwal,
  loading = "",
  setLoading = () => {},
  onClose = () => {},
  onSaved = () => {},
  onBatalkan = null,
}) {
  const {
    filterTime,
    daftarMember,
    printilanDaftar,
    daftarJaminan,
    kodePromoInput,
    setKodePromoInput,
    kodePromoEdit,
    promoTerpilih,
    promoFormTerbuka,
    setPromoFormTerbuka,
    promoErrorEdit,
    setPromoErrorEdit,
    diskonCustomInput,
    setDiskonCustomInput,
    diskonCustomTipe,
    setDiskonCustomTipe,
    setDiskonCustomDirty,
    pilihSatu,
    setPilihSatu,
    memberDiskonTerpilih,
    aturanDiskon,
    editForm,
    setEditForm,
    editItems,
    editSelectedId,
    setEditSelectedId,
    editPrintilanTerpilih,
    setEditPrintilanTerpilih,
    editPrintilanCustom,
    setEditPrintilanCustom,
    editSnModal,
    setEditSnModal,
    tabAktif,
    setTabAktif,
    tambahTerbuka,
    setTambahTerbuka,
    konfirmasiEdit,
    setKonfirmasiEdit,
    opsiEdit,
    adaPerubahan,
    tambahEditItem,
    hapusEditItem,
    ubahQtyEdit,
    kunciSNEdit,
    simpanKunciSNEdit,
    isiSnEdit,
    ubahEditWaktu,
    geserWaktuKembali,
    terapkanPromoEdit,
    hapusPromoEdit,
    simpanEdit,
    konfirmasiSimpanEdit,
  } = useEditTransaksi({ trx, invAwal, trxAwal, setLoading, onClose, onSaved });

  if (!trx || typeof document === "undefined") return null;

  const subtotalEdit = editItems.reduce(
    (sum, item) => sum + (Number(item.subtotal) || 0),
    0,
  );
  const diskonCustomNilai = Math.max(0, Number(diskonCustomInput) || 0);
  const potonganCustom =
    diskonCustomTipe === "%"
      ? Math.round((subtotalEdit * Math.min(diskonCustomNilai, 100)) / 100)
      : Math.min(diskonCustomNilai, subtotalEdit);
  const potonganPromo = promoTerpilih
    ? Math.round((subtotalEdit * (Number(promoTerpilih.diskon_persen) || 0)) / 100)
    : Number(trx.diskon?.diskonPromo) || 0;
  const pembayaranTercatat = (trx.pembayaran?.riwayatBayar || []).reduce(
    (sum, bayar) => sum + (Number(bayar.jumlah) || 0),
    0,
  );
  const jamKembali = editForm.waktu_kembali_rencana
    ? new Date(editForm.waktu_kembali_rencana).toLocaleString("id-ID")
    : "Belum ada perubahan";

  return (
    <>
      {editSnModal && (
        <PilihSN
          subjudul="Pilih unit yang akan dimasukkan ke transaksi."
          labelUtama="Simpan"
          entries={editSnModal}
          onBatal={() => setEditSnModal(null)}
          onSimpan={simpanKunciSNEdit}
        />
      )}

      {konfirmasiEdit && (
        <EditKonfirmasi
          konfirmasiEdit={konfirmasiEdit}
          setKonfirmasiEdit={setKonfirmasiEdit}
          loading={loading}
          trx={trx}
          pembayaranTercatat={pembayaranTercatat}
          konfirmasiSimpanEdit={konfirmasiSimpanEdit}
        />
      )}

      {createPortal(
        <div
          onClick={() => onClose()}
          className="ui-v2 fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-transaction-title"
            className="ui-edit-booking"
          >
            <div className="ui-edit-booking__head">
              <div className="ui-edit-booking__who">
                <span id="edit-transaction-title" className="ui-edit-booking__name">
                  {editForm.penyewa || trx.no_invoice}
                </span>
                <span className="ui-edit-booking__inv">{trx.no_invoice}</span>
                <span className="ui-edit-booking__st">{trx.status}</span>
              </div>
              <button
                type="button"
                onClick={() => onClose()}
                aria-label="Tutup"
                title="Tutup"
                className="ui-edit-booking__x"
              >
                &times;
              </button>
            </div>

            <div role="tablist" aria-label="Bagian edit booking" className="ui-edit-booking__tabs">
              {[
                ["penyewa", "Penyewa"],
                ["jadwal", "Jadwal"],
                ["barang", "Barang"],
                ["pembayaran", "Pembayaran"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tabAktif === id}
                  onClick={() => setTabAktif(id)}
                  className="ui-edit-booking__tab"
                >
                  {label}
                  {id === "barang" && (
                    <span className="ui-edit-booking__tab-n">{editItems.length}</span>
                  )}
                </button>
              ))}
            </div>

            {tabAktif === "penyewa" && (
              <EditTabPenyewa
                editForm={editForm}
                setEditForm={setEditForm}
                daftarMember={daftarMember}
                daftarJaminan={daftarJaminan}
              />
            )}

            {tabAktif === "jadwal" && (
              <EditTabJadwal
                editForm={editForm}
                ubahEditWaktu={ubahEditWaktu}
                filterTime={filterTime}
                jamKembali={jamKembali}
                geserWaktuKembali={geserWaktuKembali}
              />
            )}

            {tabAktif === "barang" && (
              <EditTabBarang
                editItems={editItems}
                ubahQtyEdit={ubahQtyEdit}
                kunciSNEdit={kunciSNEdit}
                hapusEditItem={hapusEditItem}
                editPrintilanTerpilih={editPrintilanTerpilih}
                setEditPrintilanTerpilih={setEditPrintilanTerpilih}
                editPrintilanCustom={editPrintilanCustom}
                setEditPrintilanCustom={setEditPrintilanCustom}
                printilanDaftar={printilanDaftar}
                tambahTerbuka={tambahTerbuka}
                setTambahTerbuka={setTambahTerbuka}
                opsiEdit={opsiEdit}
                editSelectedId={editSelectedId}
                setEditSelectedId={setEditSelectedId}
                isiSnEdit={isiSnEdit}
                tambahEditItem={tambahEditItem}
              />
            )}

            {tabAktif === "pembayaran" && (
              <EditTabPembayaran
                trx={trx}
                subtotalEdit={subtotalEdit}
                diskonCustomTipe={diskonCustomTipe}
                setDiskonCustomTipe={setDiskonCustomTipe}
                setDiskonCustomDirty={setDiskonCustomDirty}
                diskonCustomInput={diskonCustomInput}
                setDiskonCustomInput={setDiskonCustomInput}
                diskonCustomNilai={diskonCustomNilai}
                potonganCustom={potonganCustom}
                kodePromoEdit={kodePromoEdit}
                promoFormTerbuka={promoFormTerbuka}
                setPromoFormTerbuka={setPromoFormTerbuka}
                setPromoErrorEdit={setPromoErrorEdit}
                kodePromoInput={kodePromoInput}
                setKodePromoInput={setKodePromoInput}
                terapkanPromoEdit={terapkanPromoEdit}
                promoErrorEdit={promoErrorEdit}
                promoTerpilih={promoTerpilih}
                potonganPromo={potonganPromo}
                hapusPromoEdit={hapusPromoEdit}
                memberDiskonTerpilih={memberDiskonTerpilih}
                aturanDiskon={aturanDiskon}
                pilihSatu={pilihSatu}
                setPilihSatu={setPilihSatu}
                pembayaranTercatat={pembayaranTercatat}
              />
            )}

            <div className="ui-edit-booking__foot">
              <div>
                {onBatalkan && (
                  <button
                    type="button"
                    onClick={() => onBatalkan(trx)}
                    disabled={trx.status === "Disewa" || Boolean(loading)}
                    title={
                      trx.status === "Disewa"
                        ? "Barang sudah diambil. Gunakan Terima Kembali di board Status Sewa."
                        : ""
                    }
                    className={
                      trx.status === "Disewa" || loading
                        ? "ui-button ui-button--secondary"
                        : "ui-button ui-button--danger"
                    }
                  >
                    Batalkan
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onClose()}
                  className="ui-button ui-button--secondary"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={simpanEdit}
                  disabled={Boolean(loading) || !adaPerubahan}
                  className="ui-button ui-button--primary"
                >
                  {loading ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
